/* sign-daily.mjs: once a day. Sends agreements whose "send on" date has come, reminds people two days
 * before the date to sign by (email agreements only), and deletes agreements 12 months after they were made. */
import * as C from "../lib/sign-core.mjs";

export default async () => {
  const s = C.store();
  const { blobs } = await s.list({ prefix: "a/" });
  const today = C.today(), soon = C.addDays(today, 2);
  const n = { sent: 0, reminded: 0, deleted: 0, failed: 0 };
  for (const { key } of blobs) {
    try {
      const rec = await s.get(key, { type: "json" });
      if (!rec) continue;
      if (rec.keepUntil < today) { await C.remove(s, rec.id); n.deleted++; continue; }
      if (rec.delivery !== "email" || !C.mailOn()) continue;
      const st = await C.view(s, rec, "m");
      if (st.status === "signed") { await C.finished(s, rec); continue; }
      if (st.status === "scheduled" && rec.sendOn <= today) { n.failed += (await C.invite(s, rec)).length; n.sent++; continue; }
      if (st.status === "waiting" && rec.signBy === soon && !(await s.get("n/" + rec.id, { type: "json" }))) {
        await s.setJSON("n/" + rec.id, { at: new Date().toISOString() });
        n.failed += (await C.remind(rec, st)).length; n.reminded++;
      }
    } catch (e) { n.failed++; console.error("sign-daily", e && e.message); }
  }
  console.log("sign-daily", JSON.stringify(n));
};

export const config = { schedule: "20 13 * * *" };
