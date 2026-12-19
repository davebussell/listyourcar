import test from "node:test";
import assert from "node:assert/strict";
import {handler, selectMatches} from "../netlify/functions/verified-matches.mjs";

const data = {built:"2026-12-15", brands:["Toyota","Honda"], positions:[["Ottawa","ON",45.42,-75.69],["Toronto","ON",43.65,-79.38]],
  dealers:[["Toyota dealer",0,"","","",0,["Toyota"],"",["W3"]],["Explicit independent",0,"","","",0,[],"",["W3"]],
    ["Out of range",1,"","","",0,["Toyota"],"",["W3"]],["Unproven independent",0,"","","",0,[],"",["W1"]],
    ["Other category",0,"","","",0,["Toyota"],"other",["W3"]],["Other make",0,"","","",0,["Honda"],"",["W3"]],
    ["Lost site",0,"","","",0,["Toyota"],"",["W3","z"]]]};
const origin="https://pilot.example.test";
const fixture = (opts={}) => {
  const storage=new Map();
  let captured;
  const requested=[];
  const fetcher = async (url,params) => {
    url=String(url); requested.push(url);
    if (url.endsWith("/data/dealers.json")) return Response.json(data);
    if (url.endsWith("/ca/K1A")) return Response.json({places:[{latitude:"45.42",longitude:"-75.69"}]});
    if (url.endsWith("/emails")) { captured=JSON.parse(params.body); return Response.json({id:"simulated"}); }
    return new Response(null,{status:404});
  };
  const redisOverride = async (op,...args) => {
    if (op==="GET") return storage.get(args[0]);
    if (op==="SET") { storage.set(args[0],args[1]); return "OK"; }
    if (op==="DEL") return storage.delete(args[0]);
    if (op==="EVAL" && args[1]===1) { const n=(storage.get(args[2])||0)+1; storage.set(args[2],n); return n; }
    if (op==="EVAL" && args[1]===2) {
      const [,,key,attempts,hash]=args;
      const item = JSON.parse(storage.get(key)||"null");
      if (!item) return false;
      storage.set(attempts,(storage.get(attempts)||0)+1);
      if (storage.get(attempts)>5) {storage.delete(key);return false;}
      if (item.hash!==hash) return false;
      storage.delete(key);return item.email;
    }
    throw new Error("Unexpected command");
  };
  const env=opts.disabled?{}:{LYC_MATCH_REDIS_URL:"https://redis.example.test",LYC_MATCH_REDIS_TOKEN:"fixture",LYC_MATCH_HASH_KEY:"a".repeat(32),RESEND_API_KEY:"fixture"};
  const bridge=handler({env,fetcher,redisOverride});
  const call=(p,extra={})=>bridge(new Request(origin+"/.netlify/functions/verified-matches",{method:"POST",
    headers:{"content-type":"application/json",origin,...extra}, body:JSON.stringify(p)}),{ip:"192.0.2.3"});
  return {call,storage,requested,email:()=>captured};
};
const params={area:"K1A",make:"Toyota"};
const send={action:"send",email:"owner@example.test"};
test("real rows only: distance, make or evidenced purchase, and exclusions",()=>{
  assert.deepEqual(selectMatches(data,[45.42,-75.69],"Toyota").map(r=>r.name),["Explicit independent","Toyota dealer"]);
  assert.equal(selectMatches(data,[49.8,-97.2],"Honda").length,0);
});
test("anonymous count discloses no names; auth required for details",async()=>{
  const f=fixture();
  const preview=await f.call({action:"preview",...params});
  assert.equal(preview.headers.get("cache-control"),"private, no-store");
  assert.deepEqual(await preview.json(),{count:2,radius:150,district:"K1A"});
  assert.equal((await f.call({action:"details",...params})).status,401);
  assert.equal((await f.call({action:"details",...params},{cookie:"__Host-lyc-match="+"9".repeat(64)})).status,401);
  assert.equal(f.requested.some(u=>u.endsWith("/emails")),false);
});
test("code unlocks matches, is used once, and never emails a dealer",async()=>{
  const f=fixture();
  const {challenge}=await (await f.call(send)).json();
  const actual=f.email();
  assert.deepEqual(actual.to,["owner@example.test"]);
  assert.equal(actual.cc,undefined);
  const code=actual.text.match(/\b\d{6}\b/)[0];
  const wrong=code==="123456"?"234567":"123456";
  assert.equal((await f.call({action:"verify",challenge,code:wrong})).status,401);
  const ok=await f.call({action:"verify",challenge,code});
  assert.equal(ok.status,200);
  const cookie=ok.headers.get("set-cookie");
  assert.match(cookie,/Secure; HttpOnly; SameSite=Strict/);
  assert.equal((await f.call({action:"verify",challenge,code})).status,401);
  const auth={cookie:cookie.split(";")[0]};
  const detail=await f.call({action:"details",...params},auth);
  const rows=(await detail.json()).matches;
  assert.equal(rows.length,2); assert.equal(rows[0].name,"Explicit independent"); assert.equal(rows[0].phone,undefined);
  assert.equal(f.requested.filter(u=>u.endsWith("/emails")).length,1);
  await f.call({action:"logout"},auth);
  assert.equal((await f.call({action:"details",...params},auth)).status,401);
});
test("same-origin, inactive verification and invalid postal fail closed",async()=>{
  const f=fixture({disabled:true});
  assert.equal((await f.call(send)).status,503);
  assert.equal((await f.call(send,{origin:"https://example.test"})).status,403);
  assert.equal((await f.call({action:"preview",make:"Toyota",area:"K1A0B1"})).status,400);
  assert.equal((await f.call({action:"preview",make:"Toyota",area:"X1A"})).status,422);
  assert.equal((await f.call({action:"preview",...params})).status,200);
});
