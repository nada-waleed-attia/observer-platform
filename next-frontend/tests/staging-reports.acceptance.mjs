// EDIT BY NADA: MANUAL acceptance only. Disabled until isolated Staging and synthetic test accounts are explicitly approved.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { stagingRewrites } from "../src/lib/staging-connection.mjs";
async function run() {
  assert.equal(process.env.OBSERVER_STAGING_ISOLATED,"true","Isolation approval is required.");
  assert.ok(stagingRewrites().length,"Configure the approved loopback Express origin first.");
  const base=new URL(process.env.OBSERVER_ACCEPTANCE_BASE_URL || "");
  assert.ok(["http:","https:"].includes(base.protocol)&&["127.0.0.1","[::1]"].includes(base.hostname)&&base.pathname==="/"&&!base.username&&!base.password&&!base.search&&!base.hash,"Acceptance must use the isolated local Next origin.");
  const cookie=process.env.OBSERVER_STAGING_SESSION_COOKIE || "";
  const deniedCookie=process.env.OBSERVER_STAGING_NO_UNITS_COOKIE || "";
  for(const value of [cookie,deniedCookie])assert.match(value,/^fms2go\.sid=[^;\r\n]+$/,"Provide synthetic Staging cookies in this process only; never production sessions.");
  const nativeFetch=globalThis.fetch;
  const request=(path,session)=>nativeFetch(new URL(path,base),{headers:session?{Cookie:session}:{},redirect:"manual"});
  const me=await request("/api/me",cookie);assert.equal(me.status,200);const session=await me.json();assert.ok(session.user?.role==="admin"||session.user?.permissions?.units);
  const denied=await request("/api/me",deniedCookie);assert.equal(denied.status,200);const deniedSession=await denied.json();assert.notEqual(deniedSession.user?.role,"admin");assert.ok(!deniedSession.user?.permissions?.units);
  for(const [value,expected]of [[undefined,401],[deniedCookie,403]]){const response=await request("/api/reports/view?filter=all&view=unit",value);assert.equal(response.status,expected);await response.body?.cancel();}
  // EDIT BY NADA: Use the actual client download validator; only resolve its existing relative URLs against approved Staging.
  const source=readFileSync(new URL("../src/features/observer-reports/report-api.ts",import.meta.url),"utf8");
  const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
  const api=await import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);
  globalThis.fetch=(path,options)=>nativeFetch(new URL(path,base),{...options,headers:{Cookie:cookie}});
  try {
    for(const format of ["pdf","xlsx"])for(const endpoint of [`/api/reports/export?filter=all&view=unit&format=${format}`,`/api/reports/export-sensors?format=${format}`]){
      const file=await api.fetchReportFile(endpoint,format);const bytes=Buffer.from(await file.blob.arrayBuffer());assert.ok(bytes.length>16);
      if(format==="pdf")assert.ok(bytes.subarray(-1024).includes(Buffer.from("%%EOF")),"PDF must be complete, not a partial stream.");
      else {assert.ok(bytes.subarray(-65557).includes(Buffer.from([80,75,5,6])),"XLSX ZIP directory is incomplete.");assert.ok(bytes.includes(Buffer.from("[Content_Types].xml")));assert.ok(bytes.includes(Buffer.from("xl/workbook.xml")));}
      console.log(JSON.stringify({endpoint,format,bytes:bytes.length,filename:file.filename,passed:true}));
    }
  } finally { globalThis.fetch=nativeFetch; }
}
if(process.env.OBSERVER_RUN_STAGING_ACCEPTANCE!=="1") console.log("SKIPPED: real Staging acceptance is not enabled.");
else await run().catch(()=>{console.error("Staging acceptance failed. No cookies or response bodies were logged.");process.exitCode=1;});
