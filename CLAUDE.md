# listyourcar.ca — rules for Claude

Portfolio-wide rules and the registry of every site live in `davebussell/portfolio-hq` — read its CLAUDE.md too, then `README.md` here.

## Every chat
1. **First:** attach this repo (`list_repos`, then `add_repo` with push access) and clone it.
2. **Last:** commit, then push to `main` with Dave's OK (a push deploys), wait for the Git deploy, then confirm the live URL.
   "Done" means pushed **and** live.
3. If the repo, the deploy path or the Netlify project changes, update the `portfolio-hq` registry row.

## Netlify
- Project `listyourcar` (`b5cd9c62-5562-4838-b6be-cdd6e1405589`) at https://listyourcar.ca. **Linked to this repo: every push to `main`
  deploys** (no build step; `netlify.toml` publishes the repo root). Builds can queue for a few minutes when other projects are
  building, so wait before concluding a push did not deploy (on 2026-10-22 one push took over two minutes to start).
- So never push to `main` without Dave's OK for it to go live, and never deploy by upload: the next push would overwrite it.
- Last deploys: `6ada5be42a150c1008c634f0` (2026-10-22 18:54 UTC, MCP upload of `8ce424e`, the forms fix) and the Git deploys after it.
- Everything in the repo root is public, including `README.md`, the `build-*.js` scripts and `schema.sql`; `netlify.toml` hides
  `/CLAUDE.md`. Keep secrets out of the repo.

## Forms
- Every form (contact, sell/auction listings, bids, dealer claims) goes through `window.submitForm` in `js/config.js`. With
  `FORM_ENDPOINT` empty it posts to the Netlify Form `lead`, registered by the hidden form at the bottom of `index.html`. Its fields:
  kind, subject, name, email, phone, message, page, details (the whole payload as JSON). Netlify drops any field the hidden form
  does not list, so add new fields there too. Before 2026-10-22 every form ran in "demo mode" and nothing was sent.
- The dealer-email and seller-email buttons in `js/start.js` and `js/listing.js` are deliberate `mailto:` links (the visitor emails
  the dealer or seller directly); they are not lead capture.

## Analytics
The GA4 tag is in the page source; Netlify's snippet injection adds Clarity only. Do not add a second GA4 tag.

## Standards
- Check every change at 375px and at 1280px+ before saying done.
- Keep the SEO basics (title, description, canonical, Open Graph, `sitemap.xml`, `robots.txt`) intact.

## Search visibility (read 2026-11-28)
- **Google has barely crawled this domain.** Search Console (`sc-domain:listyourcar.ca`): the sitemap was
  submitted on September 11 and last read on November 27 (223 addresses found), yet the hub pages sit at
  "Discovered – currently not indexed" with no crawl date. Crawl stats for 90 days: 59 requests in all,
  every one a "refresh", about 7% of them HTML. 19% answered 404, and every 404 example is `/favicon.ico`
  (the site had no favicon). The pages themselves are not the problem: 228 pages, 500 to 2,200 words on
  most, canonicals in place, no orphan pages, the home page links to every hub.
- **Done on 2026-11-28:** indexing requested by hand in Search Console for `/used-car-dealers/`,
  `/what-is-my-car-worth/`, `/sell-my-car/`, `/compare/`, `/used-car-dealers/toronto/` and `/car-auctions/`
  (each confirmed "Indexing requested"). The inspection box at the top of the property is the way in; a
  guessed inspection address answers 404.
- **Shipped on 2026-11-28** (Dave: "Push listyourcar"; it had waited on branch `favicon-and-crawl`):
  `favicon.ico`, `favicon.svg` and `apple-touch-icon.png` with their link tags on the home page, and 95
  broken accented characters repaired in `data/evidence/*.json` and five `/compare/` pages (dealer quotes
  saved in the wrong encoding: "v?hicule", "d'?change").
- **Words each page has that no sibling has** (a rough run of the publishing gate from the new-site skill:
  the page's own names blanked, numbers kept): `/compare/` 118 pages, median 548 of 1,207 words, lowest
  372; `/used-car-dealers/` 41 pages, median 1,568; `/what-is-my-car-worth/` 31 pages, median 214, four
  under 150; `/sell-my-car/` 8 pages, median 167, one under 150; `/car-auctions/` 8 pages, median 146 of
  233 words, four under 150. So the two big sets clear the 150-word floor; the city pages for auctions and
  a few valuation pages are the thin ones. Changing what the sitemap lists is Dave's call.
- **Next levers, in order:** links from sites of Dave's that Google already crawls. Not
  b2bhighlights.com: it is private on purpose (noindex, robots.txt disallows everything), so its link to
  this site passes nothing. listyourspace.ca links here from its footer but is barely indexed itself.
  Candidates: a profile on proudtowork.ca (a Canadian business directory) and clickshift.ca; a few more
  indexing requests each day (the tool allows about ten); read crawl stats weekly and expect "discovery"
  requests to appear before any page is indexed; only then judge the thin sets.

## Crawlers (2026-12-04)
- `robots.txt` asks **Baiduspider** to stay out; every other crawler is welcome. In the seven days to
  December 3, 2026 it made about 31,600 requests (about 1.3 GB of transfer) on a 228-page site, and Baidu
  sends no Canadian buyers or sellers. Web requests and bandwidth are what this site spends Netlify
  credits on.
- **Check a week after the deploy** (Netlify → Observability, filter on the user agent): if requests under
  that name continue, a scraper is borrowing it and ignores `robots.txt`. The block then has to move to
  the edge (a Netlify edge function or a firewall rule), which is Dave's call.

## Invite-only friends network (Dave, 2026-12-05: "rent from friends networks - you only rent by invitation")
Renting now happens only between members who are connected. Decided with Dave that day: a public front
(guides, research pages) with private listings; owners choose "friends" or "friends and their friends"
per listing; real accounts on Supabase; the property-manager outreach stopped.
- Backend: one Supabase project, `friends-network`, serves listyourspace.ca and listyourcar.ca, so a
  friendship made on one site counts on the other. Schema and row level security: `supabase/schema.sql`
  (below). Tables profiles, friendships, invites, listings (`site` = space | car), requests; private
  bucket `photos` (folder = listing id). Visibility lives in the database (`distance()`,
  `can_view_listing()`), never in the page. Anonymous visitors can call `invite_info()` only.
- Pages: `/network/` (the members app: network, your listings, requests, invite friends and profile)
  and `/join/?code=…` (accepts an invite). Both noindex. Code: `js/network.js` and `css/network.css`,
  identical on both sites (keep them in step); `js/network-config.js` holds the site and the Supabase
  URL and publishable key (empty until the project exists; the app then says "Opening soon").
- Sign-in is a Supabase email link (no password). Invites are single-use, expire after 30 days and
  are tracked to the member who made them.
- Tested 2026-12-05: the schema against a local Postgres with five users (friend, friend of friend,
  three hops away, stranger, anonymous): each sees exactly what it should, photos included; every
  members view rendered at 375 and 1280 against a canned backend, no script errors.
- Not done yet, needs Dave: (1) the Supabase project (the free plan's two-project limit blocked it;
  Dave chose to upgrade to Pro); (2) custom SMTP in Supabase Auth, because the built-in sender only
  mails the project team, so members would get no sign-in link; (3) add both sites under Auth →
  URL configuration as redirect URLs; (4) no email tells an owner about a new request yet: they see
  a red count on Requests when they sign in.
- The car site still carries its public selling tools (Smart Estimate, dealer finder, skip the dealer)
  and research pages; the nav now leads with the network. The auction pages (`auctions.html`,
  `auction.html`, `sell.html`, `/car-auctions/`) are still live but no longer linked from the header;
  whether to keep, rewrite or retire them is Dave's call.
