// EDIT BY NADA: Compare the modern Installations design with Maintenance Report; all APIs/CDNs/camera are mocked, with no backend access.
/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const { BrowserPipe } = require("./helpers/sms-cdp-pipe.cjs");
const origin = "http://127.0.0.1:3001", output = path.resolve(__dirname, "../.next/diagnostics", `maintenance-report-${Date.now()}`);
fs.mkdirSync(output, { recursive: true });
const browser = new BrowserPipe(path.join(output, "profile"));
const result = { output, checks: [], comparisons: [], requests: [], errors: [], externalBlocked: [], mockedCdn: [], dialogs: [], forms: [], links: [], languageAudits: 0, languageFailures: [] };
let sid, originalSid, user = { role: "admin", permissions: {} }, sessionMode = "ok", listMode = "ok", companyMode = "ok", unitsMode = "ok", writeMode = "ok", deleteMode = "ok", confirmReply = true;
const allCompanies = [{ id: "company-1", name: "Fixture Company Alpha" }, { id: "company-2", name: "Fixture Company Beta" }];
const allReports = [
  { _id: "fixture-1", reportNumber: "MR-0007", companyName: "Fixture Company Alpha", maintenanceDate: "2026-11-10", employeeName: "Fixture technician", createdByName: "Fixture admin", items: [{ unitId: "007", unitName: "Vehicle Alpha", oldImei: "OLD-IMEI", imei: "NEW-IMEI" }] },
  { _id: "fixture-2", reportNumber: "MR-0008", companyName: "Fixture Company Beta", maintenanceDate: null, createdByName: null, items: [{ unitName: "Vehicle Beta", oldImei: "", imei: null }] },
];
let reports = [...allReports], gate = null, release, holdPath = "", postCalls = 0;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const count = (method, pathname) => result.requests.filter(row => row.method === method && row.path === pathname && row.session === "migrated").length;
const cameraScript = `/* EDIT BY NADA: Test camera double only, never requests getUserMedia. */
window.__camera={starts:0,stops:0,clears:0}; window.Html5Qrcode=class {constructor(id){window.__camera.id=id;}start(camera,options,success){window.__camera.starts++;window.__camera.camera=camera;window.__camera.options=options;window.__decode=success;if(window.__cameraMode==='deny')return Promise.reject(new Error('Fixture camera denied'));if(window.__cameraMode==='slow')return new Promise(resolve=>window.__cameraResolve=resolve);return Promise.resolve();}stop(){window.__camera.stops++;return Promise.resolve();}clear(){window.__camera.clears++;}};`;
const hooks = `/* EDIT BY NADA: Capture only isolated fixture operations; all network APIs are intercepted separately by CDP. */
window.__opened=[];window.open=(url,target)=>{window.__opened.push({url:String(url),target});return null;};window.__forms=[];const nativeFetch=window.fetch;window.fetch=function(input,init){if(init?.body instanceof FormData)window.__forms.push(Array.from(init.body.entries(),([key,value])=>[key,typeof value==='string'?value:{name:value.name,size:value.size,type:value.type}]));return nativeFetch.call(this,input,init);};`;
function fixture(request) {
  const url = new URL(request.url), p = url.pathname;
  if (p === "/api/me") {
    if (sessionMode === "network") return { abort: true };
    if (sessionMode !== "ok") return { status: Number(sessionMode), value: { success: false, error: "Fixture session denied" } };
    return { value: { success: true, user } };
  }
  if (p === "/api/maintenance-reports/companies") {
    if (companyMode === "error") return { status: 403, value: { success: false, error: "Fixture company denied" } };
    return { value: { success: true, companies: companyMode === "single" ? allCompanies.slice(0, 1) : allCompanies } };
  }
  if (p === "/api/installations/companies") return { value: { success: true, companies: allCompanies.map(({ id, name }) => ({ _id: id, name })) } };
  if (p === "/api/installations") return { value: { success: true, reports: allReports.map(report => ({ ...report, installationDate: report.maintenanceDate })) } };
  if (p === "/api/maintenance-reports/units") return unitsMode === "error" ? { status: 403, value: { success: false } } : { value: { success: true, units: [{ id: "007", name: "Vehicle Alpha" }, { id: "008", name: "Vehicle Beta" }] } };
  if (p === "/api/maintenance-reports") {
    if (request.method === "POST") {
      postCalls++;
      if (writeMode === "network") return { abort: true };
      if (writeMode === "malformed") return { raw: "not JSON" };
      if (writeMode === "arabic") return { status: 400, value: { success: false, error: "غير مصرح بحفظ التقرير" } };
      if (writeMode !== "ok") return { status: Number(writeMode) || 200, value: { success: false, error: "Fixture validation rejected" } };
      reports = [{ ...allReports[0], _id: "fixture-new", reportNumber: "MR-NEW" }, ...reports];
      return { value: { success: true } };
    }
    if (listMode === "network") return { abort: true };
    if (listMode === "malformed") return { raw: "<html>not JSON</html>" };
    if (listMode !== "ok" && listMode !== "empty") return { status: Number(listMode) || 200, value: { success: false, error: "Fixture report denied" } };
    return { value: { success: true, reports: listMode === "empty" ? [] : reports } };
  }
  if (p.startsWith("/api/maintenance-reports/") && request.method === "DELETE") {
    if (deleteMode === "network") return { abort: true };
    if (deleteMode === "arabic") return { status: 403, value: { success: false, error: "غير مصرح بحذف التقرير" } };
    if (deleteMode !== "ok") return { status: 403, value: { success: false, error: "Fixture deletion denied" } };
    reports = reports.filter(row => row._id !== p.split("/").at(-1)); return { value: { success: true } };
  }
  if (p === "/api/dashboard") return { value: { success: true, units: [], counters: { totalUnits: 0, onlineUnits: 0, offlineUnits: 0 } } };
  if (p === "/api/maintenance/") return { value: { success: true, requests: [] } };
  throw new Error("Unexpected frontend contract: " + request.method + " " + p);
}
browser.on(event => {
  if (event.method === "Runtime.exceptionThrown") result.errors.push(event.params.exceptionDetails.text);
  if (event.method === "Page.javascriptDialogOpening") {
    result.dialogs.push({ type: event.params.type, message: event.params.message });
    if (/\p{Script=Arabic}/u.test(event.params.message)) result.languageFailures.push(event.params.message);
    void browser.send("Page.handleJavaScriptDialog", { accept: event.params.type === "confirm" ? confirmReply : true }, event.sessionId); return;
  }
  if (event.method !== "Fetch.requestPaused") return;
  void (async () => {
    const { request, requestId } = event.params, url = new URL(request.url);
    const send = (method, params) => browser.send(method, { requestId, ...params }, event.sessionId);
    const fulfill = (body, type = "text/html", status = 200) => send("Fetch.fulfillRequest", { responseCode: status, responseHeaders: [{ name: "Content-Type", value: type }], body: Buffer.from(body).toString("base64") });
    if (request.url === "https://cdnjs.cloudflare.com/ajax/libs/html5-qrcode/2.3.8/html5-qrcode.min.js") { result.mockedCdn.push(request.url); await fulfill(cameraScript, "text/javascript"); return; }
    if (["blob:", "data:"].includes(url.protocol)) { await send("Fetch.continueRequest", {}); return; }
    if (url.origin !== origin) { result.externalBlocked.push(request.url); await send("Fetch.failRequest", { errorReason: "BlockedByClient" }); return; }
    if (url.pathname.startsWith("/api/")) {
      result.requests.push({ method: request.method, path: url.pathname, query: url.search, session: event.sessionId === sid ? "migrated" : "original" });
      const response = fixture(request);
      if (event.sessionId === sid && gate && url.pathname === holdPath) await gate;
      if (response.abort) { await send("Fetch.failRequest", { errorReason: "ConnectionFailed" }); return; }
      await fulfill(response.raw || JSON.stringify(response.value), response.raw ? "text/html" : "application/json", response.status || 200); return;
    }
    await send("Fetch.continueRequest", {});
  })().catch(error => { result.errors.push(error.message); void browser.send("Fetch.failRequest", { requestId: event.params.requestId, errorReason: "BlockedByClient" }, event.sessionId).catch(() => {}); });
});
async function attach() {
  const { targetId } = await browser.send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await browser.send("Target.attachToTarget", { targetId, flatten: true });
  for (const domain of ["Page", "Runtime", "Network"]) await browser.send(`${domain}.enable`, {}, sessionId);
  await browser.send("Page.addScriptToEvaluateOnNewDocument", { source: hooks }, sessionId);
  await browser.send("Network.setBypassServiceWorker", { bypass: true }, sessionId);
  await browser.send("Fetch.enable", { patterns: [{ urlPattern: "*" }] }, sessionId);
  return sessionId;
}
const documentSetup = "const d=document;";
const evaluate = (code, session = sid) => browser.evaluate(session, `(async()=>{${documentSetup}${code}})()`);
// EDIT BY NADA: Audit every completed wait, including loading, empty, validation, save and camera states, not just the initial screen.
async function auditEnglish(session = sid) {
  const state = await evaluate("const root=d.querySelector('.maintenance-report-app');if(location.pathname!=='/maintenance-report.html'||!root?.querySelector('#scan-modal-overlay'))return null;const attributes=Array.from(root.querySelectorAll('[placeholder],[title],[aria-label],[alt]'),node=>['placeholder','title','aria-label','alt'].map(key=>node.getAttribute(key)||'').join(' ')).join(' ');return {arabic:/\\p{Script=Arabic}/u.test(d.title+' '+root.innerText+' '+attributes),lang:root.lang,direction:getComputedStyle(root).direction,overlays:Array.from(root.querySelectorAll('.operations-modal'),node=>[node.lang,getComputedStyle(node).direction])};",session);
  if(!state)return;
  assert.equal(state.arabic,false,"No Arabic UI text or attributes in the tested state");
  assert.equal(state.lang,"en"); assert.equal(state.direction,"ltr");
  assert.deepEqual(state.overlays,[["en","ltr"],["en","ltr"]]); result.languageAudits++;
}
async function wait(condition, session = sid) { for (let attempt = 0; attempt < 150; attempt++) { if (await evaluate(`return (${condition});`, session)) { if(session===sid)await auditEnglish(session); return; } await sleep(80); } throw new Error("Timeout: " + condition); }
async function navigate(session = sid) { await browser.send("Page.navigate", { url: origin + (session === originalSid ? "/installations.html" : "/maintenance-report.html") }, session); await wait(session === originalSid ? "Boolean(d.querySelector('.operations-hero'))" : "Boolean(d.querySelector('#reports-list'))", session); }
const ready = (session = sid) => wait(session === originalSid ? "d.querySelectorAll('.operation-card').length===2" : "d.querySelectorAll('.report-card').length===2", session);
async function click(selector, session = sid) { await evaluate(`d.querySelector(${JSON.stringify(selector)}).click();`, session); await sleep(60); }
async function fill(selector, value, session = sid) {
  await evaluate(`const input=d.querySelector(${JSON.stringify(selector)}),view=d.defaultView;const proto=input.tagName==='SELECT'?view.HTMLSelectElement.prototype:input.tagName==='TEXTAREA'?view.HTMLTextAreaElement.prototype:view.HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(input,${JSON.stringify(value)});input.dispatchEvent(new view.Event('input',{bubbles:true}));input.dispatchEvent(new view.Event('change',{bubbles:true}));`, session); await sleep(35);
}
// EDIT BY NADA: Compare the same viewport and await local fonts before capturing either modern workspace.
async function viewport(width, height, session = sid) { await browser.send("Page.bringToFront", {}, session); await browser.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false }, session); await evaluate("d.defaultView.scrollTo(0,0);await d.fonts.ready;await Promise.all(d.getAnimations().filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));", session); await sleep(250); }
async function shot(name, session = sid) { await browser.send("Page.bringToFront", {}, session); const image = await browser.send("Page.captureScreenshot", { format: "png", fromSurface: true }, session); fs.writeFileSync(path.join(output, name + ".png"), Buffer.from(image.data, "base64")); }
// EDIT BY NADA: Compare shared design tokens exactly; localized text and different form content need not have identical geometry.
const pairs = [
  ["#operations-app", "#operations-app", ["display", "gridTemplateColumns", "backgroundColor", "fontFamily"]],
  ["#preview-sidebar", "#preview-sidebar", ["backgroundImage", "backgroundColor", "borderRadius", "padding", "boxShadow", "fontFamily", "position", "width"]],
  [".sidebar-page-link[aria-current]", ".sidebar-page-link[aria-current]", ["color", "backgroundImage", "backgroundColor", "borderRadius", "boxShadow", "padding"]],
  [".operations-content", ".operations-content", ["backgroundImage", "backgroundColor", "padding"]],
  [".operations-hero", ".operations-hero", ["backgroundImage", "backgroundColor", "borderColor", "borderRadius", "boxShadow", "padding", "display", "flexDirection"]],
  [".operations-hero h1", ".operations-hero h1", ["color", "fontFamily", "fontWeight", "fontSize", "lineHeight", "margin"]],
  [".operations-hero a", ".operations-hero a", ["color", "backgroundImage", "borderColor", "borderRadius", "padding", "minHeight", "boxShadow", "fontWeight"]],
  [".new-btn", ".operations-toolbar button", ["color", "backgroundImage", "borderColor", "borderRadius", "padding", "minHeight", "boxShadow", "fontWeight", "fontSize"]],
  ["#filter-search", ".operations-toolbar input", ["color", "backgroundColor", "borderColor", "borderRadius", "padding", "minHeight", "fontFamily", "fontSize", "fontWeight"]],
  ["#filter-company", ".operations-toolbar select", ["color", "backgroundColor", "borderColor", "borderRadius", "padding", "minHeight", "fontFamily", "fontSize", "fontWeight"]],
  [".report-card", ".operation-card", ["backgroundImage", "borderColor", "borderRadius", "padding", "boxShadow"]],
  [".report-company", ".operation-card h2", ["color", "fontSize", "fontWeight", "margin"]],
  [".btn-pdf", ".operation-card-actions a", ["color", "backgroundColor", "borderColor", "borderRadius", "padding", "fontSize", "fontWeight"]],
];
const modalPairs = [
  ["#report-modal", ".operations-modal", ["backgroundColor", "backdropFilter", "padding", "display"]],
  [".modal-content", ".operations-modal>form", ["backgroundImage", "backgroundColor", "borderColor", "borderRadius", "padding", "boxShadow", "width", "maxHeight"]],
  ["#f-company", ".operations-modal select", ["color", "backgroundColor", "borderColor", "borderRadius", "padding", "minHeight", "fontFamily", "fontSize", "fontWeight"]],
  ["#f-date", ".operations-modal input[type=date]", ["color", "backgroundColor", "borderColor", "borderRadius", "padding", "minHeight", "fontFamily", "fontSize", "fontWeight"]],
  [".close-btn", ".operations-close", ["color", "backgroundColor", "borderColor", "borderRadius", "width", "height"]],
];
const metrics = (selectors, reference) => `const metrics={};for(const [next,ref,keys] of ${JSON.stringify(selectors)}){const node=d.querySelector(${reference}?ref:next);if(!node)throw Error('Missing design element '+(${reference}?ref:next));const style=getComputedStyle(node);metrics[next]=Object.fromEntries(keys.map(key=>[key,style[key]]));}return metrics;`;
async function compare(name, selectors, width, height) {
  await viewport(width, height); await viewport(width, height, originalSid);
  const migrated = await evaluate(metrics(selectors, false)), original = await evaluate(metrics(selectors, true), originalSid);
  result.comparisons.push({ name, width, height, equal: JSON.stringify(migrated) === JSON.stringify(original), migrated, original });
  await shot(name + "-next"); await shot(name + "-installations", originalSid);
  assert.deepEqual(migrated, original);
  assert.equal(await evaluate("return d.documentElement.scrollWidth>d.defaultView.innerWidth;"), false);
  assert.equal(await evaluate("return Boolean(d.querySelector('iframe,link[href*=maintenance-report-original],img[src*=maintenance-report-logo]'));"), false);
}
function hold(pathname) { holdPath = pathname; gate = new Promise(resolve => { release = resolve; }); }
function resume() { release?.(); release = null; gate = null; holdPath = ""; }
async function check(name, action) { await action(); result.checks.push(name); console.log("PASS " + name); }
async function populate() {
  await fill("#f-company", "company-1"); await wait("d.querySelectorAll('.vehicle-unit-select option').length===3");
  await fill("#f-date", "2026-11-10"); await fill("#f-employee-name", "  Fixture technician  "); await fill("#f-job-title", "  Maintenance technician  "); await fill(".vehicle-unit-select", "007");
}
async function photo(selector = ".vehicle-photos", expected = 2, prefix = "fixture") {
  await evaluate(`const view=d.defaultView,transfer=new view.DataTransfer();for(const name of ${JSON.stringify([prefix+"-a.png",prefix+"-b.png"])})transfer.items.add(new view.File([Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a2ioAAAAASUVORK5CYII='),c=>c.charCodeAt(0))],name,{type:'image/png'}));const input=d.querySelector(${JSON.stringify(selector)});input.files=transfer.files;input.dispatchEvent(new view.Event('change',{bubbles:true}));`);
  await wait(`d.querySelectorAll('.photo-preview img').length===${expected}`);
}
(async () => {
  try {
    sid = await attach(); originalSid = await attach();
    await check("modern Installations sidebar/header/cards/controls match across five desktop/tablet/mobile viewports", async () => {
      await navigate(); await ready(); await navigate(originalSid); await ready(originalSid);
      assert.equal(await evaluate("return d.title;"),"Observer Fleet · Maintenance Reports");
      assert.equal(await evaluate("return d.querySelector('.maintenance-report-content').lang+' '+d.querySelector('.maintenance-report-content').dir;"), "en ltr");
      assert.deepEqual(await evaluate("return Array.from(d.querySelectorAll('.swap-row'),r=>Array.from(r.cells,c=>c.textContent));"), [["Vehicle Alpha","OLD-IMEI","NEW-IMEI"],["Vehicle Beta","—","—"]]);
      for (const [width,height] of [[1440,1000],[1024,900],[768,900],[480,844],[390,844]]) await compare("list-"+width,pairs,width,height);
    });
    await check("modern modal/fields match Installations on desktop and mobile; old/new device columns stack without overflow", async () => {
      await click(".new-btn"); await click(".operations-toolbar button", originalSid);
      for (const [width,height] of [[1440,1000],[1024,900],[390,844]]) {
        await compare("form-"+width,modalPairs,width,height);
        assert.equal(await evaluate("const n=d.querySelector('.modal-content');return n.scrollWidth>n.clientWidth;"),false);
        assert.equal(await evaluate("return getComputedStyle(d.querySelector('.device-split')).gridTemplateColumns.split(' ').length;"),width===390?1:2);
        if(width>640) for (const [oldSelector,newSelector] of [[".vehicle-old-imei",".vehicle-imei"],[".vehicle-old-serial",".vehicle-serial"],[".vehicle-old-sim",".vehicle-sim"]]) {
          const offset=await evaluate(`return d.querySelector(${JSON.stringify(oldSelector)}).getBoundingClientRect().top-d.querySelector(${JSON.stringify(newSelector)}).getBoundingClientRect().top;`);
          assert.ok(Math.abs(offset)<1,`Aligned old/new fields ${oldSelector}: ${offset}px`);
        }
      }
      await click(".close-btn"); await click(".operations-close", originalSid);
    });
    await check("company/date filters retain query names; search is client-side and debounced for 250ms", async () => {
      await fill("#filter-company","company-1"); await fill("#filter-date-from","2026-11-01"); await fill("#filter-date-to","2026-11-10"); await ready();
      const last = result.requests.filter(row=>row.path==="/api/maintenance-reports"&&row.session==="migrated").at(-1);
      assert.equal(last.query,"?companyId=company-1&from=2026-11-01&to=2026-11-10");
      const before=count("GET","/api/maintenance-reports"); await fill("#filter-search","no fixture match"); await sleep(80); assert.equal(count("GET","/api/maintenance-reports"),before);
      await wait("d.querySelector('#reports-list').textContent.includes('No reports match your search.')");
      assert.equal(result.requests.filter(row=>row.path==="/api/maintenance-reports"&&row.session==="migrated").at(-1).query,last.query);
      await fill("#filter-search"," alpha "); await wait("d.querySelectorAll('.report-card').length===1");
      await fill("#filter-search",""); await ready(); await click(".refresh-btn"); await ready();
    });
    await check("loading, empty, HTTP permission/server failures, malformed responses and retry have explicit states", async () => {
      hold("/api/maintenance-reports"); await click(".refresh-btn"); await wait("d.querySelector('#reports-list').textContent.includes('Loading')"); resume(); await ready();
      listMode="empty"; await click(".refresh-btn"); await wait("d.querySelector('#reports-list').textContent.includes('No maintenance reports yet.')");
      for (const mode of ["401","403","404","500","malformed","network","false"]) { listMode=mode; await click(".refresh-btn"); await wait("d.querySelector('#reports-list').textContent.includes('Unable to load reports.')"); assert.equal(await evaluate("return d.querySelectorAll('.report-card').length;"),0); }
      listMode="ok"; await click(".refresh-btn"); await ready();
    });
    await check("native required fields and custom whitespace/manual validation block unsubmitted payloads", async () => {
      await click(".new-btn"); const before=postCalls;
      assert.equal(await evaluate("return d.querySelector('#report-form').checkValidity();"),false);
      await evaluate("d.querySelector('#report-form').requestSubmit();"); assert.equal(postCalls,before);
      await populate(); await click(".manual-toggle-btn");
      await evaluate("d.querySelector('#report-form').requestSubmit();"); await wait("d.querySelector('#form-error').textContent.includes('Enter a vehicle name')");
      await fill(".vehicle-unit-manual","  Manual vehicle  "); await fill("#f-employee-name","   ");
      await evaluate("d.querySelector('#report-form').requestSubmit();"); await wait("d.querySelector('#form-error').textContent.includes('Complete all required fields')"); assert.equal(postCalls,before);
      await click(".close-btn");
    });
    await check("vehicle rows preserve minimum count, renumbering, manual selection and company-reset behavior", async () => {
      await click(".new-btn"); const before=result.dialogs.length; await click(".remove-row");
      assert.equal(result.dialogs.length,before+1); assert.equal(await evaluate("return d.querySelectorAll('.vehicle-row').length;"),1);
      await populate(); await click(".add-vehicle-btn"); await wait("d.querySelectorAll('.vehicle-row').length===2");
      await click(".vehicle-row .remove-row"); assert.equal(await evaluate("return d.querySelector('.vehicle-row .idx').textContent;"),"Vehicle 1");
      await click(".manual-toggle-btn"); await fill(".vehicle-unit-manual","Keep manual name");
      assert.equal(await evaluate("return !d.querySelector('.vehicle-unit-select').required&&d.querySelector('.manual-hint').classList.contains('show');"),true);
      await fill("#f-company","company-2"); await wait("d.querySelector('.vehicle-unit-select').options.length===3");
      assert.equal(await evaluate("return d.querySelector('.vehicle-unit-manual').value;"),"Keep manual name");
      await click(".manual-toggle-btn"); assert.equal(await evaluate("return d.querySelector('.vehicle-unit-manual').value;"),"");
      assert.equal(await evaluate("return d.querySelector('.vehicle-unit-select').required;"),true);
      await click(".close-btn");
    });
    await check("multiple photo previews and reopened forms reset native File inputs and previous values", async () => {
      await click(".new-btn"); await populate(); await photo();
      assert.deepEqual(await evaluate("const r=d.querySelector('.photo-preview img').getBoundingClientRect();return [r.width,r.height];"),[55,55]);
      await click(".close-btn"); await click(".new-btn");
      assert.equal(await evaluate("return d.querySelector('.vehicle-photos').files.length;"),0); assert.equal(await evaluate("return d.querySelectorAll('.photo-preview img').length;"),0);
      assert.equal(await evaluate("return d.querySelector('#f-date').value;"),""); await click(".close-btn");
    });
    await check("creation submits exact multipart headers/items/photos and guards duplicate submissions while saving", async () => {
      await click(".new-btn"); await populate(); await fill(".vehicle-old-imei"," OLD "); await fill(".vehicle-imei"," NEW "); await fill(".vehicle-notes"," notes "); await photo();
      for (const [selector,value] of [[".vehicle-old-serial"," old serial "],[".vehicle-old-sim"," old sim "],[".vehicle-serial"," new serial "],[".vehicle-sim"," new sim "]]) await fill(selector,value);
      await click(".add-vehicle-btn"); await click(".vehicle-row:last-child .manual-toggle-btn"); await fill(".vehicle-row:last-child .vehicle-unit-manual","  Manual vehicle  ");
      await photo(".vehicle-row:last-child .vehicle-photos",4,"second-vehicle");
      hold("/api/maintenance-reports"); const before=postCalls;
      await evaluate("const form=d.querySelector('#report-form');form.requestSubmit();form.requestSubmit();"); await wait("d.querySelector('#submit-btn').disabled"); assert.equal(postCalls,before+1);
      const forms=await evaluate("return window.__forms;"), form=Object.fromEntries(forms.at(-1).filter(([key])=>!key.startsWith('photos_')));
      assert.deepEqual(Object.keys(form),["companyId","maintenanceDate","employeeName","jobTitle","items"]); assert.equal(form.employeeName,"Fixture technician"); assert.equal(form.jobTitle,"Maintenance technician");
      const items=JSON.parse(form.items); assert.equal(items.length,2); assert.equal(items[0].unitId,"007"); assert.equal(items[0].oldImei,"OLD"); assert.equal(items[0].imei,"NEW"); assert.equal(items[0].notes,"notes"); assert.equal(items[1].unitId,"manual:Manual vehicle");
      assert.deepEqual([items[0].oldSerialNumber,items[0].oldSimNumber,items[0].serialNumber,items[0].simNumber],["old serial","old sim","new serial","new sim"]);
      assert.deepEqual(forms.at(-1).filter(([key])=>key.startsWith('photos_')).map(([key,file])=>[key,file.name]),[["photos_0","fixture-a.png"],["photos_0","fixture-b.png"],["photos_1","second-vehicle-a.png"],["photos_1","second-vehicle-b.png"]]); result.forms.push(forms.at(-1));
      resume(); await wait("d.querySelector('#report-modal').style.display==='none'&&d.querySelector('.report-number')?.textContent==='MR-NEW'"); reports=[...allReports]; await click(".refresh-btn"); await ready();
      assert.equal(await evaluate("return d.querySelector('.maintenance-report-success').textContent.trim();"),"Report saved successfully.");
    });
    await check("server validation/401/403 and network/malformed save failures keep the form and restore its button", async () => {
      await click(".new-btn"); await populate();
      for (const mode of ["failed","400","401","403","network","malformed"]) {
        writeMode=mode; await evaluate("d.querySelector('#report-form').requestSubmit();");
        await wait("d.querySelector('#form-error').style.display==='block'&&!d.querySelector('#submit-btn').disabled");
        const expected=["network","malformed"].includes(mode)?"Unable to connect to the server.":"Fixture validation rejected";
        assert.equal(await evaluate("return d.querySelector('#form-error').textContent;"),expected); assert.equal(await evaluate("return d.querySelector('#report-modal').style.display;"),"grid");
      }
      writeMode="ok"; await click(".close-btn");
    });
    await check("camera decode, permission denial, cancel, Escape and late starts use only the isolated scanner double", async () => {
      await click(".new-btn"); await click(".scan-btn"); await wait("d.defaultView.__camera.starts===1");
      assert.deepEqual(await evaluate("return d.defaultView.__camera.options;"),{fps:10,qrbox:{width:260,height:140}});
      assert.deepEqual(await evaluate("return d.defaultView.__camera.camera;"),{facingMode:"environment"});
      await evaluate("d.defaultView.__decode('FIXTURE-IMEI');"); await wait("!d.querySelector('#scan-modal-overlay').classList.contains('open')");
      assert.equal(await evaluate("return d.querySelector('.vehicle-imei').value;"),"FIXTURE-IMEI"); await wait("d.defaultView.__camera.stops===1&&d.defaultView.__camera.clears===1");
      await evaluate("d.defaultView.__cameraMode='deny';"); await click(".scan-btn"); await wait("!d.querySelector('#scan-modal-overlay').classList.contains('open')");
      assert.ok(result.dialogs.some(row=>row.message.includes('Fixture camera denied')));
      await evaluate("d.defaultView.__cameraMode='slow';"); await click(".scan-btn"); await wait("Boolean(d.defaultView.__cameraResolve)"); await click(".scan-modal-actions button"); await evaluate("d.defaultView.__cameraResolve();"); await wait("d.defaultView.__camera.stops===2");
      await evaluate("d.defaultView.__cameraMode='ok';"); await click(".scan-btn"); await click(".scan-modal-actions button");
      await click(".scan-btn"); await evaluate("d.dispatchEvent(new d.defaultView.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));");
      await wait("d.querySelector('#report-modal').style.display==='none'&&!d.querySelector('#scan-modal-overlay').classList.contains('open')");
      await click(".new-btn"); await evaluate("d.defaultView.Html5Qrcode=undefined;"); await click(".scan-btn");
      await wait("!d.querySelector('#scan-modal-overlay').classList.contains('open')"); assert.ok(result.dialogs.some(row=>row.message.includes('The barcode scanner is unavailable.'))); await click(".close-btn");
    });
    await check("PDF open/download URLs and confirmed/cancelled/failed deletion preserve original interactions", async () => {
      await click(".report-card .btn-pdf"); await click(".report-card .btn-pdf:nth-child(2)");
      assert.deepEqual(await evaluate("return window.__opened;"),[{url:"/api/maintenance-reports/fixture-1/pdf",target:"_blank"},{url:"/api/maintenance-reports/fixture-1/pdf?download=1",target:"_blank"}]);
      confirmReply=false; const before=count("DELETE","/api/maintenance-reports/fixture-1"); await click(".report-card .btn-del"); assert.equal(count("DELETE","/api/maintenance-reports/fixture-1"),before);
      confirmReply=true; deleteMode="denied"; await click(".report-card .btn-del"); assert.ok(result.dialogs.some(row=>row.message==='Fixture deletion denied')); assert.equal(await evaluate("return d.querySelectorAll('.report-card').length;"),2);
      deleteMode="ok"; await click(".report-card .btn-del"); await wait("d.querySelectorAll('.report-card').length===1"); reports=[...allReports]; await click(".refresh-btn"); await ready();
      assert.equal(await evaluate("return d.querySelector('.maintenance-report-success').textContent.trim();"),"Report deleted successfully.");
    });
    await check("customer company controls and unavailable lookups preserve manual entry; denied sessions expose no reports", async () => {
      user={role:"customer",permissions:{}}; companyMode="single"; await navigate(); await ready();
      assert.equal(await evaluate("return d.querySelector('#filter-company').style.display;"),"none"); await click(".new-btn");
      assert.equal(await evaluate("return d.querySelector('#f-company').disabled&&d.querySelector('#f-company').value==='company-1';"),true); await wait("d.querySelector('.vehicle-unit-select').options.length===3");
      await click(".close-btn"); companyMode="ok"; await navigate(); await ready(); await click(".new-btn"); assert.equal(await evaluate("return d.querySelector('#f-company').disabled;"),false); await click(".close-btn");
      user={role:"admin",permissions:{}}; unitsMode="error"; await navigate(); await ready(); await click(".new-btn"); await fill("#f-company","company-1"); await sleep(150); assert.equal(await evaluate("return d.querySelector('.vehicle-unit-select').options.length;"),1); await click(".manual-toggle-btn"); assert.equal(await evaluate("return d.querySelector('.vehicle-unit-manual').style.display;"),"block"); await click(".close-btn"); unitsMode="ok";
      companyMode="error"; await navigate(); await ready(); assert.equal(await evaluate("return d.querySelector('#f-company').options.length;"),1); companyMode="ok";
      for (const mode of ["401","403","network"]) { sessionMode=mode; const before=count("GET","/api/maintenance-reports/companies"); await navigate(); await wait("d.querySelector('#reports-list').textContent.includes('Unable to load reports.')"); assert.equal(count("GET","/api/maintenance-reports/companies"),before); assert.equal(await evaluate("return d.querySelectorAll('.report-card').length;"),0); }
      sessionMode="ok";
    });
    await check("modal outside click and existing sidebar/back navigation reach the original page destinations", async () => {
      await navigate(); await ready(); await click(".new-btn"); await evaluate("d.querySelector('#report-modal').click();"); await wait("d.querySelector('#report-modal').style.display==='none'");
      // EDIT BY NADA: Wait for Dashboard hydration/data before exercising its existing client-side sidebar handler.
      await click(".back-btn"); await wait("location.pathname==='/index.html'&&document.querySelector('.operations-stats strong')?.textContent==='0'"); result.links.push("/index.html");
      await browser.evaluate(sid,"Array.from(document.querySelectorAll('#preview-sidebar .sidebar-page-link')).find(node=>node.textContent.includes('Maintenance reports')).click()"); await wait("location.pathname==='/maintenance-report.html'"); await ready(); result.links.push("/maintenance-report.html");
    });
    await check("mobile sidebar, selected navigation, keyboard focus and modern hover/disabled states remain usable", async () => {
      await viewport(390,844); await click("#mobile-menu-toggle");
      assert.equal(await evaluate("return d.querySelector('#mobile-menu-toggle').getAttribute('aria-expanded');"),"true");
      assert.equal(await evaluate("return d.querySelector('.sidebar-page-link[aria-current]').textContent.trim();"),"Maintenance reports");
      assert.equal(await evaluate("return getComputedStyle(d.querySelector('#mobile-sidebar-controls')).display!=='none';"),true);
      await click("#mobile-menu-toggle"); assert.equal(await evaluate("return d.querySelector('#mobile-menu-toggle').getAttribute('aria-expanded');"),"false");
      await click(".new-btn"); await fill("#f-company","company-1");
      await evaluate("d.querySelector('#f-employee-name').focus();");
      assert.equal(await evaluate("return getComputedStyle(d.activeElement).outlineColor;"),"rgb(145, 174, 125)");
      const overlap=await evaluate("const title=d.querySelector('.modal-header h2').getBoundingClientRect(),close=d.querySelector('.close-btn').getBoundingClientRect();return title.right>close.left&&title.left<close.right&&title.top<close.bottom&&title.bottom>close.top;");
      assert.equal(overlap,false); await click(".close-btn");
      await viewport(1440,1000);
      // EDIT BY NADA: Exercise the shared card hover with real pointer events, rather than assuming its stylesheet was applied.
      const card=await evaluate("const r=d.querySelector('.report-card').getBoundingClientRect();return {x:r.x+20,y:r.y+20};");
      await browser.send("Input.dispatchMouseEvent",{type:"mouseMoved",...card},sid); await sleep(250);
      assert.notEqual(await evaluate("return getComputedStyle(d.querySelector('.report-card')).transform;"),"none");
      await browser.send("Input.dispatchMouseEvent",{type:"mouseMoved",x:1,y:1},sid);
    });
    await check("extracted shared header preserves Dashboard, Maintenance Requests and Installations at desktop/mobile sizes", async () => {
      for (const [route,title,subtitle] of [["/index.html","Dashboard","Your fleet, connected. Everything that needs your attention, in one place."],["/maintenance.html","Maintenance Requests","Review, create and follow up maintenance work."],["/installations.html","Installations","Review completed tracking-device installation reports."]]) {
        await browser.send("Page.navigate",{url:origin+route},sid);
        await wait(`d.querySelector('.operations-hero h1')?.textContent===${JSON.stringify(title)}&&Boolean(d.querySelector('.sidebar-page-link[aria-current]'))`);
        assert.equal(await evaluate("return d.querySelector('.operations-hero>div>span').textContent;"),subtitle);
        assert.equal(await evaluate("return d.querySelector('.operations-hero a').getAttribute('href');"),"/observer-reports.html");
        for (const [width,height] of [[1440,1000],[390,844]]) { await viewport(width,height); assert.equal(await evaluate("return document.documentElement.scrollWidth>innerWidth;"),false); }
      }
    });
    await check("Arabic server/camera errors display English failures without changing raw responses or creating success", async () => {
      await navigate(); await ready(); await click(".new-btn"); await populate();
      writeMode="arabic"; await evaluate("d.querySelector('#report-form').requestSubmit();");
      await wait("d.querySelector('#form-error').textContent==='Unable to save the report.'&&!d.querySelector('#submit-btn').disabled");
      assert.equal(await evaluate("return d.querySelector('#report-modal').style.display;"),"grid");
      await click(".close-btn"); writeMode="ok"; deleteMode="arabic";
      await click(".report-card .btn-del"); assert.equal(result.dialogs.at(-1).message,"Unable to delete the report.");
      assert.equal(await evaluate("return d.querySelectorAll('.report-card').length;"),2); deleteMode="ok";
      await click(".new-btn"); await wait("!d.querySelector('.scan-btn').disabled");
      // EDIT BY NADA: Reject the isolated camera's start in Arabic; no real getUserMedia or provider is involved.
      await evaluate("d.defaultView.Html5Qrcode.prototype.start=()=>Promise.reject(new Error('تعذر الوصول إلى الكاميرا'));");
      await click(".scan-btn"); await wait("!d.querySelector('#scan-modal-overlay').classList.contains('open')");
      assert.equal(result.dialogs.at(-1).message,"Unable to start the camera: Camera access failed. Check browser permissions and try again.");
      await click(".close-btn"); await auditEnglish();
    });
    assert.deepEqual(result.languageFailures,[]); assert.deepEqual(result.errors,[]); assert.deepEqual(result.externalBlocked,[]); result.realBackendRequests=0; result.realExternalRequests=0; result.realCameraRequests=0;
  } catch(error) { result.failure=error.stack; result.pageState=await evaluate("return {url:location.pathname,modal:d.querySelector('#report-modal')?.style.display,scanner:d.querySelector('#scan-modal-overlay')?.className,camera:d.defaultView.__camera};").catch(()=>null); process.exitCode=1; }
  finally { resume(); await browser.close(); fs.writeFileSync(path.join(output,"results.json"),JSON.stringify(result,null,2)); console.log(JSON.stringify({output,passed:result.checks.length,comparisons:result.comparisons.length,languageAudits:result.languageAudits,languageFailures:result.languageFailures,interceptedApiRequests:result.requests.length,errors:result.errors,externalBlocked:result.externalBlocked,failure:result.failure,realBackendRequests:result.realBackendRequests,realExternalRequests:result.realExternalRequests,realCameraRequests:result.realCameraRequests},null,2)); }
})();
