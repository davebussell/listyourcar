/* Shared by sign.mjs and sign-daily.mjs. Storage is the Netlify Blobs store "agreements":
 *   a/<id> the agreement (fixed once made) · s/<id>/<n> a signature or a no · v/<id>/<n> first opened
 *   f/<id> the attached PDF · i/<id> invitations sent · x/<id> cancelled · c/<id> finished mail sent
 *   n/<id> automatic reminder sent · r/<hash> rate limits */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { getStore } from "./blobs.mjs";
import { SITE } from "./sign-site.mjs";

export const MAX_BODY = 5_700_000;
const MAX_PDF = 4 * 1024 * 1024, MAX_PEOPLE = 8, MAX_TEXT = 40000, KEEP_DAYS = 365;
const EMAIL = /^[^\s@<>"',;]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}$/;
// Names never go into an email we send (only onto the agreement page, as plain text), so companies and initials are fine; links are not.
const NAME = /^[\p{L}\p{M}\d][\p{L}\p{M}\d'\u2019.,&\- ]*$/u;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const sha = (x) => createHash("sha256").update(x).digest("hex");

export const store = () => getStore({ name: "agreements", consistency: "strong" });
export const mailOn = () => !!(SITE.mail && process.env.RESEND_API_KEY);
export const clean = (x, max) => String(x == null ? "" : x).replace(/\r/g, "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u202a-\u202e\u2066-\u2069]/g, "").trim().slice(0, max);
export const line = (x, max) => clean(x, max).replace(/\s+/g, " ");
export const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
export const addDays = (d, n) => new Date(Date.parse(d + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const longDay = (d) => new Date(d + "T12:00:00Z").toLocaleDateString("en-CA", { timeZone: "UTC", year: "numeric", month: "long", day: "numeric" });
const realDay = (d) => DAY.test(d) && !isNaN(Date.parse(d + "T12:00:00Z")) && addDays(d, 0) === d;

export async function limited(s, key, max, windowSec) {
  const k = "r/" + sha(key + ":" + Math.floor(Date.now() / 1000 / windowSec));
  const n = ((await s.get(k, { type: "json" })) || 0) + 1;
  await s.setJSON(k, n);
  return n > max;
}

/* The signed-in member of the site's free account (gate.mjs), if there is one. */
export async function member(req) {
  const m = /(?:^|;\s*)__Host-gk=([a-f0-9]{64})(?:;|$)/.exec(req.headers.get("cookie") || "");
  if (!m) return null;
  const g = getStore({ name: "gate", consistency: "strong" });
  const sess = await g.get("s/" + sha(m[1]), { type: "json" });
  if (!sess || sess.exp < Date.now()) return null;
  const rec = await g.get("m/" + sess.m, { type: "json" });
  return rec && rec.email ? { email: rec.email } : null;
}

/* Turns what the browser sent into an agreement record, or says what is wrong with it. */
export function make(b, sender) {
  const title = typeof b.kind === "string" && Object.hasOwn(SITE.kinds, b.kind) ? SITE.kinds[b.kind] : null;
  if (!title) return { error: "Pick what kind of agreement this is." };
  const list = Array.isArray(b.people) ? b.people : [];
  if (list.length < 2) return { error: "An agreement needs at least two people to sign it." };
  if (list.length > MAX_PEOPLE) return { error: `Up to ${MAX_PEOPLE} people can sign one agreement.` };
  const people = [], mail = !!sender;
  for (const p of list) {
    const name = line(p && p.name, 60), role = line(p && p.role, 40), email = line(p && p.email, 254);
    if (name.length < 2) return { error: "Everyone who signs needs a name." };
    if (!NAME.test(name) || /www\.|https?/i.test(name)) return { error: `Check the name ${JSON.stringify(name)}. Use the name as it appears on their ID, without links or symbols.` };
    if (!SITE.roles[b.kind].includes(role)) return { error: `Say what ${name} is signing as.` };
    if (mail && !EMAIL.test(email)) return { error: `Check the email address for ${name}.` };
    people.push({ name, role, email: mail ? email : "", token: randomBytes(20).toString("hex") });
  }
  const missing = SITE.need[b.kind].find((r) => !people.some((p) => p.role === r));
  if (missing) return { error: `The ${missing.toLowerCase()} has to sign too.` };
  if (mail && new Set(people.map((p) => p.email.toLowerCase())).size !== people.length) return { error: "Each person needs their own email address, so each signature is their own." };
  const t = today(), signBy = String(b.signBy || ""), sendOn = mail ? String(b.sendOn || "") : "";
  for (const [d, label] of [[signBy, "sign by"], [sendOn, "send on"]]) {
    if (d && (!realDay(d) || d < t || d > addDays(t, 180))) return { error: `The date to ${label} has to be between today and six months from now.` };
  }
  if (signBy && sendOn && signBy < sendOn) return { error: "The date to sign by comes before the date it's sent." };
  const text = clean(b.text, MAX_TEXT + 1);
  if (text.length > MAX_TEXT) return { error: "That agreement is too long to store here." };
  let pdf = null, file = null;
  if (b.file) {
    const b64 = String(b.file.b64 || "");
    if (!/^[A-Za-z0-9+/]+=*$/.test(b64)) return { error: "That file couldn't be read." };
    const buf = Buffer.from(b64, "base64");
    if (buf.length > MAX_PDF) return { error: "That file is too big. The limit is 4 MB." };
    if (buf.subarray(0, 5).toString("latin1") !== "%PDF-") return { error: "That file isn't a PDF. Save the form as a PDF first." };
    pdf = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length);
    file = { name: line(b.file.name, 120).replace(/[\/\\<>"]/g, "") || "document.pdf", size: buf.length, sha: sha(buf) };
  }
  if (!file && text.length < 200) return { error: "The agreement is empty. Make it first." };
  // The people who sign are the people the agreement names.
  const unnamed = file ? null : people.find((p) => !text.includes(p.name));
  if (unnamed) return { error: `${unnamed.name} isn't named in the agreement. Make the agreement again, then send it.` };
  const dates = (Array.isArray(b.dates) ? b.dates : []).slice(0, 12)
    .map((d) => ({ label: line(d && d.label, 80), date: String((d && d.date) || ""), time: /^\d{2}:\d{2}$/.test((d && d.time) || "") ? d.time : "" }))
    .filter((d) => d.label && realDay(d.date));
  return { pdf, rec: {
    id: randomBytes(10).toString("hex"), token: randomBytes(20).toString("hex"), kind: b.kind, title, text, file,
    hash: sha(text + "\n" + (file ? file.sha : "") + "\n" + people.map((p) => p.name + "|" + p.role).join("\n")), people, dates, signBy, sendOn: sendOn > t ? sendOn : "",
    delivery: mail ? "email" : "links", from: mail ? sender.email : "", created: new Date().toISOString(), keepUntil: addDays(t, KEEP_DAYS),
  } };
}

export function allowed(rec, who, token) {
  const want = who === "m" ? rec.token : Number.isInteger(who) && rec.people[who] ? rec.people[who].token : null;
  return !!want && want.length === token.length && timingSafeEqual(Buffer.from(want), Buffer.from(token));
}
export const link = (rec, who) => `${SITE.url}/sign/#${rec.id}.${who}.${who === "m" ? rec.token : rec.people[who].token}`;
/* When we email the links, nobody but the person it belongs to sees one: not even the person who made it. */
export const mayShowLink = (rec, i) => rec.delivery === "links" || rec.people[i].email.toLowerCase() === rec.from.toLowerCase();

export async function view(s, rec, who) {
  const [sigs, seen, cancelled, sent] = await Promise.all([
    Promise.all(rec.people.map((_, i) => s.get(`s/${rec.id}/${i}`, { type: "json" }))),
    Promise.all(rec.people.map((_, i) => s.get(`v/${rec.id}/${i}`, { type: "json" }))),
    s.get("x/" + rec.id, { type: "json" }), s.get("i/" + rec.id, { type: "json" }),
  ]);
  const manager = who === "m";
  const people = rec.people.map((p, i) => {
    const g = sigs[i] || {};
    return { name: p.name, role: p.role, signedAt: g.at || "", signedAs: g.name || "", img: g.img || "", declinedAt: g.declined || "", note: g.note || "",
      ...(manager ? { openedAt: (seen[i] || {}).at || "", email: p.email, ...(mayShowLink(rec, i) ? { link: link(rec, i) } : {}) } : {}) };
  });
  const status = people.every((p) => p.signedAt) ? "signed" : cancelled ? "cancelled" : people.some((p) => p.declinedAt) ? "declined"
    : rec.delivery === "email" && rec.sendOn && !sent ? "scheduled"
    // One day of grace, so "sign by" lasts to the end of that day in every Canadian time zone.
    : rec.signBy && addDays(rec.signBy, 1) < today() ? "expired" : "waiting";
  return { id: rec.id, kind: rec.kind, title: rec.title, text: rec.text, file: rec.file, hash: rec.hash, dates: rec.dates, signBy: rec.signBy, sendOn: rec.sendOn,
    created: rec.created, keepUntil: rec.keepUntil, delivery: rec.delivery, madeBy: rec.from, status, you: who, people };
}

export async function remove(s, id) {
  const { blobs } = await s.list({ prefix: `s/${id}/` });
  const seen = await s.list({ prefix: `v/${id}/` });
  for (const { key } of [...blobs, ...seen.blobs]) await s.delete(key);
  for (const k of ["f/", "i/", "x/", "c/", "n/", "a/"]) await s.delete(k + id);
}

/* ---------- mail ---------- */
/* Never throws: a failed email must not look like a failed signature. One address gets at most 6 a day from this tool
   (the maker's own confirmed address is not counted). */
async function mail(rec, to, subject, text) {
  try {
  if (to.toLowerCase() !== rec.from.toLowerCase() && await limited(store(), "to:" + to.toLowerCase(), 6, 86400)) { console.error("sign: daily limit for one address reached"); return false; }
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: "Bearer " + process.env.RESEND_API_KEY, "content-type": "application/json" },
    body: JSON.stringify({ from: SITE.from, to: [to], reply_to: rec.from, subject, text, tags: [{ name: "kind", value: "agreement" }] }),
  });
  if (!r.ok) console.error("sign: Resend refused a message", r.status);
  return r.ok;
  } catch (e) { console.error("sign: a message could not be sent", e && e.message); return false; }
}
const foot = (rec) => `\n\nOnly open this link if you were expecting it. If you don't know ${rec.from}, ignore this email. The link is yours alone, so don't forward it.\n\n${SITE.name} · ${SITE.url}\nWe store the agreement and pass it between you. We aren't a party to it, and this isn't legal advice.`;

export async function invite(s, rec) {
  await s.setJSON("i/" + rec.id, { at: new Date().toISOString() });
  const failed = [];
  for (let i = 0; i < rec.people.length; i++) {
    const p = rec.people[i];
    const ok = await mail(rec, p.email, `${rec.title} for you to read and sign`,
      `Hello,\n\n${rec.from} made this on ${SITE.name} and asked you to read it and sign it: ${rec.title}. ${rec.people.length - 1 === 1 ? "One other person signs" : rec.people.length - 1 + " other people sign"} it too.\n\nRead it here, and sign only if you agree:\n${link(rec, i)}\n${rec.signBy ? `\nPlease sign by ${longDay(rec.signBy)}.` : ""}\nReply to this email to reach ${rec.from}.` + foot(rec));
    if (!ok) failed.push(p.name);
  }
  return failed;
}
export async function remind(rec, st) {
  const failed = [];
  for (let i = 0; i < rec.people.length; i++) {
    if (st.people[i].signedAt) continue;
    const ok = await mail(rec, rec.people[i].email, `Reminder: ${rec.title} is waiting for you`,
      `Hello,\n\nThe agreement ${rec.from} asked you to sign is still waiting for you: ${rec.title}.\n\n${link(rec, i)}\n${rec.signBy ? `\nPlease sign by ${longDay(rec.signBy)}.` : ""}\nIf you don't want to sign, open the link and choose "I don't agree", so nobody is left waiting.` + foot(rec));
    if (!ok) failed.push(rec.people[i].name);
  }
  return failed;
}
/* Tells everyone it is fully signed. Keeps track of who has been told in c/<id>, so a failed send is tried again
   (now, and by the daily job for a few days) without anyone being told twice. */
export async function finished(s, rec) {
  const old = await s.get("c/" + rec.id, { type: "json" });
  if (old && !old.told) return true;   // told before 2026-12-22, when this record was only a date
  const c = old || { told: [], tries: 0 };
  if (c.told.length >= rec.people.length || c.tries >= 5) return true;
  c.tries++;
  for (let i = 0; i < rec.people.length; i++) {
    if (c.told.includes(i)) continue;
    if (await mail(rec, rec.people[i].email, `Signed by everyone: ${rec.title}`,
      `Hello,\n\nEveryone has signed: ${rec.title}.\n\nOpen the signed copy, then print it or save it as a PDF for your records:\n${link(rec, i)}\n\nWe keep it until ${longDay(rec.keepUntil)}, and the person who made it can delete it sooner. Save your own copy today.` + foot(rec))) c.told.push(i);
  }
  await s.setJSON("c/" + rec.id, c).catch(() => {});
  return c.told.length >= rec.people.length;
}
