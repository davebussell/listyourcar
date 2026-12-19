import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

const PREFIX = "lyc-match-v1:";
const TTL = 600;
const SESSION = 1800;
const CODE = /^\d{6}$/;
const ID = /^[a-f0-9]{32,64}$/;
const EMAIL = /^[^\s@<>,]+@[^\s@<>,]+\.[^\s@<>,]+$/;
const FSA = /^[ABCEGHJKLMNPRSTVXY]\d[ABCEGHJKLMNPRSTVWXYZ]$/;
const COOKIE = "__Host-lyc-match";
const RADIUS = 150;
const MAX_ROWS = 30;
const EVENTS = new Set(["dealer_detail","website_click","contact_reported"]);
const SPECIALTIES = { classic: "Classic cars", truck: "Trucks and commercial vehicles", import: "Import vehicles", performance: "Performance vehicles" };
const digest = s => createHash("sha256").update(s).digest("hex");
const keyed = (secret, s) => createHmac("sha256", secret).update(s).digest("hex");
const json = (status, body, headers = {}) => new Response(JSON.stringify(body), {
  status, headers: { "Content-Type": "application/json", "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex", ...headers },
});
function km(a, b) {
  const rad = Math.PI / 180;
  const h = Math.sin((a[0] - b[0]) * rad / 2) ** 2 +
    Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin((a[1] - b[1]) * rad / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, h)));
}

export function selectMatches(data, origin, make) {
  const key = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");
  return data.dealers.flatMap(row => {
    const [name, pos, , , domain, , brands, spec, tags = []] = row;
    const location = data.positions[pos];
    if (!location || !name || spec === "other" || tags.includes("z") ||
        tags.some(t=>t.startsWith("r:") && t!=="r:dealer") || !location.slice(2, 4).every(Number.isFinite)) return [];
    const distance = km(origin, location.slice(2, 4));
    if (distance > RADIUS) return [];
    const sameMake = brands.some(b => key(b) === key(make));
    const evidence = +(tags.find(t => /^W\d+$/.test(t)) || "W0").slice(1);
    const explicit = !!(evidence & 1) && !!(evidence & 2);
    // Conservatively match a franchise listing the owner's make, or an independent that
    // publicly advertised vehicle purchases. These are fit signals, not current offers.
    if (!sameMake && (brands.length || !explicit || (spec && spec !== "import"))) return [];
    const criteria = [];
    if (sameMake) criteria.push("Carries " + brands.find(b => key(b) === key(make)) + " as a franchise");
    if (explicit) criteria.push("Website advertised vehicle purchases");
    if (SPEC_VALID(spec)) criteria.push("Listed focus: " + SPECIALTIES[spec]);
    // Only links to bare dealer domains. Never attach a seller, search or tracking parameter.
    const website = typeof domain === "string" && /^(?:[a-z0-9-]+\.)+[a-z]{2,}$/i.test(domain)
      ? "https://" + domain + "/" : null;
    return [{ name, city: location[0], province: location[1], distance, criteria, website }];
  }).sort((a, b) => a.distance - b.distance || a.name.localeCompare(b.name));
}

function SPEC_VALID(spec) { return Object.hasOwn(SPECIALTIES, spec); }

// Only the metrics hash survives beyond the pilot's seven-day verification record.
// One search per session and filter, one detail/click/report per session and dealer.
// No dealer, vehicle, district, person or session identifiers in the daily totals.
const tally = `
local day, event = ARGV[1], ARGV[2]
if KEYS[2] and not redis.call('SET',KEYS[2],1,'NX','EX',1800) then return 0 end
if KEYS[3] then
  local previous = redis.call('GET',KEYS[3])
  redis.call('SET',KEYS[3],ARGV[3],'EX',604800)
  if not previous or string.sub(cjson.decode(previous).viewedAt,1,10) ~= day then
    redis.call('HINCRBY',KEYS[1],'verified_user',1)
    if previous then redis.call('HINCRBY',KEYS[1],'returning_user',1) end
  end
end
redis.call('HINCRBY',KEYS[1],event,1)
redis.call('EXPIRE',KEYS[1],2592000)
return 1`;

async function measure(storage, event, marker, viewer) {
  const now = new Date().toISOString();
  const day = now.slice(0,10);
  const keys = [PREFIX+"metrics:"+day];
  if (marker) keys.push(PREFIX+"seen:"+event+":"+marker);
  if (viewer) keys.push(PREFIX+"v:"+viewer.id);
  try {
    await storage()("EVAL",tally,keys.length,...keys,day,event,
      viewer ? JSON.stringify({email:viewer.email,viewedAt:now}) : "");
    return true;
  } catch {
    // Don't block a result on a metric. Never log the data or the failed request.
    console.warn("Dealer pilot measurement unavailable");
    return false;
  }
}

function signRow(secret, token, row) {
  return keyed(secret, "row:"+token+":"+row);
}

const quota = "local n=redis.call('INCR',KEYS[1]);if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end;return n";
const redeem = "local v=redis.call('GET',KEYS[1]);if not v then return false end;local n=redis.call('INCR',KEYS[2]);if n==1 then redis.call('EXPIRE',KEYS[2],ARGV[2]) end;if n>5 then redis.call('DEL',KEYS[1]);return false end;local item=cjson.decode(v);if item.hash~=ARGV[1] then return false end;redis.call('DEL',KEYS[1]);return item.email";
function sessionCookie(value, age) { return COOKIE + "=" + value + "; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=" + age; }

function cookie(req) {
  const prefix = COOKIE + "=";
  return (req.headers.get("cookie") || "").split(/;\s*/).find(s => s.startsWith(prefix))?.slice(prefix.length) || "";
}

function makeRedis(fetcher, env) {
  const url = new URL(env.LYC_MATCH_REDIS_URL);
  if (url.protocol !== "https:") throw Error("Expected HTTPS");
  return async (...args) => {
    const r = await fetcher(url, { method:"POST", headers:{ Authorization:"Bearer " + env.LYC_MATCH_REDIS_TOKEN, "Content-Type":"application/json" }, body: JSON.stringify(args), signal: AbortSignal.timeout(4000) });
    if (!r.ok) throw Error("Storage unavailable");
    const o = await r.json();
    if (o.error) throw Error("Storage error");
    return o.result;
  };
}

export function handler({env = process.env, fetcher = fetch, redisOverride} = {}) {
  let dataset;
  return async (req, context = {}) => {
    if (req.method !== "POST") return json(405, { error: "POST only." }, { Allow: "POST" });
    const site = new URL(req.url).origin;
    if (req.headers.get("origin") !== site) return json(403, { error: "Open the matcher on List Your Car." });
    if (!/^application\/json(?:;|$)/i.test(req.headers.get("content-type") || "")) return json(415, { error: "Send JSON." });
    if (+(req.headers.get("content-length") || 0) > 2048) return json(413, {error:"Request too large."});
    let p;
    try { const raw = await req.text(); if (raw.length > 2048) return json(413, {error:"Request too large."}); p = JSON.parse(raw); } catch { return json(400, { error: "Invalid request." }); }
    if (!p || typeof p !== "object" || Array.isArray(p)) return json(400,{error:"Invalid request."});
    const ready = !!(env.LYC_MATCH_REDIS_URL && env.LYC_MATCH_REDIS_TOKEN && env.LYC_MATCH_HASH_KEY?.length >= 32 && env.RESEND_API_KEY);
    const pause = () => json(503, {error: "Email verification is unavailable. Please try again later."});
    const storage = () => redisOverride || makeRedis(fetcher, env);
    let verifiedEmail = null;
    try {
      const token = cookie(req);
      const secret = env.LYC_MATCH_HASH_KEY;
      if (["status","details","logout","event"].includes(p.action)) {
        if (p.action === "logout") {
          if (ready && ID.test(token)) await storage()("DEL", PREFIX + "s:" + digest(token));
          return json(200,{verified:false},{"Set-Cookie":sessionCookie("",0)});
        }
        if (ready && ID.test(token)) verifiedEmail = await storage()("GET", PREFIX + "s:" + digest(token));
        if (p.action === "status") return json(200,{verified: !!verifiedEmail, enabled:ready});
        if (!verifiedEmail) return json(401,{error:"Verify your email to see dealer details."});
      }
      if (p.action === "event") {
        const [row, signature] = typeof p.row === "string" ? p.row.split(".") : [];
        if (!EVENTS.has(p.event) || typeof p.row !== "string" || !/^[a-f0-9]{64}\.[a-f0-9]{64}$/.test(p.row) ||
            !timingSafeEqual(Buffer.from(signature), Buffer.from(signRow(secret,token,row)))) {
          return json(400,{error:"Invalid dealer event."});
        }
        if (!await measure(storage,p.event,row)) return json(503,{error:"Couldn’t record this action."});
        return json(200,{ok:true});
      }
      if (p.action === "preview" || p.action === "details") {
        const area = typeof p.area === "string" ? p.area.trim().toUpperCase() : "";
        const make = typeof p.make === "string" ? p.make.trim() : "";
        if (!FSA.test(area) || !/^[a-z0-9][a-z0-9 .-]{0,48}$/i.test(make)) return json(400,{error:"Enter the first three characters of your Canadian postal code and a car make."});
        const dataResponse = dataset || await fetcher(new URL("/data/dealers.json",site),{signal:AbortSignal.timeout(4500)});
        if (!dataset && !dataResponse.ok) throw Error("Directory unavailable");
        const data = dataset || (dataset = await dataResponse.json());
        if (!data.brands.some(b => b.toLowerCase().replace(/[^a-z0-9]/g,"") === make.toLowerCase().replace(/[^a-z0-9]/g,""))) return json(422,{error:"Use the full make, such as Toyota or Volkswagen."});
        const lookup = await fetcher("https://api.zippopotam.us/ca/" + area,{signal:AbortSignal.timeout(4500)});
        if (lookup.status === 404) return json(422,{error:"Couldn’t find that postal district. Check the first three characters."});
        if (!lookup.ok) throw Error("Postal lookup unavailable");
        const near = (await lookup.json()).places?.[0];
        const origin = [Number(near?.latitude),Number(near?.longitude)];
        if (!(origin[0] >= 41 && origin[0] <= 84 && origin[1] >= -142 && origin[1] <= -52)) return json(422,{error:"Couldn’t locate that postal district."});
        const matches = selectMatches(data, origin, make);
        if (p.action === "preview") {
          if (ready) await measure(storage,"preview");
          return json(200,{count:matches.length,radius:RADIUS,district:area});
        }
        const search = keyed(secret,JSON.stringify([token,area,make.toLowerCase().replace(/[^a-z0-9]/g,"")]));
        await measure(storage,"verified_search",search,{id:keyed(secret,verifiedEmail),email:verifiedEmail});
        return json(200,{count:matches.length,radius:RADIUS,district:area,sourceSnapshot:data.researched || data.built || null,
          matches:matches.slice(0,MAX_ROWS).map(({distance,...m})=>{
            const row=keyed(secret,JSON.stringify([token,m.name,m.city,m.province,m.website]));
            return {...m,km:Math.round(distance),row:row+"."+signRow(secret,token,row)};
          })});
      }
      if (p.action === "send") {
        if (!ready) return pause();
        const email = typeof p.email === "string" ? p.email.trim().toLowerCase() : "";
        if (!EMAIL.test(email) || email.length > 254) return json(400,{error:"Enter a valid email address."});
        if (!context.ip) return pause();
        const r = storage();
        const perIp = await r("EVAL",quota,1,PREFIX+"ip:"+keyed(secret,context.ip),3600);
        if (perIp > 10) return json(429,{error:"Too many requests. Please try again later."});
        const perInbox = await r("EVAL",quota,1,PREFIX+"email:"+keyed(secret,email),3600);
        if (perInbox > 3) return json(429,{error:"Too many requests. Please try again later."});
        // Hourly site-wide cap limits email blasts even from distributed IPs.
        const total = await r("EVAL",quota,1,PREFIX+"total",3600);
        if (total > 120) return json(429,{error:"Too many requests. Please try again later."});
        const challenge = randomBytes(16).toString("hex");
        const code = String(randomInt(1_000_000)).padStart(6,"0");
        const challengeKey = PREFIX+"c:"+challenge;
        await r("SET",challengeKey,JSON.stringify({email,hash:keyed(secret,challenge+":"+code)}),"EX",TTL);
        const result = await fetcher("https://api.resend.com/emails",{
          method:"POST", headers:{Authorization:"Bearer "+env.RESEND_API_KEY,"Content-Type":"application/json"},
          body:JSON.stringify({from:"List Your Car <contact@listyourcar.ca>",to:[email],subject:"Your List Your Car verification code",
            text:"Your List Your Car code is "+code+". It expires in 10 minutes. If you didn’t request it, you can ignore this email."}),
          signal:AbortSignal.timeout(7000)
        }).catch(()=>null);
        if (!result?.ok) { await r("DEL",challengeKey); return pause(); }
        return json(200,{challenge});
      }
      if (p.action === "verify") {
        if (!ready) return pause();
        if (typeof p.challenge !== "string" || p.challenge.length !== 32 || !ID.test(p.challenge) || typeof p.code !== "string" || !CODE.test(p.code)) return json(400,{error:"Enter the six-digit code."});
        const r = storage();
        const email = await r("EVAL",redeem,2,PREFIX+"c:"+p.challenge,PREFIX+"a:"+p.challenge,keyed(env.LYC_MATCH_HASH_KEY,p.challenge+":"+p.code),TTL);
        if (!email) return json(401,{error:"That code was incorrect or expired. Request a new one if needed."});
        const token = randomBytes(32).toString("hex");
        await r("SET",PREFIX+"s:"+digest(token),email,"EX",SESSION);
        await measure(storage,"sign_in");
        return json(200,{verified:true},{"Set-Cookie":sessionCookie(token,SESSION)});
      }
      return json(400,{error:"Unknown request."});
    } catch {
      return json(503,{error:"The matcher is unavailable right now. Please try again later."});
    }
  };
}

export default handler();
