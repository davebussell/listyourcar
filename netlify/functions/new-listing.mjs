/* ============================================================
   POST /.netlify/functions/new-listing

   A seller has handed us a car: an auction listing (sell.html) or a
   "get dealers bidding" request (start.html). This sends the site
   owner one clear email with everything a dealer needs to bid, the
   seller's photos attached, so it can be read on a phone and
   forwarded to a dealer as it is. Replies go straight to the seller.

   The car is also saved (Netlify Blobs, store "listings") so it has a
   page a dealer can open: /car.html?id=..., served by listing.mjs. That
   page shows the car, the photos, the town and the first three
   characters of the postal code; never the seller's contact details,
   reserve or lowest price.

   The recipients are fixed here and in the environment; nothing the
   browser sends can change who receives it. Nothing is sent to the
   seller or to any dealer.

   Environment (Netlify → Project configuration → Environment variables):
     RESEND_API_KEY   required; a sending-only key for listyourcar.ca
     LEAD_TO          optional; default contact@listyourcar.ca
     LEAD_CC          optional; default dave@clickshift.ca
   ============================================================ */

import { getStore } from "../lib/blobs.mjs";

const FROM = "List Your Car leads <leads@listyourcar.ca>";
const EMAIL_RE = /^[^\s@<>",]+@[^\s@<>",]+\.[^\s@<>",]+$/;
const MAX_PHOTOS = 8;
const MAX_PHOTO_B64 = 1_500_000;          // about 1.1 MB per photo after the browser shrinks it
const MAX_TOTAL_B64 = 5_200_000;          // stays under the 6 MB function request limit

const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const clean = (s, max = 200) => String(s == null ? "" : s).replace(/\r/g, "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, max);
const oneLine = (s, max) => clean(s, max).replace(/\s+/g, " ");
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const money = (n) => (Number(n) > 0 ? "$" + Math.round(Number(n)).toLocaleString("en-CA") : "");
const km = (n) => (Number(n) > 0 ? Math.round(Number(n)).toLocaleString("en-CA") + " km" : "");

const LABELS = {
  condition: { excellent: "Excellent, no needs", good: "Good, normal wear", fair: "Fair, cosmetic or minor mechanical", "needs-work": "Needs work" },
  accidents: { none: "No accidents", minor: "Minor accident or claim", major: "Major accident or claim", unsure: "Not sure" },
  lien: { no: "Paid off, no money owing", yes: "Money still owing (loan or lease)", unsure: "Not sure" },
  timeline: { now: "As soon as possible", "2w": "Within 2 weeks", month: "Within a month", browsing: "Just seeing what it gets" },
};
const label = (group, v) => (v && LABELS[group][v]) || oneLine(v, 80);

function when(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return "";
  return d.toLocaleString("en-CA", { timeZone: "America/Toronto", weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" }) + " Eastern";
}

export default async (req) => {
  if (req.method !== "POST") return json(405, { error: "POST only" });
  const key = process.env.RESEND_API_KEY;
  if (!key) return json(503, { error: "Sending is not set up yet" });

  let p;
  try { p = await req.json(); } catch { return json(400, { error: "Bad request" }); }
  if (p.website) return json(200, { ok: true });               // honeypot: bots fill it, people never see it

  const kind = p.kind === "auction" ? "auction" : "dealers";
  const car = p.car || {}, loc = p.location || {}, seller = p.seller || {}, terms = p.terms || {};
  const name = oneLine(seller.name, 120), email = oneLine(seller.email, 200), phone = oneLine(seller.phone, 40);
  const year = oneLine(car.year, 4), make = oneLine(car.make, 40), model = oneLine(car.model, 60);
  if (!name || !EMAIL_RE.test(email)) return json(400, { error: "Your name and email are needed" });
  if (!/^\d{4}$/.test(year) || !make || !model) return json(400, { error: "The year, make and model are needed" });
  if (!(Number(car.mileage) > 0)) return json(400, { error: "The kilometres are needed" });
  if (phone.replace(/\D/g, "").length < 10) return json(400, { error: "A phone number is needed" });
  if (!/^[A-Z]\d[A-Z]/i.test(oneLine(loc.postal, 7))) return json(400, { error: "The postal code is needed" });
  for (const [g, v] of [["condition", car.condition], ["accidents", car.accidents], ["lien", car.lien], ["timeline", p.timeline]]) {
    if (!LABELS[g][v]) return json(400, { error: { condition: "The condition is needed", accidents: "The accident history is needed", lien: "Whether money is owing on it is needed", timeline: "When you want to sell is needed" }[g], field: g });
  }
  if (!oneLine(car.trim, 60)) return json(400, { error: "The trim is needed (or \"base\")" });
  if (p.kind === "auction" && !(Number((p.terms || {}).reserve) > 0)) return json(400, { error: "The reserve is needed" });

  const test = !!p.test || /^test\b/i.test(name);
  const trim = oneLine(car.trim, 60);
  const vin = oneLine(car.vin, 17).toUpperCase().replace(/[^A-HJ-NPR-Z0-9]/g, "");
  const vehicle = [year, make, model, trim].filter(Boolean).join(" ");
  const postal = oneLine(loc.postal, 7).toUpperCase();
  const town = oneLine(loc.place, 80).replace(/\s*\([^)]*\)/g, "").trim();   // "Ottawa (Parliament Hill)" reads as "Ottawa"
  const place = [town, oneLine(loc.province, 4)].filter(Boolean).join(", ");
  const est = p.estimate || {};
  const notes = clean(p.notes, 2000);
  const dealers = (Array.isArray(p.dealers) ? p.dealers : []).slice(0, 25)
    .map((d) => typeof d === "string" ? oneLine(d, 160) : [oneLine(d && d.name, 100), oneLine(d && d.city, 60)].filter(Boolean).join(", ")).filter(Boolean);

  // Photos: shrunk in the browser to JPEGs; anything else is dropped.
  const attachments = [];
  let total = 0;
  for (const ph of (Array.isArray(p.photos) ? p.photos : []).slice(0, MAX_PHOTOS)) {
    const b64 = String(ph && ph.content || "").replace(/^data:image\/[a-z]+;base64,/, "");
    if (!/^[A-Za-z0-9+/=]+$/.test(b64) || b64.length > MAX_PHOTO_B64 || total + b64.length > MAX_TOTAL_B64) continue;
    total += b64.length;
    attachments.push({ filename: `${year}-${make}-${model}-${attachments.length + 1}.jpg`.replace(/[^\w.-]+/g, "-"), content: b64 });
  }

  // Dealers can't quote blind: they need the VIN or at least one photo.
  if (!attachments.length && vin.length !== 17) return json(400, { error: "Add at least one photo, or the 17-character VIN" });

  /* ---- Save it, so dealers have a page to open ---- */
  const id = (Date.now().toString(36) + Math.random().toString(36).slice(2, 8)).toUpperCase();
  let link = "";
  try {
    const store = getStore("listings");
    for (let i = 0; i < attachments.length; i++) {
      await store.set(`${id}/photo-${i + 1}`, Buffer.from(attachments[i].content, "base64"));
    }
    await store.setJSON(id, {
      id, kind, test, created: new Date().toISOString(), status: "open",
      car: { year, make, model, trim, vin, mileage: Number(car.mileage) || 0, condition: car.condition,
             accidents: car.accidents, lien: car.lien, colour: oneLine(car.colour, 40) },
      location: { place: town, province: oneLine(loc.province, 4), fsa: postal.replace(/\s/g, "").slice(0, 3),
                  postal, market: oneLine(loc.market, 40) },
      terms: { reserve: Number(terms.reserve) || 0, startingBid: Number(terms.startingBid) || 0,
               closesAt: oneLine(terms.closesAt, 40), floor: Number(terms.floor) || 0 },
      timeline: p.timeline, notes, photos: attachments.length,
      estimate: { bidLow: Number(est.bidLow) || 0, bidHigh: Number(est.bidHigh) || 0, tradeIn: Number(est.tradeIn) || 0 },
      seller: { name, email, phone }, dealers,
    });
    link = `${(process.env.URL || new URL(req.url).origin).replace(/^http:/, "https:").replace(/\/$/, "")}/car.html?id=${id}`;
  } catch (err) {
    console.error("listing not saved:", err && err.message);   // the email still goes out
  }

  /* ---- The facts, in the order a dealer reads them ---- */
  const rows = [
    ["Vehicle", vehicle],
    ["VIN", vin],
    ["Kilometres", km(car.mileage)],
    ["Condition", label("condition", car.condition)],
    ["Accident history", label("accidents", car.accidents)],
    ["Loan or lease", label("lien", car.lien)],
    ["Colour", oneLine(car.colour, 40)],
    ["Located", [place, postal].filter(Boolean).join(" · ")],
    ["Wants to sell", label("timeline", p.timeline)],
    kind === "auction" ? ["Reserve (lowest sale)", money(terms.reserve)] : ["Lowest they'd take", money(terms.floor)],
    kind === "auction" ? ["Opening bid", money(terms.startingBid)] : null,
    kind === "auction" ? ["Auction closes", when(terms.closesAt)] : null,
    ["Our estimate", est.bidLow && est.bidHigh ? `${money(est.bidLow)} to ${money(est.bidHigh)} with dealers bidding (trade-in about ${money(est.tradeIn)})` : ""],
    ["Photos", attachments.length ? `${attachments.length} attached` : "None sent"],
    ["Dealer page", link],
  ].filter((r) => r && r[1]);
  const contact = [["Name", name], ["Email", email], ["Phone", phone]].filter((r) => r[1]);

  /* Auctions open May 1, 2027: until then sell.html sends no closing
     time, and the listing is early access for the first auctions. */
  const early = kind === "auction" && !when(terms.closesAt);
  const headline = kind === "auction" ? (early ? "Auction early access (auctions open May 1, 2027)" : "New auction listing") : "New request for dealer offers";
  const subject = `${test ? "[TEST] " : ""}${headline}: ${vehicle}${km(car.mileage) ? " · " + km(car.mileage) : ""}${place ? " · " + place : ""}`;
  const pad = Math.max(...rows.concat(contact).map((r) => r[0].length)) + 2;
  const line = ([k, v]) => (k + ":").padEnd(pad) + v;

  const text = [
    test ? "THIS IS A TEST SUBMISSION. Nothing to act on.\n" : null,
    `${headline} on listyourcar.ca`,
    "",
    "THE CAR",
    ...rows.map(line),
    notes ? "\nIN THE SELLER'S WORDS\n" + notes : null,
    "",
    "THE SELLER",
    ...contact.map(line),
    dealers.length ? `\nDEALERS THEY PICKED (${dealers.length})\n` + dealers.map((d) => "- " + d).join("\n") : null,
    "",
    link ? "The dealer page shows the car, photos and town, and takes offers. The seller's contact details, reserve and lowest price stay hidden." : null,
    "Reply to this email to answer the seller directly. To ask a dealer for an offer, forward it with the photos.",
    `Sent from ${oneLine(p.page, 80) || "listyourcar.ca"} at ${when(new Date().toISOString())}.`,
  ].filter((l) => l !== null).join("\n");

  const tr = ([k, v]) => k === "Dealer page" ? `<tr><td style="padding:6px 12px 6px 0;color:#666;white-space:nowrap;vertical-align:top">${esc(k)}</td><td style="padding:6px 0"><a href="${esc(v)}">${esc(v)}</a></td></tr>` : `<tr><td style="padding:6px 12px 6px 0;color:#666;white-space:nowrap;vertical-align:top">${esc(k)}</td><td style="padding:6px 0;color:#111;font-weight:600">${esc(v)}</td></tr>`;
  const html = `<div style="font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;font-size:15px;line-height:1.45;color:#111;max-width:620px">
${test ? `<p style="background:#fff3cd;padding:8px 12px;border-radius:6px"><strong>Test submission.</strong> Nothing to act on.</p>` : ""}
<p style="margin:0 0 4px;color:#666">${esc(headline)} on listyourcar.ca</p>
<h1 style="font-size:22px;margin:0 0 16px">${esc(vehicle)}</h1>
<table style="border-collapse:collapse;width:100%">${rows.map(tr).join("")}</table>
${notes ? `<h2 style="font-size:16px;margin:20px 0 6px">In the seller's words</h2><p style="white-space:pre-wrap;margin:0">${esc(notes)}</p>` : ""}
<h2 style="font-size:16px;margin:20px 0 6px">The seller</h2>
<table style="border-collapse:collapse">${contact.map(tr).join("")}</table>
${dealers.length ? `<h2 style="font-size:16px;margin:20px 0 6px">Dealers they picked (${dealers.length})</h2><ul style="margin:0;padding-left:20px">${dealers.map((d) => `<li>${esc(d)}</li>`).join("")}</ul>` : ""}
${link ? `<p style="margin-top:20px"><a href="${esc(link)}" style="background:#111;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none;display:inline-block">Open the dealer page</a><br><span style="color:#666;font-size:13px">Dealers see the car, photos and town, and can make an offer. The seller's contact details, reserve and lowest price stay hidden.</span></p>` : ""}
<p style="margin-top:20px;color:#666;font-size:13px">Reply to this email to answer the seller directly. To ask a dealer for an offer, forward it with the photos.</p>
</div>`;

  const to = (process.env.LEAD_TO || "contact@listyourcar.ca").split(",").map((s) => s.trim()).filter(Boolean);
  const cc = (process.env.LEAD_CC || "dave@clickshift.ca").split(",").map((s) => s.trim()).filter(Boolean);

  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: FROM, to, cc, reply_to: email, subject: subject.slice(0, 200), text, html,
      ...(attachments.length ? { attachments } : {}),
      tags: [{ name: "kind", value: test ? "listing_test" : "listing_" + kind }],
    }),
  });
  if (!r.ok) {
    console.error("resend failed:", r.status, await r.text().catch(() => ""));
    return json(link ? 200 : 502, link ? { ok: true, id, link, email: null, photos: attachments.length } : { error: "Couldn't send just now" });
  }
  const out = await r.json().catch(() => ({}));
  return json(200, { ok: true, id, link, email: out.id || null, photos: attachments.length });
};
