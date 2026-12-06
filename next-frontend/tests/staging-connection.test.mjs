// EDIT BY NADA: No listeners/sockets/Express are started. Only Next configuration and in-memory transport doubles are exercised.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequire } from "node:module";
import Module from "node:module";
import { readFileSync } from "node:fs";
import { EventEmitter } from "node:events";
import { parse } from "node:url";
import { stagingRewrites } from "../src/lib/staging-connection.mjs";
test("default configuration cannot contact Express",()=>assert.deepEqual(stagingRewrites({}),[]));
test("origin requires explicit prior isolation approval",()=>assert.throws(()=>stagingRewrites({OBSERVER_EXPRESS_ORIGIN:"http://127.0.0.1:3002"}),/isolation/));
for(const origin of ["https://production.invalid","http://10.0.0.2:3002","http://user:password@127.0.0.1:3002","http://127.0.0.1:3002/private","http://127.0.0.1:3002/?token=test","http://127.0.0.1:3000"]){
  test(`unsafe/self-loop target is rejected: ${origin.includes('@')?'credential-bearing origin':origin}`,()=>assert.throws(()=>stagingRewrites({OBSERVER_EXPRESS_ORIGIN:origin,OBSERVER_STAGING_ISOLATED:"true"})));
}
// EDIT BY NADA: Approved Dashboard, Maintenance and Installations routes are exposed only inside the explicit isolated-Staging allowlist.
test("allowlist retains exact approved workspace paths and excludes external operational integrations",()=>{
  const rules=stagingRewrites({OBSERVER_EXPRESS_ORIGIN:"http://127.0.0.1:3002",OBSERVER_STAGING_ISOLATED:"true"});
  assert.equal(rules.length,12);for(const rule of rules)assert.equal(rule.destination,"http://127.0.0.1:3002"+rule.source);
  assert.deepEqual(rules.map(rule=>rule.source).filter(source=>source.includes(":path*")),["/api/maintenance/:path*","/api/installations/:path*"]);
  assert.ok(!rules.some(rule=>/sms|whatsapp|wialon|send/.test(rule.source)));
});

// EDIT BY NADA: Exercise installed Next's proxy wrapper with its network transport replaced, not a second proxy implementation.
// EDIT BY NADA: Optional URL/target/body arguments exercise SMS through the same installed Next proxy, entirely in memory.
async function proxyDouble({method="GET",status=200,fail=false,url="/api/reports/view?filter=all&view=group",target="http://127.0.0.1:3002",payload="TEST ONLY request body"}={}) {
  const require=createRequire(import.meta.url);
  const filename=require.resolve("next/dist/server/lib/router-utils/proxy-request.js");
  const realRequire=createRequire(filename);
  let observed;
  class Transport extends EventEmitter {
    constructor(options){super();this.options=options;}
    async web(req,res,options){
      observed={request:req,options:this.options,body:options.buffer};
      if(fail){this.emit("error",new Error("TEST ONLY refused connection"));return;}
      const outgoing=new EventEmitter();outgoing.destroy=()=>{};
      this.emit("proxyReq",outgoing);
      res.statusCode=status;res.setHeader("set-cookie","fms2go.sid=TEST_ONLY; Path=/; HttpOnly; SameSite=Lax");
      res.end("TEST ONLY transport response");outgoing.emit("close");
    }
    close(){}
  }
  const instance=new Module(filename);instance.filename=filename;
  instance.require=name=>name==="next/dist/compiled/httpxy"?{ProxyServer:Transport}:realRequire(name);
  instance._compile(readFileSync(filename,"utf8"),filename);
  const req=new EventEmitter();req.method=method;req.url=url;req.headers={host:"next.test.invalid",cookie:"fms2go.sid=TEST_ONLY"};req.destroy=()=>{};
  const res=new EventEmitter();res.headers={};res.setHeader=(name,value)=>{res.headers[name]=value;};res.end=body=>{res.body=body;};
  const body=Buffer.from(payload);
  await instance.exports.proxyRequest(req,res,parse(target+req.url,true),undefined,body);
  return {req,res,body,observed};
}
test("Next wrapper passes the same request, method, session cookie and body to its transport",async()=>{
  const value=await proxyDouble({method:"POST"});
  assert.equal(value.observed.request,value.req);assert.equal(value.req.method,"POST");assert.equal(value.req.headers.cookie,"fms2go.sid=TEST_ONLY");assert.equal(value.observed.body,value.body);
  assert.equal(value.observed.options.target.pathname,"/api/reports/view");assert.equal(value.observed.options.target.search,"?filter=all&view=group");
  assert.equal(value.observed.options.headers["x-forwarded-host"],"next.test.invalid");
});
for(const status of [401,403])test(`Next wrapper does not replace transport ${status} or Set-Cookie`,async()=>{
  const value=await proxyDouble({status});assert.equal(value.res.statusCode,status);assert.equal(value.res.headers["set-cookie"],"fms2go.sid=TEST_ONLY; Path=/; HttpOnly; SameSite=Lax");
});
test("connection rejection cannot become a successful proxy result",async t=>{
  t.mock.method(console,"error",()=>{});await assert.rejects(proxyDouble({fail:true}),/refused connection/);
});

// EDIT BY NADA: No listening service, provider, database or real credentials are used by these proxy assertions.
test("SMS session and mutation methods reach only the selected Express transport with unchanged cookie and payload", async () => {
  const target="http://127.0.0.1:45555";
  const rules=stagingRewrites({OBSERVER_EXPRESS_ORIGIN:target,OBSERVER_STAGING_ISOLATED:"true",OBSERVER_STAGING_SMS_ENABLED:"true",PORT:"3001"});
  for (const [method,url,payload] of [
    ["GET","/api/me",""],
    ["POST","/api/sms/send",JSON.stringify({numbers:"TEST_ONLY",text:"Fixture, never delivered",unitId:"",unitName:"",channel:"whatsapp"})],
    ["POST","/api/contacts",JSON.stringify({name:"Fixture",phoneNumber:"TEST_ONLY",group:"General"})],
    ["PUT","/api/sms/quota-settings",JSON.stringify({totalContracted:"5000",renewalDay:"11"})],
    ["POST","/api/logout",""],
    ["GET","/api/sms/report/export?month=2026-11&format=xlsx&lang=en&download=1",""]
  ]) {
    const pathname=url.split("?")[0];
    assert.equal(rules.find(rule=>rule.source===pathname)?.destination,target+pathname);
    const value=await proxyDouble({method,url,target,payload});
    assert.equal(value.observed.options.target.origin,target);
    assert.equal(value.observed.options.target.pathname,pathname);
    assert.equal(value.observed.options.target.search,new URL(target+url).search);
    assert.equal(value.observed.request,value.req); assert.equal(value.req.method,method);
    assert.equal(value.req.headers.cookie,"fms2go.sid=TEST_ONLY");
    assert.equal(value.observed.body.toString(),payload);
  }
});

for (const status of [401,403]) test(`SMS proxy preserves transport ${status} and Set-Cookie without authentication fallback`,async()=>{
  const value=await proxyDouble({url:"/api/me",target:"http://127.0.0.1:45555",status,payload:""});
  assert.equal(value.res.statusCode,status);
  assert.equal(value.res.headers["set-cookie"],"fms2go.sid=TEST_ONLY; Path=/; HttpOnly; SameSite=Lax");
});
