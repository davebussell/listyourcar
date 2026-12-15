/* ============================================================
   listyourcar.ca — handing a seller's car to us

   LYCLead.photos(files)  shrinks photos in the browser to JPEGs
                          (1600 px on the long side) so several fit in
                          one request, even straight off a phone.
   LYCLead.send(payload)  posts the car to /.netlify/functions/new-listing,
                          which emails one complete lead with the photos.
                          If that fails, the lead still goes to the
                          Netlify Form "lead" (js/config.js), so nothing
                          is lost.

   Add ?lyctest=1 to the page address to mark a submission as a test.
   ============================================================ */
window.LYCLead = (() => {
  const MAX = 8, EDGE = 1600, QUALITY = 0.78;

  function shrink(file) {
    return new Promise((resolve) => {
      if (!file || !/^image\//.test(file.type || "image/")) return resolve(null);
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, EDGE / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.round(img.naturalWidth * scale), h = Math.round(img.naturalHeight * scale);
        const c = document.createElement("canvas");
        c.width = w; c.height = h;
        const g = c.getContext("2d");
        g.fillStyle = "#fff"; g.fillRect(0, 0, w, h);
        g.drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        const data = c.toDataURL("image/jpeg", QUALITY);
        resolve({ content: data.split(",")[1], width: w, height: h });
      };
      img.onerror = () => { URL.revokeObjectURL(url); resolve(null); };   // a format this browser can't read
      img.src = url;
    });
  }

  async function photos(files) {
    const list = Array.from(files || []).slice(0, MAX);
    const out = [];
    for (const f of list) { const p = await shrink(f); if (p) out.push(p); }
    return { photos: out, skipped: Math.max(0, Array.from(files || []).length - out.length) };
  }

  const isTest = () => /(^|[?&])lyctest=1\b/.test(location.search);

  function summary(p) {
    const c = p.car || {}, l = p.location || {};
    return [
      [c.year, c.make, c.model, c.trim].filter(Boolean).join(" "),
      c.vin ? "VIN " + c.vin : "",
      c.mileage ? Number(c.mileage).toLocaleString("en-CA") + " km" : "",
      c.condition ? "Condition: " + c.condition : "",
      c.accidents ? "Accidents: " + c.accidents : "",
      c.lien ? "Money owing: " + c.lien : "",
      [l.place, l.province, l.postal].filter(Boolean).join(" "),
      p.timeline ? "Timeline: " + p.timeline : "",
      p.notes || "",
    ].filter(Boolean).join("\n");
  }

  async function send(payload) {
    const p = { ...payload, page: location.pathname, test: isTest() || !!payload.test, website: payload.website || "" };
    try {
      const r = await fetch("/.netlify/functions/new-listing", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(p),
      });
      const body = await r.json().catch(() => ({}));
      if (r.ok) return { ok: true, via: "email", ...body };
      // A missing or wrong detail: tell the seller what to fix, don't send a half lead.
      if (r.status === 400) return { ok: false, error: body.error || "Something in the form needs another look.", field: body.field };
    } catch { /* network trouble: fall through to the form */ }
    // Backup: the Netlify Form keeps a readable record (photos can't go this way).
    const { photos: _drop, ...rest } = p;
    const vehicle = [p.car && p.car.year, p.car && p.car.make, p.car && p.car.model].filter(Boolean).join(" ");
    const res = window.submitForm ? await window.submitForm({
      ...rest, kind: p.kind, subject: (p.test ? "[TEST] " : "") + (p.kind === "auction" ? "New auction: " : "Dealer request: ") + vehicle,
      name: p.seller && p.seller.name, email: p.seller && p.seller.email, phone: p.seller && p.seller.phone,
      message: summary(p) + (p.photos && p.photos.length ? `\n(${p.photos.length} photos could not be sent this way)` : ""),
    }) : { ok: false };
    return { ok: !!(res && res.ok), via: "form" };
  }

  /* check(form, rules): rules is a list of [fieldName, test]. A test
     returns a message when the field needs fixing, or "" when it's fine.
     Marks each problem under its field, focuses the first, and returns
     true only when everything passed. */
  function check(form, rules) {
    form.querySelectorAll(".field-error").forEach((n) => n.remove());
    form.querySelectorAll(".is-invalid").forEach((n) => n.classList.remove("is-invalid"));
    let first = null;
    for (const [name, test] of rules) {
      const el = form.elements[name];
      const msg = test(el && el.type === "file" ? el.files : (el ? String(el.value || "").trim() : ""));
      if (!msg) continue;
      const host = el && el.closest("[data-field], label");
      if (host) {
        host.classList.add("is-invalid");
        const n = document.createElement("span");
        n.className = "field-error"; n.textContent = msg;
        host.appendChild(n);
      }
      if (!first) first = el;
    }
    if (first) { first.focus({ preventScroll: true }); first.scrollIntoView({ block: "center", behavior: "smooth" }); }
    return !first;
  }

  // Tests shared by every form that hands us a car.
  const T = {
    year: (v) => /^(19[5-9]\d|20[0-2]\d)$/.test(v) ? "" : "Add the model year, like 2019.",
    text: (what) => (v) => v ? "" : `Add the ${what}.`,
    km: (v) => Number(String(v).replace(/[^\d]/g, "")) > 0 ? "" : "Add the kilometres on the odometer.",
    pick: (v) => v ? "" : "Choose one.",
    postal: (v) => /^[A-Za-z]\d[A-Za-z]\s?(\d[A-Za-z]\d)?$/.test(v) ? "" : "Add the postal code where the car is, like M4M 2B4.",
    name: (v) => v ? "" : "Add your name.",
    email: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? "" : "Add an email we can reach you at.",
    phone: (v) => v.replace(/\D/g, "").length >= 10 ? "" : "Add a phone number with the area code.",
    vin: (v) => !v || /^[A-HJ-NPR-Z0-9]{17}$/i.test(v.replace(/\s/g, "")) ? "" : "A VIN is 17 letters and numbers. Check it, or leave it blank and add a photo.",
  };

  return { photos, send, isTest, check, T };
})();
