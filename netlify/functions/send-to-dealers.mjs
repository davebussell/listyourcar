/* ============================================================
   POST /.netlify/functions/send-to-dealers

   Sends a seller's message to the dealers they picked in the start
   flow, from contact@listyourcar.ca through Resend, one email per
   dealer, replies going straight to the seller, Dave on CC.

   Only dealers who opted in get mail: the address is looked up here,
   from the published data/dealers.json (row[9], filled from
   data/dealer-emails.json — see build-dealers.js and
   js/dealer-claim.js). An address sent by the browser is never used,
   so this cannot be turned into a relay to anyone else.

   Environment (Netlify → Project configuration → Environment variables):
     RESEND_API_KEY        required; a sending-only key for listyourcar.ca
     LEAD_CC               optional; default dave@clickshift.ca
     DEALER_EMAIL_TEST_TO  optional; when set, every dealer email goes to
                           this address instead (for deploy previews and tests)
   ============================================================ */

const FROM = "List Your Car <contact@listyourcar.ca>";
const MAX_DEALERS = 15;
const EMAIL_RE = /^[^\s@<>",]+@[^\s@<>",]+\.[^\s@<>",]+$/;

const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const clean = (s, max) => String(s == null ? "" : s).replace(/\r/g, "").slice(0, max);

export default async (req) => {
  if (req.method !== "POST") return json(405, { error: "POST only" });

  const key = process.env.RESEND_API_KEY;
  if (!key) return json(503, { error: "Sending is not set up yet" });

  let p;
  try { p = await req.json(); } catch { return json(400, { error: "Bad request" }); }

  // Honeypot: people never see this field, bots fill it.
  if (p.website) return json(200, { sent: [], skipped: [] });

  const seller = p.seller || {};
  const name = clean(seller.name, 120).trim();
  const email = clean(seller.email, 200).trim();
  const phone = clean(seller.phone, 40).trim();
  if (!name || !EMAIL_RE.test(email)) return json(400, { error: "Your name and email are needed" });

  const wanted = Array.isArray(p.dealers) ? p.dealers.slice(0, MAX_DEALERS) : [];
  if (!wanted.length) return json(400, { error: "No dealers picked" });

  // The published dealer list is the only source of addresses.
  let data;
  try {
    const r = await fetch(new URL("/data/dealers.json", req.url));
    data = await r.json();
  } catch {
    return json(502, { error: "Couldn't read the dealer list" });
  }

  const cc = (process.env.LEAD_CC || "dave@clickshift.ca").split(",").map((s) => s.trim()).filter(Boolean);
  const testTo = (process.env.DEALER_EMAIL_TEST_TO || "").trim();
  const sent = [], skipped = [];

  for (const item of wanted) {
    const id = String(item && item.id || "");
    const i = Number(id.replace(/^d/, ""));
    const row = Number.isInteger(i) && i >= 0 && i < data.dealers.length ? data.dealers[i] : null;
    const to = row && row[9];
    if (!to || !EMAIL_RE.test(to)) { skipped.push(id); continue; }

    const dealerName = row[0];
    const subject = clean(item.subject, 200).trim() || "A car for sale near you — your offer?";
    const body = clean(item.body, 5000).trim();
    const footer = [
      "",
      "--",
      `${name} sent this through listyourcar.ca to dealers who asked to receive seller requests.`,
      `Reply to this email to answer ${name} directly${phone ? `, or call ${phone}` : ""}.`,
      "To stop receiving seller requests, reply STOP to contact@listyourcar.ca.",
    ].join("\n");

    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: FROM,
        to: [testTo || to],
        cc,
        reply_to: email,
        subject: testTo ? `[TEST for ${dealerName}] ${subject}` : subject,
        text: body + "\n" + footer,
        tags: [{ name: "kind", value: "dealer_request" }],
      }),
    });
    if (r.ok) sent.push(id); else skipped.push(id);
  }

  return json(200, { sent, skipped });
};
