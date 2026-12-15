/* ============================================================
   GET /.netlify/functions/listing?id=ID            the car, public part only
   GET /.netlify/functions/listing?id=ID&photo=N    photo N as a JPEG

   Reads what new-listing.mjs saved in Netlify Blobs (store "listings")
   for the dealer page, /car.html?id=ID. The seller's name, email and
   phone, the reserve, the lowest price, the full postal code and the
   dealers they picked never leave this function.
   ============================================================ */
import { getStore } from "../lib/blobs.mjs";

const json = (status, body) => new Response(JSON.stringify(body), {
  status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
});

export default async (req) => {
  const u = new URL(req.url);
  const id = (u.searchParams.get("id") || "").toUpperCase();
  if (!/^[A-Z0-9]{8,20}$/.test(id)) return json(400, { error: "Bad id" });
  const store = getStore("listings");

  const photo = u.searchParams.get("photo");
  if (photo) {
    if (!/^[1-8]$/.test(photo)) return json(400, { error: "Bad photo" });
    const buf = await store.get(`${id}/photo-${photo}`, { type: "arrayBuffer" });
    if (!buf) return json(404, { error: "Not found" });
    return new Response(buf, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=86400", "X-Robots-Tag": "noindex" } });
  }

  const rec = await store.get(id, { type: "json" });
  if (!rec) return json(404, { error: "Not found" });
  const t = rec.terms || {};
  const auction = rec.kind === "auction";
  return json(200, {
    id: rec.id, kind: rec.kind, test: !!rec.test, created: rec.created, status: rec.status || "open",
    car: rec.car, timeline: rec.timeline, notes: rec.notes, photos: rec.photos || 0, estimate: rec.estimate,
    location: { place: rec.location && rec.location.place, province: rec.location && rec.location.province, fsa: rec.location && rec.location.fsa },
    terms: auction ? { startingBid: t.startingBid || 0, closesAt: t.closesAt || "", hasReserve: (t.reserve || 0) > 0 } : {},
  });
};
