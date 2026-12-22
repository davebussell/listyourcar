/* sign.mjs: agreements signed by everyone in them (Dave, Dec 22, 2026).
 * The same file runs on listyourspace.ca and listyourcar.ca; what differs is in ../lib/sign-site.mjs.
 *
 *   GET  /api/sign/config                  -> {mail, member, email}
 *   POST /api/sign/create  {...}           -> {id, manage, people:[{name, role, link?}], delivery}
 *   POST /api/sign/view    {id, who, token} -> the agreement, who has signed, what this person may do
 *   POST /api/sign/file    {id, who, token} -> the attached PDF
 *   POST /api/sign/sign    {id, who, token, name, img, agree, hash}
 *   POST /api/sign/decline {id, who, token, note}
 *   POST /api/sign/remind | cancel | delete {id, who:"m", token}
 *
 * An agreement never changes after it is created: its text and its fingerprint (SHA-256) are fixed,
 * and each signature is stored in its own record so two people can sign at the same moment.
 * Mail is sent only when the site has a sending key AND the person sending has confirmed their own
 * email address (the site's free account); otherwise the creator passes each link on themselves.
 */
import { SITE } from "../lib/sign-site.mjs";
import * as C from "../lib/sign-core.mjs";

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { "content-type": "application/json", "cache-control": "private, no-store", "x-robots-tag": "noindex" },
});
const bad = (error, status = 400) => json({ error }, status);
const ip = (req, context) => context?.ip || req.headers.get("x-nf-client-connection-ip") || "0";
const sameSite = (req) => {
  const o = req.headers.get("origin");
  if (!o) return true;
  try { return new URL(o).host === new URL(req.url).host; } catch { return false; }
};

export default async (req, context) => {
  const route = new URL(req.url).pathname.replace(/^\/api\/sign\/?/, "").replace(/\/$/, "");
  try {
    const s = C.store();
    if (req.method === "GET" && route === "config") {
      const m = C.mailOn() ? await C.member(req) : null;
      return json({ mail: C.mailOn(), member: !!m, email: m ? m.email : "" });
    }
    if (req.method !== "POST") return bad("method", 405);
    if (!sameSite(req)) return bad("Cross-site request refused.", 403);
    const raw = await req.text();
    if (raw.length > C.MAX_BODY) return bad("That file is too big. The limit is 4 MB.", 413);
    let b;
    try { b = JSON.parse(raw); } catch { return bad("Bad request"); }

    if (route === "create") {
      if (b.website) return json({ ok: true });   // honeypot
      if (await C.limited(s, "create:" + ip(req, context), 15, 3600)) return bad("That's a lot of agreements in an hour. Try again later.", 429);
      let sender = null;
      if (b.delivery === "email") {
        if (!C.mailOn()) return bad("Sending by email isn't available here yet. Use the links instead.");
        sender = await C.member(req);
        if (!sender) return bad("Confirm your email first.", 401);
        if (await C.limited(s, "mail:" + sender.email, 20, 86400)) return bad("You've sent a lot today. Try again tomorrow, or use the links.", 429);
      }
      const made = C.make(b, sender);
      if (made.error) return bad(made.error);
      const { rec, pdf } = made;
      if (pdf) await s.set("f/" + rec.id, pdf);
      await s.setJSON("a/" + rec.id, rec);
      let failed = [];
      if (rec.delivery === "email" && !rec.sendOn) failed = await C.invite(s, rec);
      return json({
        id: rec.id, manage: C.link(rec, "m"), delivery: rec.delivery, sendOn: rec.sendOn, failed,
        people: rec.people.map((p, i) => ({ name: p.name, role: p.role, ...(C.mayShowLink(rec, i) ? { link: C.link(rec, i) } : {}) })),
      });
    }

    const id = String(b.id || ""), token = String(b.token || "");
    if (!/^[a-f0-9]{20}$/.test(id) || !/^[a-f0-9]{40}$/.test(token)) return bad("This link isn't complete. Copy the whole link and try again.", 404);
    if (await C.limited(s, "open:" + ip(req, context), 400, 3600)) return bad("Too many requests. Try again in an hour.", 429);
    const rec = await s.get("a/" + id, { type: "json" });
    const who = b.who === "m" ? "m" : Number(b.who);
    if (!rec || !C.allowed(rec, who, token)) return bad("We can't find that agreement. It may have been deleted by the person who made it.", 404);
    const manager = who === "m";

    if (route === "view") {
      if (!manager && !(await s.get(`v/${id}/${who}`, { type: "json" }))) await s.setJSON(`v/${id}/${who}`, { at: new Date().toISOString() });
      return json(await C.view(s, rec, who));
    }
    if (route === "file") {
      if (!rec.file) return bad("There's no file on this one.", 404);
      const buf = await s.get("f/" + id, { type: "arrayBuffer" });
      if (!buf) return bad("The file isn't there any more.", 404);
      return new Response(buf, { headers: { "content-type": "application/pdf", "content-disposition": "attachment", "cache-control": "private, no-store", "x-content-type-options": "nosniff", "x-robots-tag": "noindex" } });
    }
    if (route === "sign" || route === "decline") {
      if (manager) return bad("This link follows the agreement. Use your own signing link to sign.", 403);
      const st = await C.view(s, rec, who);
      if (st.status === "cancelled") return bad("This agreement was cancelled, so it can't be signed.", 409);
      if (st.status === "declined") return bad("Someone has declined this agreement, so it can't be signed.", 409);
      if (st.status === "expired") return bad("The date to sign by has passed. Ask for a new one.", 409);
      if (st.status === "scheduled") return bad("This agreement hasn't been sent yet.", 409);
      if (st.people[who].signedAt) return bad("You've already signed this.", 409);
      const at = new Date().toISOString();
      if (route === "decline") {
        await s.setJSON(`s/${id}/${who}`, { declined: at, note: C.clean(b.note, 500) });
        return json(await C.view(s, rec, who));
      }
      const name = C.line(b.name, 80);
      if (name.length < 2) return bad("Type your full name to sign.");
      if (b.agree !== true) return bad("Tick the box to say you've read it and agree.");
      if (b.hash !== rec.hash) return bad("The agreement on your screen doesn't match the one on file. Reload the page and read it again.", 409);
      const img = String(b.img || "");
      if (img && (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(img) || img.length > 120000)) return bad("That drawing couldn't be saved. Clear it and try again, or sign with your typed name.");
      await s.setJSON(`s/${id}/${who}`, { at, name, img, hash: rec.hash });
      const after = await C.view(s, rec, who);
      if (after.status === "signed" && rec.delivery === "email" && !(await s.get("c/" + id, { type: "json" }))) {
        await C.finished(rec, after);
        await s.setJSON("c/" + id, { at }).catch(() => {});
      }
      return json(after);
    }
    if (!manager) return bad("Only the person who made this agreement can do that.", 403);
    if (route === "remind") {
      if (rec.delivery !== "email") return bad("This one uses links, so send the link again yourself.");
      const st = await C.view(s, rec, "m");
      if (st.status !== "waiting") return bad("There's nobody to remind on this one.", 409);
      if (await C.limited(s, "remind:" + id, 1, 86400)) return bad("A reminder already went out today. Try again tomorrow.", 429);
      const failed = await C.remind(rec, st);
      return json({ ok: true, failed });
    }
    if (route === "cancel") {
      const st = await C.view(s, rec, "m");
      if (st.status === "signed") return bad("Everyone has signed, so it can't be cancelled here. If you both want to end it, write that down and sign it.", 409);
      await s.setJSON("x/" + id, { at: new Date().toISOString() });
      return json(await C.view(s, rec, "m"));
    }
    if (route === "delete") { await C.remove(s, id); return json({ ok: true, deleted: true }); }
    return bad("not found", 404);
  } catch (e) {
    console.error("sign", e && e.message);
    return bad("Something went wrong on our side. Nothing was signed or sent. Try again in a minute.", 503);
  }
};

export const config = { path: "/api/sign/*" };
