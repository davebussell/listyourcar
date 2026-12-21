/* gate.mjs: free accounts made with an emailed 6-digit code (Dave, Dec 21, 2026).
 * A visitor enters their email, gets a code, enters it, and is then a signed-in member of
 * this site: what they open on gated parts is counted against their account.
 * No password, no payment, no marketing email: only the code is sent.
 *
 *   POST /api/gate/code    {email}        -> {ok:true}  (same answer whether or not an account existed)
 *   POST /api/gate/verify  {email, code}  -> {ok:true}  + HttpOnly session cookie
 *   GET  /api/gate/me                     -> {member:boolean}
 *   GET  /api/gate/check                  -> 204 member, 401 not (used by the edge function)
 *   POST /api/gate/view    {path}         -> {ok:true}  counts a gated view for a member
 *   POST /api/gate/logout                 -> clears the cookie
 *
 * Storage: Netlify Blobs store "gate" (members m/<hash>, codes c/<hash>, sessions s/<hash>,
 * rate limits r/<hash>). Codes and session tokens are stored only as SHA-256 hashes.
 * Env: RESEND_API_KEY (sending key for the site's domain). GATE_FROM overrides the sender.
 */
import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { getStore } from "../lib/blobs.mjs";
import { SITE } from "../lib/gate-site.mjs";

const COOKIE = "__Host-gk";
const CODE_TTL = 15 * 60 * 1000, TRIES = 5, SESSION_DAYS = 180;
const EMAIL = /^[^\s@<>"',;]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}$/;
const sha = (s) => createHash("sha256").update(String(s)).digest("hex");
const ekey = (email) => sha("email:" + String(email).trim().toLowerCase());
const store = () => getStore({ name: "gate", consistency: "strong" });
const json = (body, status = 200, cookie) => {
  const headers = { "content-type": "application/json", "cache-control": "private, no-store", "x-robots-tag": "noindex" };
  if (cookie) headers["set-cookie"] = cookie;
  return new Response(JSON.stringify(body), { status, headers });
};
function readCookie(req, name) {
  for (const part of (req.headers.get("cookie") || "").split(";")) {
    const j = part.indexOf("=");
    if (j > 0 && part.slice(0, j).trim() === name) return part.slice(j + 1).trim();
  }
  return null;
}
async function body(req) {
  const t = await req.text();
  if (t.length > 4000) return {};
  try { return JSON.parse(t); } catch { return Object.fromEntries(new URLSearchParams(t)); }
}
function sameSite(req) {
  const o = req.headers.get("origin");
  if (!o) return true;
  try { return new URL(o).host === new URL(req.url).host; } catch { return false; }
}
async function limited(s, key, max, windowSec) {
  const k = "r/" + sha(key + ":" + Math.floor(Date.now() / 1000 / windowSec));
  const n = ((await s.get(k, { type: "json" })) || 0) + 1;
  await s.setJSON(k, n);
  return n > max;
}
async function member(req, s) {
  const tok = readCookie(req, COOKIE);
  if (!tok || !/^[a-f0-9]{64}$/.test(tok)) return null;
  const sess = await s.get("s/" + sha(tok), { type: "json" });
  if (!sess || sess.exp < Date.now()) return null;
  return { key: sess.m, tok };
}
function codeMail(code) {
  const html = `<div style="font:15px/1.55 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#141821;max-width:520px">
<p>Enter this code on ${SITE.name} to keep going:</p>
<p style="font-size:30px;font-weight:700;letter-spacing:6px;margin:16px 0">${code}</p>
<p style="color:#6b7385;font-size:13px">It works for 15 minutes. Entering it creates your free ${SITE.name} account if you don't have one yet. If you didn't ask for it, ignore this email and nothing more will be sent.</p>
<p style="color:#6b7385;font-size:13px">${SITE.name} · ${SITE.url}</p></div>`;
  const text = `Your ${SITE.name} verification code: ${code}\n\nIt works for 15 minutes. Entering it creates your free ${SITE.name} account if you don't have one yet. If you didn't ask for it, ignore this email.\n\n${SITE.url}`;
  return { subject: `Your ${SITE.name} code: ${code}`, html, text };
}
async function sendCode(email, code) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, status: 503 };
  const m = codeMail(code);
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: "Bearer " + key, "content-type": "application/json" },
    body: JSON.stringify({ from: process.env.GATE_FROM || SITE.from, to: [email], subject: m.subject, html: m.html, text: m.text }),
  });
  if (!r.ok) console.error("gate: Resend refused the code email", r.status, (await r.text()).slice(0, 200));
  return { ok: r.ok, status: r.status };
}
const ip = (req, context) => context?.ip || req.headers.get("x-nf-client-connection-ip") || "0";

export default async (req, context) => {
  const route = new URL(req.url).pathname.replace(/^\/api\/gate\/?/, "").replace(/\/$/, "");
  let s;
  try { s = store(); } catch { return json({ error: "Sign-in is unavailable right now." }, 503); }
  try {
    if (req.method === "GET" && (route === "me" || route === "check")) {
      const m = await member(req, s);
      if (route === "check") return new Response(null, { status: m ? 204 : 401, headers: { "cache-control": "private, no-store" } });
      return json({ member: !!m });
    }
    if (req.method !== "POST") return json({ error: "method" }, 405);
    if (!sameSite(req)) return json({ error: "Cross-site request refused." }, 403);
    const b = await body(req);
    if (route === "code") {
      const email = String(b.email || "").trim();
      if (!EMAIL.test(email) || email.length > 254) return json({ error: "That email address doesn't look right." }, 400);
      if (await limited(s, "ip:" + ip(req, context), 10, 3600)) return json({ error: "Too many codes from here. Try again in an hour." }, 429);
      if (await limited(s, "em:" + ekey(email), 4, 3600)) return json({ error: "We've sent a few codes already. Check your inbox and spam folder, or try again in an hour." }, 429);
      const code = String(randomInt(0, 1000000)).padStart(6, "0");
      await s.setJSON("c/" + ekey(email), { h: sha(ekey(email) + ":" + code), exp: Date.now() + CODE_TTL, tries: 0 });
      const sent = await sendCode(email, code);
      if (!sent.ok) return json({ error: "The code couldn't be sent. Try again in a minute." }, sent.status === 503 ? 503 : 502);
      return json({ ok: true });
    }
    if (route === "verify") {
      const email = String(b.email || "").trim();
      const code = String(b.code || "").replace(/\D/g, "");
      if (!EMAIL.test(email) || code.length !== 6) return json({ error: "Enter the 6-digit code from the email." }, 400);
      if (await limited(s, "vip:" + ip(req, context), 30, 3600)) return json({ error: "Too many tries from here. Try again in an hour." }, 429);
      const k = ekey(email);
      const rec = await s.get("c/" + k, { type: "json" });
      if (!rec || rec.exp < Date.now() || rec.tries >= TRIES) return json({ error: "That code has expired. Ask for a new one." }, 400);
      const want = Buffer.from(rec.h), got = Buffer.from(sha(k + ":" + code));
      if (want.length !== got.length || !timingSafeEqual(want, got)) {
        await s.setJSON("c/" + k, { ...rec, tries: (rec.tries || 0) + 1 });
        return json({ error: "That code isn't right. Check the email and try again." }, 400);
      }
      await s.delete("c/" + k);
      const now = new Date().toISOString();
      const old = await s.get("m/" + k, { type: "json" });
      await s.setJSON("m/" + k, old ? { ...old, last_in: now, sign_ins: (old.sign_ins || 1) + 1 }
        : { email, created: now, verified: now, last_in: now, sign_ins: 1, views: 0, pages: {}, marketing: false });
      const tok = randomBytes(32).toString("hex");
      await s.setJSON("s/" + sha(tok), { m: k, exp: Date.now() + SESSION_DAYS * 86400000 });
      return json({ ok: true, new: !old }, 200, `${COOKIE}=${tok}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}`);
    }
    if (route === "view") {
      const m = await member(req, s);
      if (!m) return json({ ok: false }, 401);
      const path = String(b.path || "").slice(0, 200).replace(/[?#].*$/, "");
      const rec = (await s.get("m/" + m.key, { type: "json" })) || {};
      const pages = rec.pages || {};
      if (path) pages[path] = (pages[path] || 0) + 1;
      const keys = Object.keys(pages);
      if (keys.length > 200) delete pages[keys[0]];
      await s.setJSON("m/" + m.key, { ...rec, views: (rec.views || 0) + 1, last_seen: new Date().toISOString(), pages });
      return json({ ok: true });
    }
    if (route === "logout") {
      const m = await member(req, s);
      if (m) await s.delete("s/" + sha(m.tok));
      return json({ ok: true }, 200, `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`);
    }
    return json({ error: "not found" }, 404);
  } catch (e) {
    console.error("gate", e);
    return json({ error: "Sign-in is unavailable right now." }, 503);
  }
};

export const config = { path: "/api/gate/*" };
