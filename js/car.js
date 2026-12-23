/* ============================================================
   listyourcar.ca — the dealer page for a seller's car (car.html?id=...)

   Reads the public part of a saved listing from
   /.netlify/functions/listing (see netlify/functions/new-listing.mjs).
   Dealers see the car, the photos and the town; the seller's contact
   details, reserve and lowest price are never sent to this page.
   An offer goes to listyourcar.ca (the Netlify Form "lead"), not to the
   seller directly.
   ============================================================ */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const money = (n) => "$" + Math.round(Number(n) || 0).toLocaleString("en-CA");
  const LBL = {
    condition: { excellent: "Excellent", good: "Good", fair: "Fair", "needs-work": "Needs work" },
    accidents: { none: "No accidents", minor: "Minor accident or claim", major: "Major accident or claim", unsure: "Not sure" },
    lien: { no: "Paid off", yes: "Loan or lease owing", unsure: "Not sure" },
    timeline: { now: "As soon as possible", "2w": "Within 2 weeks", month: "Within a month", browsing: "Seeing what it gets" },
  };
  const api = (id, extra = "") => `/.netlify/functions/listing?id=${encodeURIComponent(id)}${extra}`;

  async function page() {
    const wrap = $("#car-wrap");
    if (!wrap) return;
    const id = new URLSearchParams(location.search).get("id") || "";
    wrap.innerHTML = `<p class="muted">Loading the car…</p>`;
    let c = null;
    try { const r = await fetch(api(id)); if (r.ok) c = await r.json(); } catch { c = null; }
    if (!c) {
      wrap.innerHTML = `<h1 class="ad-title">We couldn't find that car</h1><p class="muted">The link may be mistyped, or the seller has withdrawn it. <a class="link" href="/contact.html?subject=buying">Ask us about it</a>.</p>`;
      return;
    }
    const v = c.car || {}, loc = c.location || {}, t = c.terms || {};
    const title = [v.year, v.make, v.model].filter(Boolean).join(" ");
    const where = [loc.place, loc.province].filter(Boolean).join(", ") + (loc.fsa ? ` (${loc.fsa})` : "");
    const photos = Array.from({ length: c.photos || 0 }, (_, i) => api(id, `&photo=${i + 1}`));
    const closes = t.closesAt ? new Date(t.closesAt) : null;
    const open = !(closes && closes.getTime() < Date.now()) && c.status !== "closed";
    document.title = `${title}${v.trim ? " " + v.trim : ""}, ${Number(v.mileage).toLocaleString("en-CA")} km | listyourcar.ca`;

    wrap.innerHTML = `
      ${c.test ? `<div class="demo-note"><strong>Test listing.</strong> This car was entered to test the site and is not for sale.</div>` : ""}
      <div class="ad-grid">
        <div class="ad-main">
          <div class="ad-media">${photos.length ? `<img src="${photos[0]}" alt="${esc(title)}" id="car-main" />` : '<span class="ac-noimg">No photo yet</span>'}</div>
          ${photos.length > 1 ? `<div class="car-thumbs">${photos.map((p, i) => `<button type="button" class="car-thumb${i ? "" : " active"}" data-src="${p}" aria-label="Photo ${i + 1}"><img src="${p}" alt="" loading="lazy" /></button>`).join("")}</div>` : ""}
          <h1 class="ad-title">${esc(title)}</h1>
          <p class="ad-trim">${esc(v.trim || "")}</p>
          <dl class="ad-specs">
            <div><dt>Distance</dt><dd>${Number(v.mileage).toLocaleString("en-CA")} km</dd></div>
            <div><dt>Condition</dt><dd>${esc(LBL.condition[v.condition] || v.condition || "")}</dd></div>
            <div><dt>Accidents</dt><dd>${esc(LBL.accidents[v.accidents] || "Not stated")}</dd></div>
            <div><dt>Loan or lease</dt><dd>${esc(LBL.lien[v.lien] || "Not stated")}</dd></div>
            <div><dt>Location</dt><dd>${esc(where)}</dd></div>
            <div><dt>Wants to sell</dt><dd>${esc(LBL.timeline[c.timeline] || "")}</dd></div>
            ${v.vin ? `<div><dt>VIN</dt><dd class="car-vin">${esc(v.vin)}</dd></div>` : ""}
            ${v.colour ? `<div><dt>Colour</dt><dd>${esc(v.colour)}</dd></div>` : ""}
          </dl>
          ${c.notes ? `<section class="ad-section"><span class="index">01</span><h2>In the owner's words</h2><p class="car-notes">${esc(c.notes)}</p></section>` : ""}
          ${c.estimate && c.estimate.bidLow ? `<section class="ad-section"><span class="index">${c.notes ? "02" : "01"}</span><h2>What it should fetch</h2>
            <p class="muted">Our Smart Estimate puts competitive dealer bids between <strong>${money(c.estimate.bidLow)}</strong> and <strong>${money(c.estimate.bidHigh)}</strong>.</p></section>` : ""}
        </div>
        <aside class="ad-side">
          <div class="bidbox${open ? "" : " is-closed"}">
            ${c.kind === "auction" && closes ? `<div class="bb-clock"><span class="bb-label">${open ? "Offers close" : "Closed"}</span>
              <span class="muted small">${closes.toLocaleString("en-CA", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</span></div>` : ""}
            ${c.kind === "auction" && t.startingBid ? `<div class="bb-current"><span class="bb-label">Opening bid</span><span class="bb-amt">${money(t.startingBid)}</span>
              <span class="bb-reserve">${t.hasReserve ? "The owner has set a reserve" : "No reserve"}</span></div>` : ""}
            ${open ? `
            <form id="offer-form" class="bb-form" novalidate>
              <span class="bb-label">Make an offer</span>
              <label>Your offer
                <div class="bb-input"><span class="bb-cur">$</span><input type="number" name="amount" min="100" step="50" inputmode="numeric" required /></div>
              </label>
              <label>Dealership<input type="text" name="dealership" autocomplete="organization" required /></label>
              <label>Your name<input type="text" name="name" autocomplete="name" required /></label>
              <label>Email<input type="email" name="email" autocomplete="email" required /></label>
              <label>Phone<input type="tel" name="phone" autocomplete="tel" required /></label>
              <label>Note <span class="muted small">optional</span><textarea name="note" rows="2" placeholder="Subject to inspection, pickup this week"></textarea></label>
              <label class="hp" aria-hidden="true">Website<input type="text" name="website" tabindex="-1" autocomplete="off" /></label>
              <p class="flow-error" id="offer-err" role="alert"></p>
              <button type="submit" class="btn btn-primary btn-block">Send my offer</button>
              <p class="muted small">Your offer goes to listyourcar.ca, and we pass it to the owner with your contact details.</p>
            </form>` : `<p class="bb-closed-note">Offers on this car have closed.</p>`}
          </div>
        </aside>
      </div>`;

    wrap.querySelectorAll(".car-thumb").forEach((b) => b.addEventListener("click", () => {
      $("#car-main").src = b.dataset.src;
      wrap.querySelectorAll(".car-thumb").forEach((x) => x.classList.toggle("active", x === b));
    }));

    const form = $("#offer-form");
    form && form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(form));
      const err = $("#offer-err");
      const amount = Math.round(Number(f.amount));
      if (f.website) return;
      if (!(amount >= 100)) { err.textContent = "Add your offer."; form.amount.focus(); return; }
      if (!f.dealership.trim()) { err.textContent = "Add your dealership's name."; form.dealership.focus(); return; }
      if (!f.name.trim()) { err.textContent = "Add your name."; form.name.focus(); return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) { err.textContent = "Add an email we can reach you at."; form.email.focus(); return; }
      if (f.phone.replace(/\D/g, "").length < 10) { err.textContent = "Add a phone number with area code."; form.phone.focus(); return; }
      err.textContent = "";
      const btn = form.querySelector("button[type=submit]");
      btn.disabled = true; btn.textContent = "Sending…";
      const vehicle = [v.year, v.make, v.model, v.trim].filter(Boolean).join(" ");
      const r = await window.submitForm({
        kind: "offer", subject: `${c.test ? "[TEST] " : ""}Dealer offer ${money(amount)}: ${vehicle} (${id})`,
        name: f.name.trim(), email: f.email.trim(), phone: f.phone.trim(),
        message: [`Offer: ${money(amount)}`, `Dealership: ${f.dealership.trim()}`, `Car: ${vehicle}, ${Number(v.mileage).toLocaleString("en-CA")} km, ${where}`,
                  `Listing: ${location.origin}/car.html?id=${id}`, f.note ? `Note: ${f.note.trim()}` : ""].filter(Boolean).join("\n"),
        listing: id, amount, dealership: f.dealership.trim(),
      });
      if (r && r.ok) {
        form.outerHTML = `<div class="bb-closed-note"><strong>Offer sent: ${money(amount)}.</strong> We'll pass it to the owner, and they or we will reply to ${esc(f.email.trim())}.</div>`;
        window.Analytics && Analytics.track("dealer_offer_sent", { listing: id });
      } else {
        btn.disabled = false; btn.textContent = "Send my offer";
        err.textContent = "That didn't go through. Try again, or email contact@listyourcar.ca.";
      }
    });
  }

  window.pageCar = page;
})();
