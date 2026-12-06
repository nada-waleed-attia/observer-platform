// EDIT BY NADA: Local contract/error/download tests use explicitly synthetic responses only; no services or network.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import ts from "typescript";
let revision=0;
async function load(name) {
  const source=readFileSync(new URL(`../src/features/observer-reports/${name}.ts`,import.meta.url),"utf8");
  const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
  return import(`data:text/javascript;base64,${Buffer.from(code+`\n// EDIT BY NADA: Isolated test module ${revision++}`).toString("base64")}`);
}
function json(value,status=200){return new Response(JSON.stringify(value),{status,headers:{"content-type":"application/json"}});}
// EDIT BY NADA: Verify the newly separated offline viewer policy without rerunning unrelated report tests.
for(const [name,user,loading,expected]of [
  ["offline",null,false,{openViewer:true,readData:false}],
  ["checking",null,true,{openViewer:true,readData:false}],
  ["denied",{role:"customer",permissions:{units:false}},false,{openViewer:false,readData:false}],
  ["customer",{role:"customer",permissions:{units:true}},false,{openViewer:true,readData:true}],
  ["admin",{role:"admin"},false,{openViewer:true,readData:true}],
])test(`viewer access: ${name}`,async()=>{const api=await load("report-api");assert.deepEqual(api.reportAccess(user,loading),expected);});
test("session reads coalesce and retain same-origin credentials without tokens",async t=>{
  const api=await load("report-api");let calls=0;
  t.mock.method(globalThis,"fetch",async(url,options)=>{calls++;assert.equal(url,"/api/me");assert.equal(options.credentials,"same-origin");assert.equal(options.redirect,"error");assert.equal(options.headers,undefined);return json({success:true,user:{role:"admin"}});});
  await Promise.all([api.readReportSession(),api.readReportSession()]);assert.equal(calls,1);
});
for(const status of [401,403,404,500])test(`HTTP ${status} fails without fallback or fabricated success`,async t=>{
  const api=await load("report-api");t.mock.method(globalThis,"fetch",async()=>json({success:false},status));
  await assert.rejects(api.loadFleetUnits(),error=>{if(status===404)assert.equal(error.message,"Reports are temporarily unavailable. Please retry.");return error instanceof api.ReportApiError&&error.status===status;}); // EDIT BY NADA: Keep the 404 message concise and nontechnical.
});
// EDIT BY NADA: Narrow regression checks for the requested feedback change, without rerunning unrelated report flows.
test("compact report feedback contains no local login link or duplicate session banner",()=>{
  const feature=name=>readFileSync(new URL(`../src/features/observer-reports/${name}`,import.meta.url),"utf8");
  for(const file of ["ObserverReports.tsx","ReportViewer.tsx"])assert.doesNotMatch(feature(file),/href=["']\/login\.html/);
  assert.doesNotMatch(feature("report-api.ts"),/not available at this address/);
});
test("a failed session read is retryable",async t=>{
  const api=await load("report-api");let count=0;t.mock.method(globalThis,"fetch",async()=>++count===1?json({},401):json({success:true,user:{role:"customer",permissions:{units:true}}}));
  await assert.rejects(api.readReportSession());assert.equal((await api.readReportSession()).user.role,"customer");assert.equal(count,2);
});
test("permissions match Express admin/units semantics",async()=>{
  const api=await load("report-api");assert.equal(api.canReadReports({role:"admin"}),true);assert.equal(api.canReadReports({role:"customer",permissions:{units:true}}),true);assert.equal(api.canReadReports({role:"customer",permissions:{units:false}}),false);assert.equal(api.canReadReports({role:"customer"}),false);
});
test("HTML login/404 content is rejected as JSON",async t=>{
  const api=await load("report-api");t.mock.method(globalThis,"fetch",async()=>new Response("<html>TEST ONLY</html>",{headers:{"content-type":"text/html"}}));await assert.rejects(api.loadFleetUnits(),/unexpected response/);
});
// EDIT BY NADA: A malformed JSON body must not leak its raw content into a visible error message.
test("malformed JSON produces a generic error without exposing response content",async t=>{
  const api=await load("report-api");t.mock.method(globalThis,"fetch",async()=>new Response("TEST PRIVATE RESPONSE",{headers:{"content-type":"application/json"}}));await assert.rejects(api.loadFleetUnits(),error=>error.message==="The service returned an unexpected response.");
});
test("unknown unit shape is rejected",async t=>{
  const api=await load("report-api");t.mock.method(globalThis,"fetch",async()=>json({success:true,units:[{name:"TEST ONLY"}]}));await assert.rejects(api.loadFleetUnits(),/incomplete/);
});
test("real unit fields are retained and unsafe optional objects are not rendered",async t=>{
  const api=await load("report-api");t.mock.method(globalThis,"fetch",async()=>json({success:true,units:[{id:1,name:"TEST ONLY",accountGroup:{unexpected:true},deviceType:"TEST TYPE"}]}));const [unit]=await api.loadFleetUnits();assert.equal(unit.id,1);assert.equal(unit.accountGroup,undefined);assert.equal(unit.deviceType,"TEST TYPE");
});
test("external export URLs are rejected before fetch",async t=>{
  const api=await load("report-api");let called=false;t.mock.method(globalThis,"fetch",()=>{called=true;throw new Error("must not run");});await assert.rejects(api.fetchReportFile("https://test.invalid/report","pdf"));assert.equal(called,false);
});
for(const format of ["pdf","xlsx"])test(`${format} validates MIME, bytes and attachment filename before browser handoff`,async t=>{
  const api=await load("report-api");const data=format==="pdf"?new TextEncoder().encode("%PDF-TEST ONLY"):new Uint8Array([80,75,3,4,0]);
  t.mock.method(globalThis,"fetch",async()=>new Response(data,{headers:{"content-type":format==="pdf"?"application/pdf":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","content-disposition":`attachment; filename="test-only.${format}"`}}));
  const file=await api.fetchReportFile(`/api/reports/export?format=${format}`,format);assert.equal(file.filename,`test-only.${format}`);assert.ok(file.blob.size>0);
});
test("HTML cannot be downloaded as PDF even with status 200",async t=>{
  const api=await load("report-api");t.mock.method(globalThis,"fetch",async()=>new Response("<html>TEST ONLY</html>",{headers:{"content-type":"text/html"}}));await assert.rejects(api.fetchReportFile("/api/reports/export?format=pdf","pdf"),/Nothing was downloaded/);
});
test("a PDF header without PDF bytes is rejected",async t=>{
  const api=await load("report-api");t.mock.method(globalThis,"fetch",async()=>new Response("TEST NOT A PDF",{headers:{"content-type":"application/pdf"}}));await assert.rejects(api.fetchReportFile("/api/reports/export?format=pdf","pdf"),/Nothing was saved/);
});
test("AbortError remains cancellation instead of a fake service error",async t=>{
  const api=await load("report-api");t.mock.method(globalThis,"fetch",async()=>{throw new DOMException("test cancellation","AbortError");});await assert.rejects(api.loadReportHtml("/api/reports/view"),error=>error.name==="AbortError");
});
test("queries preserve existing filter/view/battery and encode search for views and exports",async()=>{
  const model=await load("report-table");const url=model.withReportQuery("/api/reports/export?filter=battery&format=pdf&view=group&battery=low",{search:"TEST & unit",connection:"offline",sort:"battery-asc"});const params=new URL(url,"http://test.invalid").searchParams;assert.equal(params.get("search"),"TEST & unit");assert.equal(params.get("battery"),"low");assert.equal(params.get("format"),"pdf");assert.equal(params.get("view"),"group");assert.equal(params.get("sort"),"battery-asc");
});
test("duplicate unit names are never guessed",async()=>{
  const model=await load("report-table");assert.equal(model.uniqueUnit("TEST",[{id:1,name:"TEST"},{id:2,name:"TEST"}]),undefined);
});
test("sensor multi-select applies OR within categories and AND across them",async()=>{
  const model=await load("report-table");const table={headers:["Unit Name","Device Type"],rows:[["TEST A","TYPE 1"],["TEST B","TYPE 2"],["TEST C","TYPE 1"]]};const units=[{id:1,name:"TEST A",accountGroup:"B"},{id:2,name:"TEST B",accountGroup:"A"},{id:3,name:"TEST C",accountGroup:"A"}];assert.deepEqual(model.sensorRows(table,units,"",["TYPE 1","TYPE 2"],["A"]).map(row=>row.cells[0]),["TEST B","TEST C"]);assert.deepEqual(model.sensorRows(table,units,"",["TYPE 1"],["A"]).map(row=>row.cells[0]),["TEST C"]);assert.equal(model.sensorRows(table,units,"",[],["A"]).length,2);
});
