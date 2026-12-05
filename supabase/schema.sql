-- Friends network for listyourspace.ca and listyourcar.ca
-- One Supabase project serves both sites. A friendship made on one site counts on the other.
-- Listings and their photos are visible only to the owner, the owner's friends, and
-- (when the owner allows it) friends of the owner's friends.

create extension if not exists pgcrypto with schema extensions;

-- ---------- people ----------
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null default '' check (char_length(name) <= 80),
  about text not null default '' check (char_length(about) <= 280),   -- what they do
  link text not null default '' check (char_length(link) <= 300 and (link = '' or link ~* '^https?://')),
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name)
  values (new.id, coalesce(left(new.raw_user_meta_data->>'name', 80), ''));
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- friendships (stored once, smaller id first) ----------
create table public.friendships (
  a uuid not null references public.profiles on delete cascade,
  b uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (a, b),
  check (a < b)
);
create index friendships_b on public.friendships (b);

create or replace function public.are_friends(x uuid, y uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.friendships
                 where a = least(x, y) and b = greatest(x, y));
$$;

create or replace function public.friends_of(u uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select b from public.friendships where a = u
  union select a from public.friendships where b = u;
$$;

-- 0 = self, 1 = friend, 2 = friend of a friend, null = outside the network
create or replace function public.distance(owner uuid, viewer uuid) returns int
language sql stable security definer set search_path = '' as $$
  select case
    when viewer is null then null
    when owner = viewer then 0
    when public.are_friends(owner, viewer) then 1
    when exists (select 1 from public.friends_of(owner) f
                 where public.are_friends(f, viewer)) then 2
    else null end;
$$;

-- ---------- invites ----------
create table public.invites (
  code text primary key default replace(replace(replace(
         encode(extensions.gen_random_bytes(12), 'base64'), '+', '-'), '/', '_'), '=', ''),
  inviter uuid not null default auth.uid() references public.profiles on delete cascade,
  site text not null check (site in ('space', 'car')),
  friend_name text not null default '' check (char_length(friend_name) <= 80),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days',
  accepted_by uuid references public.profiles on delete set null,
  accepted_at timestamptz
);
create index invites_inviter on public.invites (inviter);

-- What the join page may show before anyone signs in: the inviter's first name and the site.
create or replace function public.invite_info(p_code text)
returns table (inviter_name text, site text, friend_name text, usable boolean)
language sql stable security definer set search_path = '' as $$
  select split_part(p.name, ' ', 1), i.site, i.friend_name,
         (i.accepted_by is null and i.expires_at > now())
  from public.invites i join public.profiles p on p.id = i.inviter
  where i.code = p_code;
$$;

create or replace function public.accept_invite(p_code text) returns text
language plpgsql security definer set search_path = '' as $$
declare inv public.invites; me uuid := auth.uid(); who text;
begin
  if me is null then raise exception 'Sign in first'; end if;
  select * into inv from public.invites where code = p_code for update;
  if not found then raise exception 'That invite link is not valid'; end if;
  if inv.inviter = me then raise exception 'That is your own invite link'; end if;
  if inv.accepted_by is not null and inv.accepted_by <> me then
    raise exception 'That invite has already been used'; end if;
  if inv.accepted_by is null and inv.expires_at < now() then
    raise exception 'That invite has expired'; end if;
  insert into public.friendships (a, b) values (least(me, inv.inviter), greatest(me, inv.inviter))
    on conflict do nothing;
  update public.invites set accepted_by = me, accepted_at = coalesce(accepted_at, now())
    where code = p_code;
  select name into who from public.profiles where id = inv.inviter;
  return who;
end $$;

-- ---------- listings ----------
create table public.listings (
  id uuid primary key default gen_random_uuid(),
  site text not null check (site in ('space', 'car')),
  owner uuid not null default auth.uid() references public.profiles on delete cascade,
  title text not null check (char_length(title) between 3 and 120),
  city text not null default '' check (char_length(city) <= 80),
  summary text not null default '' check (char_length(summary) <= 4000),
  details jsonb not null default '{}'::jsonb,
  price numeric(10,2) check (price >= 0),
  price_unit text not null default 'month' check (price_unit in ('night', 'day', 'week', 'month')),
  reach text not null default 'fof' check (reach in ('friends', 'fof')),
  photos text[] not null default '{}',
  status text not null default 'active' check (status in ('active', 'paused')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index listings_owner on public.listings (owner);

create or replace function public.can_view_listing(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.listings l
    where l.id = p_id
      and (l.owner = auth.uid()
           or (l.status = 'active'
               and public.distance(l.owner, auth.uid()) <= case l.reach when 'friends' then 1 else 2 end)));
$$;

-- ---------- rental requests ----------
create table public.requests (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings on delete cascade,
  requester uuid not null default auth.uid() references public.profiles on delete cascade,
  message text not null check (char_length(message) between 1 and 2000),
  start_date date,
  end_date date,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'declined', 'withdrawn')),
  created_at timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date)
);
create index requests_listing on public.requests (listing_id);
create index requests_requester on public.requests (requester);

create or replace function public.respond_request(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.requests; owner_id uuid;
begin
  select * into r from public.requests where id = p_id for update;
  if not found then raise exception 'Request not found'; end if;
  select owner into owner_id from public.listings where id = r.listing_id;
  if p_status in ('accepted', 'declined') and owner_id = auth.uid() and r.status = 'pending' then
    update public.requests set status = p_status where id = p_id;
  elsif p_status = 'withdrawn' and r.requester = auth.uid() and r.status in ('pending', 'accepted') then
    update public.requests set status = 'withdrawn' where id = p_id;
  else
    raise exception 'You cannot make that change';
  end if;
end $$;

-- Each side's email, only to the two people in an accepted request.
create or replace function public.request_contact(p_id uuid)
returns table (owner_name text, owner_email text, requester_name text, requester_email text)
language sql stable security definer set search_path = '' as $$
  select po.name, uo.email::text, pr.name, ur.email::text
  from public.requests r
  join public.listings l on l.id = r.listing_id
  join public.profiles po on po.id = l.owner join auth.users uo on uo.id = l.owner
  join public.profiles pr on pr.id = r.requester join auth.users ur on ur.id = r.requester
  where r.id = p_id and r.status = 'accepted' and auth.uid() in (l.owner, r.requester);
$$;

-- Listings a member can see, with who connects them. via = the mutual friend's first name.
create or replace function public.network_listings(p_site text)
returns table (id uuid, owner uuid, owner_name text, distance int, via text, title text, city text,
               summary text, details jsonb, price numeric, price_unit text, reach text,
               photos text[], status text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select l.id, l.owner, p.name, d.dist,
         case when d.dist = 2 then (
           select split_part(fp.name, ' ', 1) from public.friends_of(auth.uid()) f
           join public.profiles fp on fp.id = f
           where public.are_friends(f, l.owner) order by fp.name limit 1) end,
         l.title, l.city, l.summary, l.details, l.price, l.price_unit, l.reach,
         l.photos, l.status, l.created_at
  from public.listings l
  join public.profiles p on p.id = l.owner
  cross join lateral (select public.distance(l.owner, auth.uid()) as dist) d
  where l.site = p_site and l.owner <> auth.uid() and l.status = 'active'
    and d.dist is not null and d.dist <= case l.reach when 'friends' then 1 else 2 end
  order by d.dist, l.created_at desc;
$$;

-- How the signed-in member is connected to someone: 1 = friend, 2 = through `via` (first name).
create or replace function public.connection(p_other uuid)
returns table (distance int, via text)
language sql stable security definer set search_path = '' as $$
  select public.distance(p_other, auth.uid()),
         (select split_part(fp.name, ' ', 1) from public.friends_of(auth.uid()) f
          join public.profiles fp on fp.id = f
          where public.are_friends(f, p_other) order by fp.name limit 1);
$$;

-- The member's own circle: friends, with how many friends each brings.
create or replace function public.my_friends()
returns table (id uuid, name text, since timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.name, f.created_at
  from public.friendships f
  join public.profiles p on p.id = case when f.a = auth.uid() then f.b else f.a end
  where auth.uid() in (f.a, f.b)
  order by p.name;
$$;

-- ---------- row level security ----------
alter table public.profiles enable row level security;
alter table public.friendships enable row level security;
alter table public.invites enable row level security;
alter table public.listings enable row level security;
alter table public.requests enable row level security;

create policy "profiles: me and my network" on public.profiles for select to authenticated
  using (public.distance(id, auth.uid()) is not null);
create policy "profiles: update my own" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy "friendships: mine" on public.friendships for select to authenticated
  using (auth.uid() in (a, b));
create policy "friendships: leave" on public.friendships for delete to authenticated
  using (auth.uid() in (a, b));

create policy "invites: mine" on public.invites for select to authenticated
  using (inviter = auth.uid());
create policy "invites: create" on public.invites for insert to authenticated
  with check (inviter = auth.uid() and accepted_by is null);
create policy "invites: cancel unused" on public.invites for delete to authenticated
  using (inviter = auth.uid() and accepted_by is null);

create policy "listings: visible in network" on public.listings for select to authenticated
  using (public.can_view_listing(id));
create policy "listings: create my own" on public.listings for insert to authenticated
  with check (owner = auth.uid());
create policy "listings: edit my own" on public.listings for update to authenticated
  using (owner = auth.uid()) with check (owner = auth.uid());
create policy "listings: delete my own" on public.listings for delete to authenticated
  using (owner = auth.uid());

create policy "requests: parties" on public.requests for select to authenticated
  using (requester = auth.uid()
         or exists (select 1 from public.listings l where l.id = listing_id and l.owner = auth.uid()));
create policy "requests: ask in network" on public.requests for insert to authenticated
  with check (requester = auth.uid() and status = 'pending'
              and public.can_view_listing(listing_id)
              and not exists (select 1 from public.listings l where l.id = listing_id and l.owner = auth.uid()));

-- Functions: nothing for anonymous visitors except reading an invite.
revoke execute on all functions in schema public from public, anon;
grant execute on function public.invite_info(text) to anon, authenticated;
grant execute on function public.accept_invite(text), public.respond_request(uuid, text),
  public.request_contact(uuid), public.network_listings(text), public.my_friends(), public.connection(uuid),
  public.can_view_listing(uuid), public.distance(uuid, uuid), public.are_friends(uuid, uuid),
  public.friends_of(uuid) to authenticated;
revoke all on all tables in schema public from anon;

-- ---------- photos (private bucket; same visibility as the listing) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "photos: see with the listing" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and public.can_view_listing(((storage.foldername(name))[1])::uuid));
create policy "photos: owner uploads" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and exists (
    select 1 from public.listings l
    where l.id = ((storage.foldername(name))[1])::uuid and l.owner = auth.uid()));
create policy "photos: owner deletes" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and exists (
    select 1 from public.listings l
    where l.id = ((storage.foldername(name))[1])::uuid and l.owner = auth.uid()));
