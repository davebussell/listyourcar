// Dave, Dec 21, 2026: gate the useful part (dealer contacts), not the site. Every page stays open,
// and so do dealer names, places, brands and counts. A visitor who isn't a free member gets the
// dealer list without phone numbers (websites stay: the buyer's take is read from them;
// opted-in dealer emails stay because send-to-dealers.mjs reads them from this file); signing in with an emailed
// code (netlify/functions/gate.mjs) brings them back. Real server-side gating: the contacts
// are never sent to a visitor who isn't a member.
export default async (req, context) => {
  const res = await context.next();
  if (!res.ok) return res;
  let member = false;
  const cookie = req.headers.get("cookie") || "";
  if (/(?:^|;\s*)__Host-gk=[a-f0-9]{64}/.test(cookie)) {
    try {
      const r = await fetch(new URL("/api/gate/check", req.url), { headers: { cookie }, redirect: "error", cache: "no-store" });
      member = r.status === 204;
    } catch { member = false; }
  }
  const headers = new Headers(res.headers);
  headers.set("cache-control", "private, no-store");
  headers.set("vary", "Cookie");
  headers.delete("etag");
  headers.delete("last-modified");
  // The page for dealers (checking their own listing) keeps the numbers.
  const ref = req.headers.get("referer") || "";
  let fromDealerPage = false;
  try { const u = new URL(ref); fromDealerPage = u.host === new URL(req.url).host && /^\/dealers(\.html)?$/.test(u.pathname); } catch {}
  if (member || fromDealerPage) return new Response(res.body, { status: 200, headers });
  const data = await res.json();
  data.gated = true;
  data.dealers = data.dealers.map((row) => {
    const r = row.slice();
    r[3] = "";   // phone
    return r;
  });
  headers.set("content-type", "application/json; charset=utf-8");
  return new Response(JSON.stringify(data), { status: 200, headers });
};

export const config = { path: "/data/dealers.json" };
