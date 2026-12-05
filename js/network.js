/* Friends network: the members' side of listyourspace.ca and listyourcar.ca.
   One Supabase project serves both sites; a friendship made on one counts on the other.
   Listings are visible only to the owner's friends and, if the owner allows it, to friends
   of those friends. Everything a member typed is escaped before it is shown. */
(function () {
  "use strict";
  const C = window.NETWORK || {};
  const SITES = {
    space: {
      thing: "place", things: "places", unit: "month",
      units: [["month", "per month"], ["week", "per week"], ["night", "per night"]],
      titleHint: "Lake cottage near Wakefield",
      fields: [
        ["kind", "What it is", "select", ["Apartment", "House", "Room", "Cottage", "Condo", "Parking", "Storage", "Other"]],
        ["beds", "Bedrooms", "number"],
        ["available", "Free from", "date"],
        ["furnished", "Furnished", "check"],
      ],
    },
    car: {
      thing: "car", things: "cars", unit: "day",
      units: [["day", "per day"], ["week", "per week"], ["month", "per month"]],
      titleHint: "2019 Subaru Outback, roof rack",
      fields: [
        ["year", "Year", "number"],
        ["make", "Make", "text"],
        ["model", "Model", "text"],
        ["seats", "Seats", "number"],
        ["transmission", "Transmission", "select", ["Automatic", "Manual"]],
        ["km", "Km included per day", "number"],
      ],
    },
  };
  const S = SITES[C.site] || SITES.space;
  const root = document.getElementById("net");
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (n) => n == null ? "" : "$" + Number(n).toLocaleString("en-CA", { maximumFractionDigits: 2 });
  const per = (u) => (S.units.find((x) => x[0] === u) || [u, "per " + u])[1];
  const first = (n) => esc(String(n || "").split(" ")[0] || "A member");
  const html = (s) => { root.innerHTML = s; };
  const say = (el, msg, bad) => { if (el) { el.textContent = msg; el.className = "net-msg" + (bad ? " bad" : ""); } };

  if (!C.url || !C.key || !window.supabase) {
    html(`<div class="net-panel"><span class="eyebrow">Members</span><h1>Opening soon.</h1>
      <p class="lead">Invitations go out shortly. If a friend sent you a link, keep it: it will work once we open.</p></div>`);
    return;
  }
  const sb = window.supabase.createClient(C.url, C.key, { auth: { persistSession: true, detectSessionInUrl: true, flowType: "implicit" } });
  let me = null, myName = "", myProfile = null;

  /* ---------- signed out ---------- */
  function signInForm(intro, back) {
    return `<form class="net-form" id="signin">
      ${intro || ""}
      <label>Your name<input name="name" autocomplete="name" maxlength="80" placeholder="First and last"></label>
      <label>Email<input name="email" type="email" autocomplete="email" required></label>
      <button class="btn btn-primary" type="submit">Email me a sign-in link</button>
      <p class="net-msg" id="signin-msg" role="status"></p>
      <p class="muted small">No password. We email a link that signs you in on this device. Your email is shown only to someone you agree to rent with.</p>
    </form>`;
  }
  function wireSignIn(back) {
    const f = document.getElementById("signin");
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const msg = document.getElementById("signin-msg");
      const email = f.email.value.trim(), name = f.name.value.trim();
      f.querySelector("button").disabled = true;
      const { error } = await sb.auth.signInWithOtp({
        email, options: { emailRedirectTo: back, data: { name } },
      });
      f.querySelector("button").disabled = false;
      if (error) say(msg, "That didn't send: " + error.message, true);
      else say(msg, "Check your email for the link. It may take a minute; look in spam too.");
    });
  }

  /* ---------- join page ---------- */
  async function join() {
    const code = new URLSearchParams(location.search).get("code") || "";
    const { data: s } = await sb.auth.getSession();
    me = s.session && s.session.user;
    const { data } = await sb.rpc("invite_info", { p_code: code });
    const inv = data && data[0];
    if (!inv) {
      html(`<div class="net-panel"><span class="eyebrow">Invitation</span><h1>That link doesn't work.</h1>
        <p class="lead">Ask the friend who sent it for a fresh one. Members only rent to people someone in the network invited.</p></div>`);
      return;
    }
    if (me) {
      const { data: who, error } = await sb.rpc("accept_invite", { p_code: code });
      if (error) {
        html(`<div class="net-panel"><span class="eyebrow">Invitation</span><h1>That invite can't be used.</h1>
          <p class="lead">${esc(error.message)}.</p><p><a class="btn btn-primary" href="/network/">Go to your network</a></p></div>`);
        return;
      }
      sessionStorage.setItem("net-welcome", String(who || ""));
      location.replace("/network/");
      return;
    }
    if (!inv.usable) {
      html(`<div class="net-panel"><span class="eyebrow">Invitation</span><h1>This invite has been used or has expired.</h1>
        <p class="lead">Ask ${first(inv.inviter_name)} for a new link. If you already joined with it, <a class="tlink" href="/network/">sign in</a>.</p></div>`);
      return;
    }
    html(`<div class="net-panel">
      <span class="eyebrow">You're invited</span>
      <h1>${first(inv.inviter_name)} invited you${inv.friend_name ? ", " + esc(inv.friend_name) : ""}.</h1>
      <p class="lead">Join to see the ${S.things} ${first(inv.inviter_name)} and their friends rent out, and to list your own for the people you trust. It's free.</p>
      ${signInForm("", location.href)}</div>`);
    wireSignIn(location.href);
  }

  /* ---------- members app ---------- */
  async function app() {
    const { data: s } = await sb.auth.getSession();
    me = s.session && s.session.user;
    sb.auth.onAuthStateChange((ev, sess) => {
      const u = sess && sess.user;
      if ((u && u.id) !== (me && me.id)) { me = u; route(); }
    });
    window.addEventListener("hashchange", route);
    route();
  }

  function shell(active, body) {
    const tabs = [["", "Your network"], ["mine", "Your " + S.things], ["requests", "Requests"], ["invite", "Invite friends"]];
    html(`<nav class="net-tabs" aria-label="Members">
        ${tabs.map(([h, t]) => `<a href="#${h}" ${active === h ? 'aria-current="page"' : ""}>${t}${h === "requests" ? '<span class="net-badge" id="req-badge" hidden></span>' : ""}</a>`).join("")}
        <button class="net-out" id="signout" type="button">Sign out</button>
      </nav><div class="net-body">${body}</div>`);
    document.getElementById("signout").onclick = async () => { await sb.auth.signOut(); location.hash = ""; };
    badge();
  }

  async function badge() {
    const { data } = await sb.from("requests").select("id, status, listings!inner(owner)")
      .eq("status", "pending").eq("listings.owner", me.id);
    const b = document.getElementById("req-badge");
    if (b && data && data.length) { b.hidden = false; b.textContent = data.length; }
  }

  async function route() {
    if (!me) {
      html(`<div class="net-panel"><span class="eyebrow">Members</span><h1>Rent from people you trust.</h1>
        <p class="lead">${esc(C.siteName)} is invitation only. Members see the ${S.things} their friends, and friends of their friends, rent out. Sign in, or ask a member for an invite.</p>
        ${signInForm("", location.origin + "/network/")}</div>`);
      wireSignIn(location.origin + "/network/");
      return;
    }
    if (!myProfile) {
      const { data } = await sb.from("profiles").select("name,about,link").eq("id", me.id).single();
      myProfile = data || { name: "", about: "", link: "" };
      myName = myProfile.name || "";
    }
    const [view, id] = location.hash.replace(/^#/, "").split("/");
    try {
      if (view === "listing") return await viewListing(id);
      if (view === "mine") return await viewMine();
      if (view === "edit") return await viewEdit(id);
      if (view === "requests") return await viewRequests();
      if (view === "invite") return await viewInvite();
      return await viewNetwork();
    } catch (err) {
      html(`<div class="net-panel"><h1>Something went wrong.</h1><p class="lead">${esc(err.message || err)}</p>
        <p><a class="btn btn-ghost" href="#">Back</a></p></div>`);
    }
  }

  async function signed(paths) {
    if (!paths || !paths.length) return [];
    const { data } = await sb.storage.from("photos").createSignedUrls(paths, 3600);
    return (data || []).map((d) => d.signedUrl).filter(Boolean);
  }

  function detailLine(d) {
    const out = [];
    S.fields.forEach(([k, label, type]) => {
      const v = d && d[k];
      if (v === undefined || v === "" || v === null || v === false) return;
      out.push(type === "check" ? esc(label) : `${esc(label)}: ${esc(v)}`);
    });
    return out.join(" · ");
  }

  function card(l, img, mine) {
    const who = mine ? (l.status === "paused" ? "Paused" : l.reach === "friends" ? "Friends only" : "Friends and their friends")
      : l.distance === 1 ? `${esc(l.owner_name)} · your friend` : `${esc(l.owner_name)} · friend of ${esc(l.via || "a friend")}`;
    return `<a class="net-card" href="#${mine ? "edit" : "listing"}/${l.id}">
      <div class="net-card-img">${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : `<span>No photo yet</span>`}</div>
      <div class="net-card-body"><span class="net-who">${who}</span><h3>${esc(l.title)}</h3>
      <p class="muted small">${esc(l.city)}${l.price != null ? ` · <strong>${money(l.price)}</strong> ${per(l.price_unit)}` : ""}</p></div></a>`;
  }

  async function viewNetwork() {
    const welcome = sessionStorage.getItem("net-welcome");
    sessionStorage.removeItem("net-welcome");
    const { data: list, error } = await sb.rpc("network_listings", { p_site: C.site });
    if (error) throw error;
    const imgs = await signed(list.map((l) => l.photos[0]).filter(Boolean));
    let i = 0;
    const cards = list.map((l) => card(l, l.photos[0] ? imgs[i++] : null)).join("");
    const { data: fr } = await sb.rpc("my_friends");
    shell("", `${welcome !== null ? `<p class="net-note">You're in${welcome ? `: you and ${first(welcome)} are now friends here` : ""}. Friendships count on both listyourspace.ca and listyourcar.ca.</p>` : ""}
      <div class="net-head"><div><span class="eyebrow">${fr.length} ${fr.length === 1 ? "friend" : "friends"} in your network</span>
      <h1>${S.things[0].toUpperCase() + S.things.slice(1)} from your network.</h1></div>
      <a class="btn btn-primary" href="#edit/new">List your ${S.thing}</a></div>
      ${list.length ? `<div class="net-grid">${cards}</div>` : `<div class="net-empty"><h3>Nothing here yet.</h3>
        <p class="muted">You'll see a ${S.thing} here when a friend, or a friend of a friend, lists one. The quickest way to fill this page is to <a class="tlink" href="#invite">invite friends</a>.</p></div>`}`);
  }

  async function viewListing(id) {
    const { data: rows, error } = await sb.rpc("network_listings", { p_site: C.site });
    if (error) throw error;
    const l = rows.find((r) => r.id === id);
    if (!l) { shell("", `<div class="net-empty"><h3>That ${S.thing} isn't in your network.</h3><p><a class="tlink" href="#">Back to your network</a></p></div>`); return; }
    const imgs = await signed(l.photos);
    const { data: mine } = await sb.from("requests").select("id,status").eq("listing_id", id).eq("requester", me.id);
    const open = (mine || []).find((r) => r.status === "pending" || r.status === "accepted");
    shell("", `<p><a class="tlink" href="#">&larr; Your network</a></p>
      <div class="net-detail">
        <div class="net-photos">${imgs.length ? imgs.map((u) => `<img src="${esc(u)}" alt="Photo of ${esc(l.title)}">`).join("") : `<div class="net-card-img"><span>No photos yet</span></div>`}</div>
        <div><span class="net-who">${l.distance === 1 ? `${esc(l.owner_name)}, your friend` : `${esc(l.owner_name)}, a friend of ${esc(l.via || "a friend")}`}</span>
        <h1 class="net-h1">${esc(l.title)}</h1>
        <p class="lead">${esc(l.city)}${l.price != null ? ` · ${money(l.price)} ${per(l.price_unit)}` : ""}</p>
        ${detailLine(l.details) ? `<p class="muted">${detailLine(l.details)}</p>` : ""}
        <div class="net-text">${esc(l.summary).replace(/\n/g, "<br>")}</div>
        ${open ? `<p class="net-note">You asked about this ${S.thing}. ${open.status === "accepted" ? "It was accepted: see <a class='tlink' href='#requests'>Requests</a> for their email." : "Waiting for " + first(l.owner_name) + " to answer."}</p>`
          : `<form class="net-form" id="ask">
            <h3>Ask ${first(l.owner_name)}</h3>
            <div class="net-row"><label>From<input type="date" name="start"></label><label>To<input type="date" name="end"></label></div>
            <label>Message<textarea name="message" rows="4" maxlength="2000" required placeholder="Say who you are and what you need it for."></textarea></label>
            <button class="btn btn-primary" type="submit">Send request</button>
            <p class="net-msg" id="ask-msg" role="status"></p>
            <p class="muted small">${first(l.owner_name)} sees your name and message. Emails are shared only if they say yes.</p>
          </form>`}</div></div>`);
    const f = document.getElementById("ask");
    if (f) f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const row = { listing_id: id, message: f.message.value.trim(), start_date: f.start.value || null, end_date: f.end.value || null };
      const { error: err } = await sb.from("requests").insert(row);
      if (err) say(document.getElementById("ask-msg"), "That didn't send: " + err.message, true);
      else route();
    });
  }

  async function viewMine() {
    const { data, error } = await sb.from("listings").select("*").eq("owner", me.id).eq("site", C.site).order("created_at", { ascending: false });
    if (error) throw error;
    const imgs = await signed(data.map((l) => l.photos[0]).filter(Boolean));
    let i = 0;
    shell("mine", `<div class="net-head"><div><span class="eyebrow">Only your network sees these</span><h1>Your ${S.things}.</h1></div>
      <a class="btn btn-primary" href="#edit/new">List a ${S.thing}</a></div>
      ${data.length ? `<div class="net-grid">${data.map((l) => card(l, l.photos[0] ? imgs[i++] : null, true)).join("")}</div>`
        : `<div class="net-empty"><h3>You haven't listed a ${S.thing}.</h3><p class="muted">It takes a few minutes. Only your friends, and their friends if you allow it, will see it.</p></div>`}`);
  }

  function shrink(file) {
    // Re-encode to at most 1600px JPEG: smaller uploads, and no camera location data.
    return new Promise((resolve, reject) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const k = Math.min(1, 1600 / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob((b) => b ? resolve(b) : reject(new Error("Could not read that photo")), "image/jpeg", 0.85);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Could not read that photo")); };
      img.src = url;
    });
  }

  async function viewEdit(id) {
    let l = { title: "", city: "", summary: "", details: {}, price: null, price_unit: S.unit, reach: "fof", photos: [], status: "active" };
    if (id && id !== "new") {
      const { data, error } = await sb.from("listings").select("*").eq("id", id).eq("owner", me.id).single();
      if (error) throw error;
      l = data;
    }
    const imgs = await signed(l.photos);
    const field = ([k, label, type, opts]) => {
      const v = l.details[k];
      if (type === "check") return `<label class="net-check"><input type="checkbox" name="d_${k}" ${v ? "checked" : ""}> ${esc(label)}</label>`;
      if (type === "select") return `<label>${esc(label)}<select name="d_${k}"><option value=""></option>${opts.map((o) => `<option ${v === o ? "selected" : ""}>${esc(o)}</option>`).join("")}</select></label>`;
      return `<label>${esc(label)}<input name="d_${k}" type="${type}" value="${esc(v)}"${type === "number" ? ' min="0"' : ""}></label>`;
    };
    shell("mine", `<p><a class="tlink" href="#mine">&larr; Your ${S.things}</a></p>
      <form class="net-form net-wide" id="edit">
        <h1 class="net-h1">${l.id ? "Edit your " + S.thing : "List your " + S.thing}</h1>
        <label>Title<input name="title" required minlength="3" maxlength="120" value="${esc(l.title)}" placeholder="${esc(S.titleHint)}"></label>
        <div class="net-row"><label>Town or neighbourhood<input name="city" maxlength="80" value="${esc(l.city)}"></label>
          <label>Price<input name="price" type="number" min="0" step="1" value="${l.price == null ? "" : esc(l.price)}"></label>
          <label>&nbsp;<select name="unit">${S.units.map(([u, t]) => `<option value="${u}" ${l.price_unit === u ? "selected" : ""}>${t}</option>`).join("")}</select></label></div>
        <div class="net-row">${S.fields.map(field).join("")}</div>
        <label>About it<textarea name="summary" rows="6" maxlength="4000" placeholder="What it's like, what's included, any rules.">${esc(l.summary)}</textarea></label>
        <fieldset><legend>Who can see it</legend>
          <label class="net-check"><input type="radio" name="reach" value="fof" ${l.reach !== "friends" ? "checked" : ""}> Your friends and their friends</label>
          <label class="net-check"><input type="radio" name="reach" value="friends" ${l.reach === "friends" ? "checked" : ""}> Only your friends</label></fieldset>
        <fieldset><legend>Photos</legend>
          <div class="net-thumbs">${imgs.map((u, n) => `<label class="net-thumb"><img src="${esc(u)}" alt=""><span><input type="checkbox" name="drop" value="${esc(l.photos[n])}"> Remove</span></label>`).join("")}</div>
          <input type="file" name="files" accept="image/jpeg,image/png,image/webp" multiple>
          <p class="muted small">Up to 12. No people or paperwork in the shot, please.</p></fieldset>
        ${l.id ? `<label class="net-check"><input type="checkbox" name="paused" ${l.status === "paused" ? "checked" : ""}> Pause it (hidden from your network)</label>` : ""}
        <div class="net-actions"><button class="btn btn-primary" type="submit">${l.id ? "Save" : "List it"}</button>
          ${l.id ? `<button class="btn btn-ghost" type="button" id="del">Delete</button>` : ""}</div>
        <p class="net-msg" id="edit-msg" role="status"></p>
      </form>`);
    const f = document.getElementById("edit"), msg = document.getElementById("edit-msg");
    const del = document.getElementById("del");
    if (del) del.onclick = async () => {
      if (!confirm("Delete this listing and its photos? This can't be undone.")) return;
      if (l.photos.length) await sb.storage.from("photos").remove(l.photos);
      const { error } = await sb.from("listings").delete().eq("id", l.id);
      if (error) say(msg, error.message, true); else location.hash = "#mine";
    };
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = f.querySelector('button[type="submit"]'); btn.disabled = true;
      try {
        const details = {};
        S.fields.forEach(([k, , type]) => {
          const el = f.elements["d_" + k];
          const v = type === "check" ? el.checked : el.value.trim();
          if (v !== "" && v !== false) details[k] = type === "number" ? Number(v) : v;
        });
        const row = {
          site: C.site, title: f.title.value.trim(), city: f.city.value.trim(), summary: f.summary.value.trim(), details,
          price: f.price.value === "" ? null : Number(f.price.value), price_unit: f.unit.value,
          reach: f.reach.value, status: f.paused && f.paused.checked ? "paused" : "active", updated_at: new Date().toISOString(),
        };
        let saved;
        if (l.id) ({ data: saved } = await sb.from("listings").update(row).eq("id", l.id).select().single().throwOnError());
        else ({ data: saved } = await sb.from("listings").insert(row).select().single().throwOnError());
        const drop = [...f.querySelectorAll('input[name="drop"]:checked')].map((x) => x.value);
        let photos = saved.photos.filter((p) => !drop.includes(p));
        if (drop.length) await sb.storage.from("photos").remove(drop);
        const files = [...f.files.files].slice(0, Math.max(0, 12 - photos.length));
        for (let n = 0; n < files.length; n++) {
          say(msg, `Uploading photo ${n + 1} of ${files.length}…`);
          const blob = await shrink(files[n]);
          const path = `${saved.id}/${Date.now()}-${n}.jpg`;
          const { error: upErr } = await sb.storage.from("photos").upload(path, blob, { contentType: "image/jpeg" });
          if (upErr) throw upErr;
          photos.push(path);
        }
        if (drop.length || files.length) await sb.from("listings").update({ photos }).eq("id", saved.id).throwOnError();
        location.hash = "#mine";
      } catch (err) {
        say(msg, "That didn't save: " + (err.message || err), true);
      } finally { btn.disabled = false; }
    });
  }

  async function viewRequests() {
    const { data: inc, error } = await sb.from("requests")
      .select("id,message,start_date,end_date,status,created_at,requester,listings!inner(id,title,owner,site),profiles!requests_requester_fkey(name,about,link)")
      .eq("listings.owner", me.id).eq("listings.site", C.site).order("created_at", { ascending: false });
    if (error) throw error;
    const { data: out, error: e2 } = await sb.from("requests")
      .select("id,message,start_date,end_date,status,created_at,listings!inner(id,title,site)")
      .eq("requester", me.id).eq("listings.site", C.site).order("created_at", { ascending: false });
    if (e2) throw e2;
    const dates = (r) => r.start_date ? `${esc(r.start_date)}${r.end_date ? " to " + esc(r.end_date) : ""}` : "Dates open";
    const row = (r, incoming) => `<li class="net-req" data-id="${r.id}">
      <div><span class="net-who">${incoming ? esc((r.profiles && r.profiles.name) || "A member") : "You asked"} · ${esc(r.listings.title)}</span>
      <p class="small muted">${dates(r)} · <span class="net-status s-${r.status}">${r.status}</span></p>
      ${incoming ? `<p class="small net-vouch" data-who="${r.requester}"></p>${r.profiles && r.profiles.about ? `<p class="small">${esc(r.profiles.about)}</p>` : ""}${r.profiles && r.profiles.link ? `<p class="small"><a class="tlink" href="${esc(r.profiles.link)}" target="_blank" rel="noopener nofollow ugc">${esc(r.profiles.link.replace(/^https?:\/\//, ""))}</a></p>` : ""}` : ""}
      <p>${esc(r.message).replace(/\n/g, "<br>")}</p><p class="net-contact small"></p></div>
      <div class="net-actions">${incoming && r.status === "pending" ? `<button class="btn btn-primary btn-sm" data-act="accepted">Say yes</button><button class="btn btn-ghost btn-sm" data-act="declined">Decline</button>` : ""}
      ${!incoming && (r.status === "pending" || r.status === "accepted") ? `<button class="btn btn-ghost btn-sm" data-act="withdrawn">Withdraw</button>` : ""}</div></li>`;
    shell("requests", `<span class="eyebrow">Requests</span><h1 class="net-h1">Who's asking.</h1>
      <h2 class="net-h2">For your ${S.things}</h2>
      ${inc.length ? `<ul class="net-reqs">${inc.map((r) => row(r, true)).join("")}</ul>` : `<p class="muted">No requests yet.</p>`}
      <h2 class="net-h2">You asked</h2>
      ${out.length ? `<ul class="net-reqs">${out.map((r) => row(r, false)).join("")}</ul>` : `<p class="muted">You haven't asked about a ${S.thing} yet.</p>`}
      <p class="muted small">When someone says yes, you both see each other's email here and arrange the rest between you. ${esc(C.siteName)} takes no fee and no part in the deal.</p>`);
    root.querySelectorAll("[data-act]").forEach((b) => b.onclick = async () => {
      const id = b.closest("[data-id]").dataset.id;
      const { error: err } = await sb.rpc("respond_request", { p_id: id, p_status: b.dataset.act });
      if (err) alert(err.message); else route();
    });
    for (const el of root.querySelectorAll(".net-vouch")) {
      const { data } = await sb.rpc("connection", { p_other: el.dataset.who });
      const c = data && data[0];
      el.textContent = !c || c.distance == null ? "No longer in your network" : c.distance === 1 ? "Your friend" : `Friend of ${c.via || "a friend"}`;
    }
    for (const r of inc.concat(out).filter((r) => r.status === "accepted")) {
      const { data } = await sb.rpc("request_contact", { p_id: r.id });
      const c = data && data[0];
      const el = root.querySelector(`[data-id="${r.id}"] .net-contact`);
      if (c && el) {
        const mineIsOwner = inc.some((x) => x.id === r.id);
        const [n, m] = mineIsOwner ? [c.requester_name, c.requester_email] : [c.owner_name, c.owner_email];
        el.innerHTML = `Write to ${esc(n)}: <a class="tlink" href="mailto:${esc(m)}">${esc(m)}</a>`;
      }
    }
  }

  async function viewInvite() {
    const { data: invs } = await sb.from("invites").select("code,friend_name,site,created_at,expires_at,accepted_at,accepted_by")
      .eq("inviter", me.id).order("created_at", { ascending: false });
    const { data: fr } = await sb.rpc("my_friends");
    const link = (code) => `${location.origin}/join/?code=${encodeURIComponent(code)}`;
    shell("invite", `<span class="eyebrow">Your circle</span><h1 class="net-h1">Invite friends.</h1>
      <p class="lead">Each link works once, for one person, for 30 days. Whoever uses it becomes your friend here, and their friends can see the ${S.things} you share with friends of friends.</p>
      <form class="net-form" id="inv">
        ${myName ? "" : `<label>Your name, as friends know you<input name="me" required maxlength="80" autocomplete="name"></label>`}
        <label>Friend's first name (so you know which link is whose)<input name="friend" maxlength="80"></label>
        <button class="btn btn-primary" type="submit">Make an invite link</button>
        <p class="net-msg" id="inv-msg" role="status"></p><div id="inv-new"></div></form>
      <h2 class="net-h2">Links you've made</h2>
      ${invs && invs.length ? `<ul class="net-reqs">${invs.map((i) => `<li class="net-req"><div><span class="net-who">${esc(i.friend_name || "Unnamed")}</span>
        <p class="small muted">${i.accepted_by ? "Joined " + esc(i.accepted_at.slice(0, 10)) : new Date(i.expires_at) < new Date() ? "Expired" : "Not used yet · expires " + esc(i.expires_at.slice(0, 10))}</p>
        ${i.accepted_by ? "" : `<p class="small"><code>${esc(link(i.code))}</code></p>`}</div></li>`).join("")}</ul>` : `<p class="muted">None yet.</p>`}
      <h2 class="net-h2">Your profile</h2>
      <p class="muted small">Owners see this when you ask about their ${S.thing}, with the friend who connects you.</p>
      <form class="net-form" id="prof">
        <label>Name<input name="name" required maxlength="80" autocomplete="name" value="${esc(myProfile.name)}"></label>
        <label>What you do<input name="about" maxlength="280" value="${esc(myProfile.about)}" placeholder="Photographer, Ottawa. Shoot interiors for magazines."></label>
        <label>A link to your work or profile<input name="link" type="url" maxlength="300" value="${esc(myProfile.link)}" placeholder="https://"></label>
        <button class="btn btn-ghost" type="submit">Save profile</button>
        <p class="net-msg" id="prof-msg" role="status"></p></form>
      <h2 class="net-h2">Friends (${fr.length})</h2>
      ${fr.length ? `<p>${fr.map((x) => esc(x.name || "A member")).join(", ")}</p>` : `<p class="muted">No friends here yet.</p>`}`);
    const pf = document.getElementById("prof");
    pf.addEventListener("submit", async (e) => {
      e.preventDefault();
      const row = { name: pf.name.value.trim(), about: pf.about.value.trim(), link: pf.link.value.trim() };
      const { error } = await sb.from("profiles").update(row).eq("id", me.id);
      if (error) return say(document.getElementById("prof-msg"), "Couldn't save: " + error.message, true);
      myProfile = row; myName = row.name; say(document.getElementById("prof-msg"), "Saved.");
    });
    const f = document.getElementById("inv");
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (f.me) {
        const { error } = await sb.from("profiles").update({ name: f.me.value.trim() }).eq("id", me.id);
        if (error) return say(document.getElementById("inv-msg"), error.message, true);
        myName = f.me.value.trim(); myProfile.name = myName;
      }
      const { data, error } = await sb.from("invites").insert({ site: C.site, friend_name: f.friend.value.trim() }).select("code").single();
      if (error) return say(document.getElementById("inv-msg"), "Couldn't make a link: " + error.message, true);
      const url = link(data.code);
      const text = `I'm on ${C.siteName}, where friends rent ${S.things} to friends. Here's your invite:`;
      document.getElementById("inv-new").innerHTML = `<p class="net-note">Send this to ${esc(f.friend.value.trim() || "your friend")}:<br><code>${esc(url)}</code></p>
        <div class="net-actions"><button class="btn btn-primary btn-sm" type="button" id="share">Share</button><button class="btn btn-ghost btn-sm" type="button" id="copy">Copy link</button></div>`;
      document.getElementById("copy").onclick = async () => { try { await navigator.clipboard.writeText(url); say(document.getElementById("inv-msg"), "Copied."); } catch (_) { say(document.getElementById("inv-msg"), "Copy it from the box above.", true); } };
      document.getElementById("share").onclick = async () => {
        if (navigator.share) { try { await navigator.share({ title: C.siteName, text, url }); } catch (_) {} }
        else location.href = `mailto:?subject=${encodeURIComponent("An invite to " + C.siteName)}&body=${encodeURIComponent(text + "\n" + url)}`;
      };
    });
  }

  (C.mode === "join" ? join : app)().catch((err) =>
    html(`<div class="net-panel"><h1>Something went wrong.</h1><p class="lead">${esc(err.message || err)}</p></div>`));
})();
