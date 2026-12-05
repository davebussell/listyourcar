/* Private network: members area shared by listyourspace.ca and listyourcar.ca.
   Reads window.PRIVATE_CONFIG = { url, key, site: 'space'|'car', words: {...} }.
   Every listing is private. The database (Supabase, row-level security) decides who
   can read what; this file only draws what the database returns. */
(function () {
  "use strict";
  const C = window.PRIVATE_CONFIG || {};
  const W = Object.assign({
    thing: "space", things: "spaces", Thing: "Space",
    titleHint: "Sunlit piano loft with a garden",
    notesHint: "Address, door code, house rules: only people you let in see this.",
    priceHint: "$400 / day",
  }, C.words || {});
  const app = document.getElementById("pv-app");
  const say = (html) => { app.innerHTML = html; window.scrollTo(0, 0); };
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const store = {
    get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} },
    del(k) { try { sessionStorage.removeItem(k); } catch (e) {} },
  };

  if (!C.url || !C.key || !window.supabase) {
    say(`<div class="pv-card"><h2>Members area opening soon.</h2><p class="muted">Sign-in isn't switched on yet. If you were sent an invite, keep the link: it will work as soon as we open.</p></div>`);
    return;
  }
  const sb = window.supabase.createClient(C.url, C.key, { auth: { persistSession: true, detectSessionInUrl: true } });
  let me = null, myProfile = null;

  /* ---------- small helpers ---------- */
  const base = location.origin + location.pathname;
  const link = (path) => base + "#/" + path;
  function err(e) { return `<p class="pv-error" role="alert">${esc((e && e.message) || e || "Something went wrong.")}</p>`; }
  function field(name, label, value, opts = {}) {
    const v = esc(value || "");
    const req = opts.required ? " required" : "";
    const ph = opts.ph ? ` placeholder="${esc(opts.ph)}"` : "";
    const max = opts.max ? ` maxlength="${opts.max}"` : "";
    const help = opts.help ? `<span class="pv-help">${esc(opts.help)}</span>` : "";
    const input = opts.area
      ? `<textarea id="f-${name}" name="${name}" rows="${opts.rows || 4}"${req}${ph}${max}>${v}</textarea>`
      : `<input id="f-${name}" name="${name}" type="${opts.type || "text"}" value="${v}"${req}${ph}${max}${opts.auto ? ` autocomplete="${opts.auto}"` : ""} />`;
    return `<label class="pv-field" for="f-${name}"><span>${esc(label)}</span>${input}${help}</label>`;
  }
  const formData = (f) => Object.fromEntries(new FormData(f).entries());
  async function busy(btn, fn) {
    const t = btn.textContent; btn.disabled = true; btn.textContent = "Working…";
    try { return await fn(); } finally { btn.disabled = false; btn.textContent = t; }
  }
  function fmtDate(d) { return d ? new Date(d + (d.length === 10 ? "T12:00:00" : "")).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : ""; }
  function profileLine(p) {
    if (!p) return `<span class="muted">No profile yet</span>`;
    const links = (p.links || "").split(/\s+/).filter((u) => /^https?:\/\//i.test(u)).slice(0, 4)
      .map((u) => `<a class="tlink" href="${esc(u)}" target="_blank" rel="noopener nofollow">${esc(u.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, ""))}</a>`).join(" · ");
    return `<strong>${esc(p.full_name || "Unnamed member")}</strong>${p.occupation ? ` <span class="muted">· ${esc(p.occupation)}</span>` : ""}${links ? `<br><span class="small">${links}</span>` : ""}${p.about ? `<br><span class="small muted">${esc(p.about)}</span>` : ""}`;
  }
  async function profilesById(ids) {
    ids = [...new Set(ids.filter(Boolean))];
    if (!ids.length) return {};
    const { data } = await sb.from("profiles").select("*").in("id", ids);
    return Object.fromEntries((data || []).map((p) => [p.id, p]));
  }

  /* ---------- auth ---------- */
  function viewSignIn(note) {
    say(`
      <div class="pv-narrow">
        <span class="eyebrow">Members</span>
        <h1 class="pv-h1">Sign in.</h1>
        ${note ? `<p class="lead">${note}</p>` : `<p class="lead">${esc(W.Things)} here are shared privately. Owners choose exactly who they rent to, so you'll need an invite from an owner, or a request link an owner shared.</p>`}
        <form id="pv-auth" class="pv-card" novalidate>
          ${field("email", "Email", "", { type: "email", required: true, auto: "email" })}
          ${field("password", "Password (at least 8 characters)", "", { type: "password", required: true, auto: "current-password" })}
          <div class="pv-actions">
            <button class="btn btn-primary" data-mode="in" type="submit">Sign in</button>
            <button class="btn btn-ghost" data-mode="up" type="button">Create an account</button>
          </div>
          <button class="pv-textbtn" data-mode="link" type="button">Email me a sign-in link instead</button>
          <div id="pv-auth-msg" aria-live="polite"></div>
        </form>
      </div>`);
    const f = document.getElementById("pv-auth"), msg = document.getElementById("pv-auth-msg");
    async function go(mode, btn) {
      const { email, password } = formData(f);
      if (!/^\S+@\S+\.\S+$/.test(email || "")) { msg.innerHTML = err("Enter your email address."); return; }
      if (mode !== "link" && (password || "").length < 8) { msg.innerHTML = err("Passwords need at least 8 characters."); return; }
      await busy(btn, async () => {
        let r;
        if (mode === "in") r = await sb.auth.signInWithPassword({ email, password });
        else if (mode === "up") r = await sb.auth.signUp({ email, password, options: { emailRedirectTo: base } });
        else r = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: base, shouldCreateUser: true } });
        if (r.error) { msg.innerHTML = err(r.error); return; }
        if (mode === "link" || (mode === "up" && !r.data.session)) {
          msg.innerHTML = `<p class="pv-ok">Check your email for a link from us to finish signing in. Keep this tab open.</p>`;
          return;
        }
        route();
      });
    }
    f.addEventListener("submit", (e) => { e.preventDefault(); go("in", e.submitter || f.querySelector("[data-mode=in]")); });
    f.querySelector("[data-mode=up]").addEventListener("click", (e) => go("up", e.currentTarget));
    f.querySelector("[data-mode=link]").addEventListener("click", (e) => go("link", e.currentTarget));
  }

  /* ---------- profile ---------- */
  function viewProfile(first) {
    const p = myProfile || {};
    say(`
      <div class="pv-narrow">
        <span class="eyebrow">${first ? "Step one" : "Your profile"}</span>
        <h1 class="pv-h1">${first ? "Tell owners who you are." : "Your profile."}</h1>
        <p class="lead">Owners decide who gets in, and this is what they see: your name, what you do, and links that show your work or reputation. Who vouched for you is shown next to it.</p>
        <form id="pv-prof" class="pv-card">
          ${field("full_name", "Full name", p.full_name, { required: true, max: 120, auto: "name" })}
          ${field("occupation", "What you do", p.occupation, { max: 160, ph: "Architectural photographer, Montreal" })}
          ${field("links", "Links (portfolio, website, Instagram), separated by spaces", p.links, { max: 600, ph: "https://…" })}
          ${field("about", "A few words for owners", p.about, { area: true, max: 2000 })}
          <div class="pv-actions"><button class="btn btn-primary" type="submit">Save profile</button>${first ? "" : `<a class="btn btn-ghost" href="#/">Back</a>`}</div>
          <div id="pv-msg" aria-live="polite"></div>
        </form>
      </div>`);
    const f = document.getElementById("pv-prof");
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const d = formData(f);
      if (!d.full_name.trim()) { document.getElementById("pv-msg").innerHTML = err("Add your name."); return; }
      await busy(e.submitter, async () => {
        const row = { id: me.id, full_name: d.full_name.trim(), occupation: d.occupation.trim(), links: d.links.trim(), about: d.about.trim(), updated_at: new Date().toISOString() };
        const { error } = await sb.from("profiles").upsert(row);
        if (error) { document.getElementById("pv-msg").innerHTML = err(error); return; }
        myProfile = row;
        route();
      });
    });
  }

  /* ---------- home ---------- */
  async function viewHome() {
    say(`<p class="muted">Loading…</p>`);
    const { data: listings, error } = await sb.from("listings").select("*").eq("site", C.site).order("created_at", { ascending: false });
    if (error) { say(err(error)); return; }
    const mine = listings.filter((l) => l.owner_id === me.id);
    const shared = listings.filter((l) => l.owner_id !== me.id && l.active);
    let pending = [];
    if (mine.length) {
      const r = await sb.from("access_requests").select("id,listing_id").eq("status", "pending").in("listing_id", mine.map((l) => l.id));
      pending = r.data || [];
    }
    const owners = await profilesById(shared.map((l) => l.owner_id));
    const card = (l, extra) => `
      <a class="pv-item" href="#/listing/${l.id}">
        <span class="pv-item-title">${esc(l.title)}</span>
        <span class="small muted">${esc([l.city, l.price].filter(Boolean).join(" · "))}</span>
        ${extra || ""}
      </a>`;
    say(`
      <div class="pv-top">
        <div><span class="eyebrow">Members</span><h1 class="pv-h1">Hello${myProfile && myProfile.full_name ? ", " + esc(myProfile.full_name.split(" ")[0]) : ""}.</h1></div>
        <div class="pv-actions"><a class="btn btn-primary" href="#/new">List a ${esc(W.thing)} privately</a><a class="btn btn-ghost" href="#/profile">Profile</a><button class="btn btn-ghost" id="pv-out">Sign out</button></div>
      </div>
      <section class="pv-section">
        <h2 class="pv-h2">Shared with you</h2>
        ${shared.length ? `<div class="pv-list">${shared.map((l) => card(l, `<span class="small">From ${esc((owners[l.owner_id] || {}).full_name || "the owner")}</span>`)).join("")}</div>`
          : `<p class="muted">Nothing yet. When an owner invites you, or approves a request you sent, their ${esc(W.thing)} appears here.</p>`}
      </section>
      <section class="pv-section">
        <h2 class="pv-h2">Your ${esc(W.things)}</h2>
        ${mine.length ? `<div class="pv-list">${mine.map((l) => {
          const n = pending.filter((p) => p.listing_id === l.id).length;
          return card(l, `<span class="small">${l.active ? (l.visibility === "vouched" ? "Your invitees can vouch for one more person" : "Only people you let in") : "Hidden: sharing is off"}${n ? ` · <strong class="pv-flag">${n} request${n > 1 ? "s" : ""} waiting</strong>` : ""}</span>`);
        }).join("")}</div>`
          : `<p class="muted">You haven't listed anything. A private listing is seen only by the people you invite or approve.</p>`}
      </section>`);
    document.getElementById("pv-out").addEventListener("click", async () => { await sb.auth.signOut(); me = null; route(); });
  }

  /* ---------- create / edit ---------- */
  function listingForm(l) {
    l = l || {};
    return `
      ${field("title", "Title", l.title, { required: true, max: 140, ph: W.titleHint })}
      ${field("city", "City or area (members see this before they're let in)", l.city, { max: 80 })}
      ${field("summary", `About the ${W.thing}`, l.summary, { area: true, rows: 6, max: 3000 })}
      ${field("price", "Price", l.price, { max: 80, ph: W.priceHint })}
      ${field("private_notes", "Private details", l.private_notes, { area: true, max: 3000, help: W.notesHint })}
      <fieldset class="pv-field"><legend>Who can see it</legend>
        <label class="pv-radio"><input type="radio" name="visibility" value="invited" ${l.visibility !== "vouched" ? "checked" : ""}/> Only people I invite or approve</label>
        <label class="pv-radio"><input type="radio" name="visibility" value="vouched" ${l.visibility === "vouched" ? "checked" : ""}/> People I invite, plus one person each of them vouches for</label>
      </fieldset>`;
  }
  function readListing(f) {
    const d = formData(f);
    return { title: d.title.trim(), city: d.city.trim(), summary: d.summary.trim(), price: d.price.trim(), private_notes: d.private_notes.trim(), visibility: d.visibility === "vouched" ? "vouched" : "invited" };
  }
  function viewNew() {
    say(`
      <div class="pv-narrow">
        <span class="eyebrow">Private listing</span>
        <h1 class="pv-h1">List your ${esc(W.thing)} privately.</h1>
        <p class="lead">Nobody can browse to it. After saving, you'll get invite links to send to the people you choose.</p>
        <form id="pv-new" class="pv-card">${listingForm()}
          <div class="pv-actions"><button class="btn btn-primary" type="submit">Save and invite people</button><a class="btn btn-ghost" href="#/">Cancel</a></div>
          <div id="pv-msg" aria-live="polite"></div>
        </form>
      </div>`);
    const f = document.getElementById("pv-new");
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const row = readListing(f);
      if (row.title.length < 3) { document.getElementById("pv-msg").innerHTML = err("Give it a title."); return; }
      await busy(e.submitter, async () => {
        const { data, error } = await sb.from("listings").insert(Object.assign(row, { site: C.site })).select("id").single();
        if (error) { document.getElementById("pv-msg").innerHTML = err(error); return; }
        location.hash = "#/listing/" + data.id;
      });
    });
  }

  /* ---------- one listing ---------- */
  async function viewListing(id) {
    say(`<p class="muted">Loading…</p>`);
    const { data: l } = await sb.from("listings").select("*").eq("id", id).maybeSingle();
    if (!l) { say(`<div class="pv-card"><h2>You don't have access to this ${esc(W.thing)}.</h2><p class="muted">It may be private to people the owner chose, or sharing may be switched off.</p><a class="btn btn-ghost" href="#/">Back</a></div>`); return; }
    return l.owner_id === me.id ? ownerView(l) : memberView(l);
  }

  async function memberView(l) {
    const [{ data: acc }, { data: bk }] = await Promise.all([
      sb.from("listing_access").select("*").eq("listing_id", l.id).eq("user_id", me.id).maybeSingle(),
      sb.from("bookings").select("*").eq("listing_id", l.id).order("starts_on"),
    ]);
    const people = await profilesById([l.owner_id, acc && acc.invited_by]);
    const canVouch = l.visibility === "vouched" && acc && acc.granted_via !== "vouch";
    say(`
      <a class="pv-back" href="#/">← All ${esc(W.things)}</a>
      <span class="eyebrow">Shared privately with you</span>
      <h1 class="pv-h1">${esc(l.title)}</h1>
      <p class="muted">${esc([l.city, l.price].filter(Boolean).join(" · "))}</p>
      <div class="pv-grid">
        <div>
          ${l.summary ? `<div class="pv-prose">${esc(l.summary)}</div>` : ""}
          ${l.private_notes ? `<div class="pv-card pv-private"><span class="eyebrow">Private details</span><div class="pv-prose">${esc(l.private_notes)}</div></div>` : ""}
        </div>
        <aside>
          <div class="pv-card"><span class="eyebrow">Owner</span><p>${profileLine(people[l.owner_id])}</p>
            ${acc && acc.invited_by && acc.invited_by !== l.owner_id ? `<p class="small muted">You're here because ${esc((people[acc.invited_by] || {}).full_name || "a member")} vouched for you.</p>` : ""}</div>
          <form id="pv-book" class="pv-card"><span class="eyebrow">Ask to book</span>
            ${field("starts_on", "From", "", { type: "date", required: true })}
            ${field("ends_on", "To", "", { type: "date", required: true })}
            ${field("message", "Message to the owner", "", { area: true, rows: 3, max: 1500 })}
            <button class="btn btn-primary" type="submit">Send request</button>
            <div id="pv-msg" aria-live="polite"></div>
          </form>
          ${bk && bk.length ? `<div class="pv-card"><span class="eyebrow">Your requests</span>${bk.map((b) => `<p class="small">${fmtDate(b.starts_on)} to ${fmtDate(b.ends_on)}: <strong>${esc(b.status)}</strong>${b.status === "requested" ? ` <button class="pv-textbtn" data-cancel="${b.id}">Cancel</button>` : ""}</p>`).join("")}</div>` : ""}
          ${canVouch ? `<div class="pv-card"><span class="eyebrow">Vouch for someone</span><p class="small muted">The owner lets each person they invited vouch for others. Only send this to someone you'd stand behind: the owner will see your name next to theirs.</p>${inviteBox(l)}</div>` : ""}
          <button class="pv-textbtn" id="pv-leave">Remove this ${esc(W.thing)} from my list</button>
        </aside>
      </div>`);
    const f = document.getElementById("pv-book");
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const d = formData(f);
      if (!d.starts_on || !d.ends_on || d.ends_on < d.starts_on) { document.getElementById("pv-msg").innerHTML = err("Pick a start date and an end date after it."); return; }
      await busy(e.submitter, async () => {
        const { error } = await sb.from("bookings").insert({ listing_id: l.id, starts_on: d.starts_on, ends_on: d.ends_on, message: d.message.trim() });
        if (error) { document.getElementById("pv-msg").innerHTML = err(error); return; }
        memberView(l);
      });
    });
    app.querySelectorAll("[data-cancel]").forEach((b) => b.addEventListener("click", async () => { await sb.rpc("decide_booking", { p_booking: b.dataset.cancel, p_status: "cancelled" }); memberView(l); }));
    const leave = document.getElementById("pv-leave");
    leave.addEventListener("click", async () => {
      if (leave.dataset.sure !== "1") { leave.dataset.sure = "1"; leave.textContent = "Press again: you'd need a new invite to see it"; return; }
      await sb.from("listing_access").delete().eq("listing_id", l.id).eq("user_id", me.id); location.hash = "#/";
    });
    wireInvite(l);
  }

  function inviteBox(l) {
    return `<form class="pv-invite" data-listing="${l.id}">
      ${field("inv_email", "Their email (optional, for your records)", "", { type: "email", max: 254 })}
      ${field("inv_note", "Who is this? (only you and the owner see this)", "", { max: 300 })}
      <button class="btn btn-primary btn-sm" type="submit">Make an invite link</button>
      <div class="pv-inv-out" aria-live="polite"></div>
    </form>`;
  }
  function wireInvite(l, after) {
    app.querySelectorAll(`.pv-invite[data-listing="${l.id}"]`).forEach((f) => f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const d = formData(f), out = f.querySelector(".pv-inv-out");
      await busy(e.submitter, async () => {
        const { data: code, error } = await sb.rpc("create_invite", { p_listing: l.id, p_email: d.inv_email || "", p_note: d.inv_note || "" });
        if (error) { out.innerHTML = err(error); return; }
        const url = link("invite/" + code);
        const subject = `An invite to ${l.title}`;
        const body = `Hi,\n\nI'd like to share ${l.title} with you. It's private, so only people I invite can see it. Here's your link:\n\n${url}\n\nIt works once, for you.\n\n${(myProfile && myProfile.full_name) || ""}`;
        out.innerHTML = `<p class="small pv-ok">Invite link ready. It works once. Send it yourself, from your own email or phone:</p>
          <input class="pv-copy" readonly value="${esc(url)}" aria-label="Invite link" />
          <div class="pv-actions"><button type="button" class="btn btn-ghost btn-sm" data-copy>Copy link</button>
          <a class="btn btn-ghost btn-sm" href="mailto:${esc(d.inv_email || "")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}">Write the email</a></div>`;
        out.querySelector("[data-copy]").addEventListener("click", (ev) => { const i = out.querySelector(".pv-copy"); i.select(); try { navigator.clipboard.writeText(i.value); ev.target.textContent = "Copied"; } catch (x) { document.execCommand && document.execCommand("copy"); } });
        f.querySelector("[name=inv_email]").value = ""; f.querySelector("[name=inv_note]").value = "";
        if (after) after();
      });
    }));
  }

  async function ownerView(l) {
    const [{ data: acc }, { data: invs }, { data: reqs }, { data: bks }] = await Promise.all([
      sb.from("listing_access").select("*").eq("listing_id", l.id).order("created_at"),
      sb.from("invites").select("*").eq("listing_id", l.id).order("created_at", { ascending: false }),
      sb.from("access_requests").select("*").eq("listing_id", l.id).order("created_at", { ascending: false }),
      sb.from("bookings").select("*").eq("listing_id", l.id).order("starts_on"),
    ]);
    const people = await profilesById([].concat((acc || []).flatMap((a) => [a.user_id, a.invited_by]), (reqs || []).map((r) => r.requester_id), (bks || []).map((b) => b.renter_id), (invs || []).map((i) => i.invited_by)));
    const name = (id) => id === me.id ? "you" : esc((people[id] || {}).full_name || "a member");
    const pend = (reqs || []).filter((r) => r.status === "pending");
    const openInv = (invs || []).filter((i) => i.status === "open");
    const reqUrl = link("request/" + l.request_code);
    say(`
      <a class="pv-back" href="#/">← All ${esc(W.things)}</a>
      <span class="eyebrow">Your private listing${l.active ? "" : " · sharing is off"}</span>
      <h1 class="pv-h1">${esc(l.title)}</h1>
      <p class="muted">${esc([l.city, l.price].filter(Boolean).join(" · "))}</p>
      <div class="pv-grid">
        <div>
          ${pend.length ? `<section class="pv-card pv-attn"><span class="eyebrow">Asking to be let in</span>${pend.map((r) => `
            <div class="pv-row"><p>${profileLine(people[r.requester_id])}</p>${r.message ? `<p class="small">“${esc(r.message)}”</p>` : ""}
            <div class="pv-actions"><button class="btn btn-primary btn-sm" data-decide="${r.id}" data-ok="1">Let them in</button><button class="btn btn-ghost btn-sm" data-decide="${r.id}" data-ok="0">Decline</button></div></div>`).join("")}</section>` : ""}
          ${(bks || []).length ? `<section class="pv-card"><span class="eyebrow">Booking requests</span>${bks.map((b) => `
            <div class="pv-row"><p><strong>${name(b.renter_id)}</strong>: ${fmtDate(b.starts_on)} to ${fmtDate(b.ends_on)} · <strong>${esc(b.status)}</strong></p>${b.message ? `<p class="small">“${esc(b.message)}”</p>` : ""}
            ${b.status === "requested" ? `<div class="pv-actions"><button class="btn btn-primary btn-sm" data-book="${b.id}" data-st="accepted">Accept</button><button class="btn btn-ghost btn-sm" data-book="${b.id}" data-st="declined">Decline</button></div>` : ""}</div>`).join("")}</section>` : ""}
          <section class="pv-card"><span class="eyebrow">Who can see it (${(acc || []).length})</span>
            ${(acc || []).length ? acc.map((a) => `<div class="pv-row"><p>${profileLine(people[a.user_id])}<br><span class="small muted">${a.granted_via === "request" ? "You approved their request" : a.granted_via === "vouch" ? `Vouched for by ${name(a.invited_by)}` : "You invited them"} · ${fmtDate(a.created_at.slice(0, 10))}</span></p>
              <button class="pv-textbtn" data-revoke="${a.user_id}">Remove access</button></div>`).join("") : `<p class="muted small">Nobody yet. Make an invite link below.</p>`}
          </section>
          <section class="pv-card"><span class="eyebrow">Edit</span>
            <form id="pv-edit">${listingForm(l)}
              <label class="pv-radio"><input type="checkbox" name="active" ${l.active ? "checked" : ""}/> Sharing on (untick to hide it from everyone but you)</label>
              <div class="pv-actions"><button class="btn btn-primary" type="submit">Save changes</button><button class="pv-textbtn" type="button" id="pv-del">Delete this listing</button></div>
              <div id="pv-msg" aria-live="polite"></div></form>
          </section>
        </div>
        <aside>
          <div class="pv-card"><span class="eyebrow">Invite someone</span><p class="small muted">Each link works once, for one person. You send it yourself, so it comes from someone they know.</p>${inviteBox(l)}</div>
          ${openInv.length ? `<div class="pv-card"><span class="eyebrow">Invites not used yet</span>${openInv.map((i) => `<p class="small">${esc(i.note || i.email || "Invite")} <span class="muted">· from ${name(i.invited_by)}</span> <button class="pv-textbtn" data-uninv="${i.id}">Cancel</button></p>`).join("")}</div>` : ""}
          <div class="pv-card"><span class="eyebrow">Request link</span><p class="small muted">For people you don't know yet, such as a photographer someone recommended. They see only the title and city, sign in, tell you who they are, and wait for you to say yes.</p>
            <input class="pv-copy" readonly value="${esc(reqUrl)}" aria-label="Request link" /></div>
        </aside>
      </div>`);
    const again = () => ownerView(l);
    app.querySelectorAll("[data-decide]").forEach((b) => b.addEventListener("click", async () => { await busy(b, () => sb.rpc("decide_request", { p_request: b.dataset.decide, p_approve: b.dataset.ok === "1" })); again(); }));
    app.querySelectorAll("[data-book]").forEach((b) => b.addEventListener("click", async () => { await busy(b, () => sb.rpc("decide_booking", { p_booking: b.dataset.book, p_status: b.dataset.st })); again(); }));
    app.querySelectorAll("[data-revoke]").forEach((b) => b.addEventListener("click", async () => { await busy(b, () => sb.from("listing_access").delete().eq("listing_id", l.id).eq("user_id", b.dataset.revoke)); again(); }));
    app.querySelectorAll("[data-uninv]").forEach((b) => b.addEventListener("click", async () => { await busy(b, () => sb.rpc("revoke_invite", { p_invite: b.dataset.uninv })); again(); }));
    const f = document.getElementById("pv-edit");
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const row = readListing(f); row.active = !!f.querySelector("[name=active]").checked; row.updated_at = new Date().toISOString();
      await busy(e.submitter, async () => {
        const { data, error } = await sb.from("listings").update(row).eq("id", l.id).select("*").single();
        if (error) { document.getElementById("pv-msg").innerHTML = err(error); return; }
        ownerView(data);
      });
    });
    const del = document.getElementById("pv-del");
    del.addEventListener("click", async () => {
      if (del.dataset.sure !== "1") { del.dataset.sure = "1"; del.textContent = "Press again to delete it for good"; return; }
      await sb.from("listings").delete().eq("id", l.id); location.hash = "#/";
    });
    wireInvite(l, null);
  }

  /* ---------- invite and request links ---------- */
  async function viewInvite(code) {
    const { data, error } = await sb.rpc("accept_invite", { p_code: code });
    store.del("pv-pending");
    if (error) { say(`<div class="pv-narrow pv-card"><h2>This invite can't be used.</h2>${err(error)}<p class="muted">Ask the person who sent it for a new link.</p><a class="btn btn-ghost" href="#/">Go to your ${esc(W.things)}</a></div>`); return; }
    location.replace(base + "#/listing/" + data);
  }
  async function viewRequest(code) {
    const { data } = await sb.rpc("listing_teaser", { p_code: code });
    const t = data && data[0];
    store.del("pv-pending");
    if (!t) { say(`<div class="pv-narrow pv-card"><h2>This link isn't active.</h2><p class="muted">The owner may have stopped sharing it.</p></div>`); return; }
    if (t.already_in) { location.replace(base + "#/listing/" + t.listing_id); return; }
    say(`
      <div class="pv-narrow">
        <span class="eyebrow">Private ${esc(W.thing)}</span>
        <h1 class="pv-h1">${esc(t.title)}</h1>
        <p class="lead">${esc(t.city ? t.city + ". " : "")}${esc(t.owner_name)} shares this privately and chooses who rents it. Tell them who you are; they'll see your profile with this note.</p>
        ${t.already_requested === "pending" ? `<p class="pv-ok">Your request is with ${esc(t.owner_name)}. You'll find the ${esc(W.thing)} under “Shared with you” if they say yes.</p>`
          : t.already_requested === "declined" ? `<p class="muted">${esc(t.owner_name)} has decided not to share this one with you.</p>`
          : `<form id="pv-req" class="pv-card">
              <p class="small">${profileLine(myProfile)} · <a class="tlink" href="#/profile">edit</a></p>
              ${field("message", "Why you'd like to rent it, and anyone you both know", "", { area: true, rows: 5, max: 1500, required: true })}
              <button class="btn btn-primary" type="submit">Ask to be let in</button><div id="pv-msg" aria-live="polite"></div></form>`}
        <p><a class="tlink" href="#/">Your ${esc(W.things)}</a></p>
      </div>`);
    const f = document.getElementById("pv-req");
    if (f) f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const msg = formData(f).message.trim();
      if (!msg) { document.getElementById("pv-msg").innerHTML = err("Add a few words for the owner."); return; }
      await busy(e.submitter, async () => {
        const { error } = await sb.rpc("request_access", { p_code: code, p_message: msg });
        if (error) { document.getElementById("pv-msg").innerHTML = err(error); return; }
        viewRequest(code);
      });
    });
  }

  /* ---------- router ---------- */
  async function route() {
    const h = location.hash.replace(/^#\/?/, "");
    const [view, arg] = h.split("/");
    if ((view === "invite" || view === "request") && arg) store.set("pv-pending", view + "/" + arg);
    const { data: { session } } = await sb.auth.getSession();
    me = session ? session.user : null;
    if (!me) {
      const p = store.get("pv-pending") || "";
      return viewSignIn(p.startsWith("invite/") ? "You've been invited to a private listing. Sign in, or create an account with any email, to open it."
        : p.startsWith("request/") ? "This is a private listing. Sign in, or create an account, to tell the owner who you are and ask to be let in." : "");
    }
    if (!myProfile || myProfile.id !== me.id) {
      const { data } = await sb.from("profiles").select("*").eq("id", me.id).maybeSingle();
      myProfile = data;
    }
    if (!myProfile || !myProfile.full_name) return viewProfile(true);
    const pending = store.get("pv-pending");
    if (pending && !arg) { location.hash = "#/" + pending; return; }
    if (view === "invite" && arg) return viewInvite(arg);
    if (view === "request" && arg) return viewRequest(arg);
    if (view === "listing" && arg) return viewListing(arg);
    if (view === "new") return viewNew();
    if (view === "profile") return viewProfile(false);
    return viewHome();
  }
  window.addEventListener("hashchange", route);
  sb.auth.onAuthStateChange((ev) => { if (ev === "SIGNED_IN" && !me) route(); });
  route();
})();
