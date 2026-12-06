// EDIT BY NADA: Network-intercepted browser coverage; every API response is an isolated fixture and external requests are blocked.
/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { BrowserPipe } = require("./helpers/sms-cdp-pipe.cjs");
const origin = "http://127.0.0.1:3001";
const output = path.resolve(__dirname, "../.next/diagnostics", `sms-${Date.now()}`);
fs.mkdirSync(output, { recursive: true });
const browser = new BrowserPipe(path.join(output, "profile"));
const result = { output, checks: [], requests: [], errors: [], external: [], comparisons: [], languageAudits: 0, languageFailures: [], mockedReferenceAssets: [] };
let sid, originalSid, maintenanceSid, user = { displayName: "Fixture Admin", role: "admin", permissions: {} };
let unitsMode = "connected", sendMode = "partial", contacts = [{ _id: "c1", name: "Fixture contact", phoneNumber: "201100000000", group: "Ops & Field" }];
let quota = { totalContracted: 100, renewalDay: 11 }, reportMode = "data", statusMode = "data", quotaError = false, sessionError = false;
let blockedApi = 0;
// EDIT BY NADA: Resume unexecuted groups after the completed data/interaction groups, using only equivalent isolated fixture state.
const startCheck=Number(process.argv.find(value=>value.startsWith('--start-check='))?.split('=')[1]||1);let checkIndex=0;
// EDIT BY NADA: Isolate the remaining navigation group without repeating already passed browser groups.
const stopCheck=Number(process.argv.find(value=>value.startsWith('--stop-check='))?.split('=')[1]||Infinity);
if(startCheck>=10)quota={totalContracted:200,renewalDay:12};
let contactError="", reportError=false, ipError=false, contactSequence=2;
const units = [
  { id: 1, name: "Fixture Alpha", accountGroup: "Fixture fleet", deviceType: "From fixture model", mobileNumber: "01000000000", serialNumber: "SERIAL-A", status: "offline" },
  { id: 2, name: "Fixture Beta", accountGroup: "Fixture fleet", deviceType: "Other fixture model", mobileNumber: "201100000000", serialNumber: "SERIAL-B", status: "online" },
  { id: 3, name: "Fixture Missing SIM", accountGroup: "Fixture fleet", deviceType: "", mobileNumber: "", serialNumber: "", status: "offline" },
  ...Array.from({ length: 20 }, (_, index) => ({ id: index + 10, name: `Fixture Extra ${index}`, accountGroup: "Fixture fleet", deviceType: "Fixture type", mobileNumber: "201200000000", serialNumber: `SERIAL-${index}`, status: "offline" })),
];
const report = { success: true, filter: "2026-11", total: 2, totalSent: 1, totalFailed: 1, perNumber: [], logs: [
  { _id: "l1", createdAt: "2026-11-10T10:00:00Z", receiverMSISDN: "201000000000", unitId: "1", unitName: "Fixture Alpha", customerName: "Fixture customer", channel: "sms", source: "manual", status: "submitted" },
  { _id: "l2", createdAt: "2026-11-10T11:00:00Z", receiverMSISDN: "201100000000", unitName: "Fixture Beta", channel: "whatsapp", source: "alert", status: "failed" },
] };
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const fail = (error, status = 400) => ({ value: { success: false, error }, status });
function fixture(request) {
  const url = new URL(request.url), body = request.postData ? JSON.parse(request.postData) : null;
  if (url.pathname === "/api/me") return sessionError ? fail("Not authenticated", sessionError===404?404:401) : { value: { success: true, user } };
  if (url.pathname === "/api/logout") return { value: { success: true } };
  if (url.pathname === "/api/dashboard") return { value: { success: true, counters: { totalUnits: 0, onlineUnits: 0, offlineUnits: 0 }, units: [] } };
  if (url.pathname === "/api/maintenance/") return { value: { success: true, requests: [] } };
  if (url.pathname === "/api/installations/companies") return { value: { success: true, companies: [{_id:"fixture-company",name:"Fixture company"}] } };
  if (url.pathname === "/api/installations") return { value: { success: true, reports: [{_id:"fixture-reference",companyName:"Fixture company",reportNumber:"IR-1",items:[{unitName:"Fixture vehicle"}]}] } };
  if (url.pathname === "/api/maintenance-reports/companies") return { value: { success: true, companies: [{id:"fixture-company",name:"Fixture company"}] } };
  if (url.pathname === "/api/maintenance-reports") return { value: { success: true, reports: [{_id:"fixture-reference",companyName:"Fixture company",reportNumber:"MR-1",items:[{unitName:"Fixture vehicle",imei:"FIXTURE-IMEI",oldImei:"OLD-FIXTURE"}]}] } };
  if (url.pathname === "/api/sms/units") {
    if (unitsMode === "error") return fail("Unable to load units from Wialon. Please retry.", 502);
    if (unitsMode === "expired") return fail("Wialon session expired. Sign in again.", 401);
    return { value: { success: true, source: "wialon", integrationAvailable: unitsMode !== "pending", units: unitsMode === "empty" || unitsMode === "pending" ? [] : units }, delay: unitsMode === "slow" ? 500 : 0 };
  }
  if (url.pathname === "/api/contacts/groups") return { value: { success: true, groups: ["Ops & Field", "General"] } };
  if (url.pathname === "/api/contacts") {
    if(contactError===(request.method==="POST"?"add":"load"))return fail("Fixture contacts unavailable",403);
    if (request.method === "POST") { const contact = { _id: "c" + contactSequence++, ...body }; contacts.push(contact); return { value: { success: true, contact } }; }
    return { value: { success: true, contacts: url.searchParams.has("group") ? contacts.filter(row => row.group === url.searchParams.get("group")) : contacts } };
  }
  if (url.pathname.startsWith("/api/contacts/") && request.method === "DELETE") { if(contactError==="delete")return fail("Fixture contact deletion denied",403); contacts = contacts.filter(row => row._id !== url.pathname.split("/").at(-1)); return { value: { success: true } }; }
  if (url.pathname === "/api/sms/send") {
    if(sendMode==="arabic")return fail("غير مصرح بإرسال الرسائل",403);
    if(sendMode==="arabic-result")return {value:{success:true,sent:0,failed:1,results:[{number:"201000000000",success:false,error:"تعذر إرسال الرسالة"}]}};
    if (sendMode === "reject") return fail("WhatsApp is not configured yet. Fixture rejection.");
    if (sendMode === "network") return { abort: true };
    const numbers = body.numbers.split(",");
    const rows = numbers.map((number, index) => ({ number, success: index === 0, ...(index ? { error: "Fixture per-number failure" } : {}) }));
    return { value: { success: true, sent: 1, failed: rows.length - 1, results: rows }, delay: 150 };
  }
  if (url.pathname === "/api/sms/report") return reportError?fail("Fixture report unavailable",502):{ value: reportMode === "empty" ? { ...report, total: 0, totalSent: 0, totalFailed: 0, logs: [] } : report };
  if (url.pathname === "/api/sms/quota-settings") {
    if (request.method === "PUT") { if (quotaError) return fail("renewalDay must be an integer between 1 and 28"); quota = { totalContracted: Number(body.totalContracted), renewalDay: Number(body.renewalDay) }; }
    return { value: { success: true, settings: quota } };
  }
  if (url.pathname === "/api/sms/status") return { value: { success: true, sentToday: 2, usedThisCycle: 75, remainingThisCycle: Math.max(quota.totalContracted - 75, 0), totalContracted: quota.totalContracted, cycle: { start: "2026-10-11", end: "2026-11-11", renewalDay: quota.renewalDay }, lastMessage: statusMode === "empty" ? null : { number: "201000000000", text: "Fixture text <safe>", unitName: "Fixture Alpha", status: "submitted", sentAt: "2026-11-10T10:00:00Z", sentBy: "fixture-admin" } } };
  if (url.pathname === "/api/server-ip") return ipError?fail("Fixture IP unavailable",502):{ value: { success: true, outboundIp: "192.0.2.10" } };
  throw new Error(`Unexpected API contract: ${request.method} ${url.pathname}`);
}
browser.on(event => {
  // EDIT BY NADA: Resumed groups retain the same accepted-dialog fixture installed by the earlier Contacts group in a full run.
  if(startCheck>=10 && event.method==='Page.javascriptDialogOpening') void browser.send('Page.handleJavaScriptDialog',{accept:true},event.sessionId);
  if(event.method==="Page.javascriptDialogOpening" && /\p{Script=Arabic}/u.test(event.params.message)) result.languageFailures.push(event.params.message);
  if (event.method === "Runtime.exceptionThrown") result.errors.push(event.params.exceptionDetails.text);
  if (event.method !== "Fetch.requestPaused") return;
  void (async () => {
    const { request, requestId } = event.params, url = new URL(request.url);
    const send = (method, params) => browser.send(method, { requestId, ...params }, event.sessionId);
    if(request.url==="https://cdnjs.cloudflare.com/ajax/libs/html5-qrcode/2.3.8/html5-qrcode.min.js") { result.mockedReferenceAssets.push(request.url);await send("Fetch.fulfillRequest",{responseCode:200,responseHeaders:[{name:"Content-Type",value:"text/javascript"}],body:Buffer.from("/* EDIT BY NADA: Reference-page scanner asset fixture; scanner is never opened. */").toString("base64")});return; }
    if (url.origin !== origin && !["data:", "about:"].includes(url.protocol)) { result.external.push(request.url); await send("Fetch.failRequest", { errorReason: "BlockedByClient" }); return; }
    if (url.pathname.startsWith("/api/")) {
      blockedApi++;
      const mock = fixture(request);
      result.requests.push({ method: request.method, path: url.pathname, query: url.search, body: request.postData ? JSON.parse(request.postData) : null, status: mock.status || 200 });
      if (mock.delay) await sleep(mock.delay);
      if (mock.abort) { await send("Fetch.failRequest", { errorReason: "ConnectionFailed" }); return; }
      await send("Fetch.fulfillRequest", { responseCode: mock.status || 200, responseHeaders: [{ name: "Content-Type", value: "application/json" }], body: Buffer.from(JSON.stringify(mock.value)).toString("base64") }); return;
    }
    if (url.pathname === "/login.html" || url.pathname === "/wialon-reports.html") { await send("Fetch.fulfillRequest", { responseCode: 200, responseHeaders: [{ name: "Content-Type", value: "text/html" }], body: Buffer.from("<!-- EDIT BY NADA: Test-only legacy navigation destination. --><h1>Legacy destination fixture</h1>").toString("base64") }); return; }
    await send("Fetch.continueRequest", {});
  })().catch(error => { result.errors.push(error.stack); void browser.send("Fetch.failRequest", { requestId: event.params.requestId, errorReason: "BlockedByClient" }, event.sessionId).catch(() => {}); });
});
async function attach() {
  const { targetId } = await browser.send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await browser.send("Target.attachToTarget", { targetId, flatten: true });
  for (const domain of ["Page", "Runtime", "Network"]) await browser.send(`${domain}.enable`, {}, sessionId);
  await browser.send("Network.setBypassServiceWorker", { bypass: true }, sessionId);
  await browser.send("Fetch.enable", { patterns: [{ urlPattern: "*" }] }, sessionId);
  await browser.send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__exports=[];window.open=(url)=>{window.__exports.push(String(url));return null;};` }, sessionId);
  return sessionId;
}
function evaluate(code, session = sid) { return browser.evaluate(session, `(async()=>{const d=document;${code}})()`); }
// EDIT BY NADA: Audit rendered page text/attributes across fixture-driven loading, error, success, permission and tab states.
async function auditEnglish() {
  const state=await evaluate("const root=d.querySelector('.sms-app');if(location.pathname!=='/sms.html'||!root?.querySelector('.operations-hero'))return null;const attrs=Array.from(root.querySelectorAll('[placeholder],[title],[aria-label],[alt]'),n=>['placeholder','title','aria-label','alt'].map(k=>n.getAttribute(k)||'').join(' ')).join(' ');return {arabic:/\\p{Script=Arabic}/u.test(d.title+' '+root.innerText+' '+attrs),lang:root.lang,direction:getComputedStyle(root).direction};");
  if(!state)return; assert.equal(state.arabic,false); assert.equal(state.lang,"en"); assert.equal(state.direction,"ltr"); result.languageAudits++;
}
async function wait(code, session = sid) { for (let attempt = 0; attempt < 160; attempt++) { try { if (await evaluate("return ("+code+");", session)) { if(session===sid)await auditEnglish(); return; } } catch(error) { if(!/Inspected target navigated|Execution context was destroyed|Cannot find context/.test(error.message))throw error; } await sleep(100); } throw new Error("Timeout: " + code); }
async function click(selector) { await evaluate(`d.querySelector(${JSON.stringify(selector)}).click();`); await sleep(40); }
async function fill(selector, value) { await evaluate(`const node=d.querySelector(${JSON.stringify(selector)}),w=node.ownerDocument.defaultView;Object.getOwnPropertyDescriptor(node.tagName==='SELECT'?w.HTMLSelectElement.prototype:node.tagName==='TEXTAREA'?w.HTMLTextAreaElement.prototype:w.HTMLInputElement.prototype,'value').set.call(node,${JSON.stringify(value)});node.dispatchEvent(new w.Event(node.tagName==='SELECT'?'change':'input',{bubbles:true}));`); await sleep(40); }
async function tab(value) { await click(`[data-tab="${value}"]`); }
async function reload() { await browser.send("Page.navigate", { url: origin + "/sms.html" }, sid); await wait("(Boolean(d.querySelector('#send-text'))&&!d.querySelector('.workspace-readonly')?.disabled) || Boolean(d.querySelector('[role=alert]'))"); }
async function shot(name, width) {
  // EDIT BY NADA: Keep the captured target foregrounded after the separate original-page comparison tab.
  await browser.send("Page.bringToFront", {}, sid);
  await browser.send("Emulation.setDeviceMetricsOverride", { width, height: 1000, deviceScaleFactor: 1, mobile: false }, sid); await sleep(250);
  assert.equal(await evaluate("return document.documentElement.scrollWidth>innerWidth;"), false, `${name}: outer overflow`);
  assert.equal(await evaluate("return d.documentElement.scrollWidth>d.defaultView.innerWidth;"), false, `${name}: content overflow`);
  const image = await browser.send("Page.captureScreenshot", { format: "png", fromSurface: true }, sid); fs.writeFileSync(path.join(output, `${name}.png`), Buffer.from(image.data, "base64"));
}
async function check(name, run) { if(++checkIndex<startCheck||checkIndex>stopCheck)return;await run(); result.checks.push(name); console.log("PASS " + name); }
const sends = () => result.requests.filter(row => row.path === "/api/sms/send");
// EDIT BY NADA: Compare the same shared design properties against both approved completed routes at equal viewports.
const designPairs=[
 ["#operations-app","#operations-app",["display","gridTemplateColumns","fontFamily","backgroundColor"]],
 ["#preview-sidebar","#preview-sidebar",["backgroundImage","backgroundColor","padding","borderRadius","boxShadow","width","position"]],
 [".sidebar-page-link[aria-current]",".sidebar-page-link[aria-current]",["color","backgroundImage","backgroundColor","borderColor","borderRadius","boxShadow","fontWeight"]],
 [".operations-content",".operations-content",["backgroundImage","padding"]],
 [".operations-hero",".operations-hero",["backgroundColor","borderColor","borderRadius","padding","boxShadow","flexDirection"]],
 [".operations-hero h1",".operations-hero h1",["color","fontFamily","fontSize","fontWeight","lineHeight"]],
 [".operations-hero a",".operations-hero a",["color","backgroundImage","borderColor","borderRadius","padding","boxShadow"]],
 ["#send-group-picker","#filter-company",["color","backgroundColor","borderColor","borderRadius","padding","minHeight","fontFamily","fontSize"]],
 ["#send-numbers","#filter-search",["color","backgroundColor","borderColor","borderRadius","padding","fontFamily","fontSize"]],
 ["#panel-send",".operation-card",["backgroundImage","borderColor","borderRadius","boxShadow"]],
 [".send-btn",".new-btn",["color","backgroundImage","borderColor","borderRadius","padding","minHeight","fontFamily","fontWeight"]],
];
async function designMetrics(pairs,session,reference,installations=false){
 return evaluate("const pairs="+JSON.stringify(pairs)+";return Object.fromEntries(pairs.map(([sms,ref,keys])=>{const selector="+reference+"?(("+installations+"&&ref==='#filter-company')?'.operations-toolbar select':("+installations+"&&ref==='#filter-search')?'.operations-toolbar input':("+installations+"&&ref==='.new-btn')?'.operations-toolbar button':ref):sms;const node=d.querySelector(selector);if(!node)throw Error('Missing design selector '+selector);const style=getComputedStyle(node);return [sms,Object.fromEntries(keys.map(k=>[k,style[k]]))];}));",session);
}

(async () => {
  try {
    sid = await attach();
    await reload(); await wait("d.querySelector('.sms-transfer')?.dataset.state==='connected'");
    await check("legacy route, active sidebar and desktop/mobile/tablet layouts", async () => {
      assert.equal(await evaluate("return document.querySelector('[aria-current=page]')?.textContent.includes('SMS / WhatsApp');"), true);
      for (const width of [1440, 1024, 768, 390, 360]) await shot(`send-${width}`, width);
      await browser.evaluate(sid, "document.querySelector('#mobile-menu-toggle').click()");
      assert.equal(await browser.evaluate(sid, "document.querySelector('#mobile-menu-toggle').getAttribute('aria-expanded')"), "true");
      await browser.evaluate(sid, "document.querySelector('#mobile-menu-toggle').click()");
    });
    await check("white/green shared shell, typography, fields, buttons and cards match Installations and Maintenance Report", async () => {
      originalSid=await attach(); maintenanceSid=await attach();
      for(const [session,route] of [[originalSid,"/installations.html"],[maintenanceSid,"/maintenance-report.html"]]){
        await browser.send("Page.navigate",{url:origin+route},session);await wait("Boolean(d.querySelector('.operation-card'))",session);
        for(const width of [1440,768,390]){
          await shot("send-"+width,width);
          await browser.send("Page.bringToFront",{},session);
          await browser.send("Emulation.setDeviceMetricsOverride",{width,height:1000,deviceScaleFactor:1,mobile:false},session);
          await evaluate("await d.fonts.ready;",session);await sleep(200);
          const migrated=await designMetrics(designPairs,sid,false),reference=await designMetrics(designPairs,session,true,session===originalSid);
          result.comparisons.push({route,width,migrated,reference,equal:JSON.stringify(migrated)===JSON.stringify(reference)});
          const image=await browser.send("Page.captureScreenshot",{format:"png",fromSurface:true},session);fs.writeFileSync(path.join(output,(session===originalSid?"installations-":"maintenance-report-")+width+".png"),Buffer.from(image.data,"base64"));
          // EDIT BY NADA: Long SMS content has a native scrollbar; compare grid structure and fixed sidebar width, allowing its fluid content track to lose that gutter.
          for(const values of [migrated,reference]) values['#operations-app'].gridTemplateColumns=values['#operations-app'].gridTemplateColumns.split(' ').map((track,index,tracks)=>tracks.length>1&&index===0?track:'1fr').join(' ');
          assert.deepEqual(migrated,reference);
          assert.equal(await evaluate("return Boolean(d.querySelector('iframe,link[href*=sms-original]'));"),false);
        }
      }
      await browser.send("Page.bringToFront",{},sid);
    });
    await check("validation, explicit Move, search/filter persistence, removal, clear and scroll stability", async () => {
      await click(".send-btn"); await wait("d.querySelector('#send-result').textContent.includes('both numbers')"); assert.equal(sends().length, 0);
      await fill("#send-text", "Test-only message"); await click('[data-transfer-id="1"][data-pane="available"]');
      await click(".send-btn"); assert.equal(sends().length, 0);
      await fill('[data-search="available"]', "Other fixture"); await fill("[data-status]", "online");
      assert.equal(await evaluate("return d.querySelector('[data-marked=available]').textContent;"), "1 marked");
      await click("[data-move]"); assert.equal(await evaluate("return d.querySelector('[data-count=selected]').textContent;"), "1");
      await fill('[data-search="available"]', ""); await fill("[data-status]", "offline");
      await evaluate("d.querySelector('[data-list=available]').scrollTop=150;");
      await click('[data-transfer-id="10"][data-pane="available"]');
      assert.equal(await evaluate("return d.querySelector('[data-list=available]').scrollTop;"), 150);
      await click("[data-all=available]"); await click("[data-move]");
      await fill('[data-search="selected"]', "Missing SIM"); await click("[data-all=selected]"); await click("[data-remove]");
      assert.equal(await evaluate("return Boolean(d.querySelector('[data-transfer-id=\"3\"][data-pane=selected]'));"), false);
      await fill('[data-search="selected"]', ""); await click("[data-clear]");
      assert.equal(await evaluate("return d.querySelector('[data-count=selected]').textContent;"), "0");
      await fill("[data-status]", "all"); await click('[data-transfer-id="3"][data-pane="available"]'); await click("[data-move]");
      await click(".send-btn"); await wait("d.querySelector('#send-result').textContent.includes('valid SIM')"); assert.equal(sends().length, 0); await click("[data-clear]");
      await fill("#send-numbers", "bad-number"); await click(".send-btn"); await wait("d.querySelector('#send-result').textContent.includes('additional phone')"); assert.equal(sends().length, 0);
    });
    await check("isolated SMS partial result, deduplication, exact single-unit association and duplicate-submit guard", async () => {
      await click('[data-transfer-id="1"][data-pane="available"]'); await click("[data-move]"); await fill("#send-numbers", "+201000000000;201100000000");
      const before = sends().length; await evaluate("d.querySelector('.send-btn').click();d.querySelector('.send-btn').click();"); await wait("d.querySelector('#send-result').textContent.includes('1 sent, 1 failed')");
      assert.equal(sends().length, before + 1); assert.deepEqual(sends().at(-1).body, { numbers: "201000000000,201100000000", text: "Test-only message", unitId: "1", unitName: "Fixture Alpha", channel: "sms" });
      assert.equal(await evaluate("return d.querySelector('#send-result').textContent.includes('Fixture per-number failure');"), true);
    });
    await check("fixed SMS channel, unconfigured provider and network errors never fabricate success", async () => {
      assert.equal(await evaluate("return d.querySelector('#send-channel').tagName;"), "OUTPUT"); assert.equal(await evaluate("return d.querySelector('#send-channel').textContent;"), "SMS"); sendMode = "reject"; await click(".send-btn"); await wait("d.querySelector('#send-result').textContent.includes('not configured')");
      assert.equal(sends().at(-1).body.channel, "sms"); assert.equal(await evaluate("return Boolean(d.querySelector('#send-result .result-ok'));"), false);
      sendMode = "partial"; await click(".send-btn"); await wait("Boolean(d.querySelector('#send-result .result-ok'))");
      sendMode = "network"; await click(".send-btn"); await wait("Boolean(d.querySelector('#send-result .result-fail'))"); assert.equal(await evaluate("return Boolean(d.querySelector('#send-result .result-ok'));"), false); sendMode = "partial";
    });
    await check("group loading preserves selected units; contact creation and confirmed/cancelled deletion", async () => {
      await fill("#send-group-picker", "Ops & Field"); await wait("d.querySelector('#send-numbers').value==='201100000000'"); assert.equal(await evaluate("return d.querySelector('[data-count=selected]').textContent;"), "1");
      await tab("contacts"); await wait("d.querySelectorAll('#contacts-body tr').length===1");
      await fill("#contact-name", "New fixture"); await fill("#contact-phone", "201200000000"); await fill("#contact-group", "");
      await click(".contact-form button"); await wait("d.querySelectorAll('#contacts-body tr').length===2");
      assert.equal(result.requests.filter(row => row.method === "POST" && row.path === "/api/contacts").at(-1).body.group, "General");
      assert.equal(await evaluate("return d.querySelector('#contact-name').value;"), "");
      await browser.send("Page.handleJavaScriptDialog", { accept: false }, sid).catch(() => {});
      // EDIT BY NADA: Dialogs belong to the outer React realm; cancel and accept via the actual browser dialog event.
      let acceptDialog = false;
      const dialogs = event => { if (event.method === "Page.javascriptDialogOpening" && event.sessionId === sid) void browser.send("Page.handleJavaScriptDialog", { accept: acceptDialog }, sid); };
      browser.on(dialogs);
      await click("#contacts-body .danger-btn"); assert.equal(contacts.length, 2);
      acceptDialog = true; await click("#contacts-body .danger-btn"); await wait("d.querySelectorAll('#contacts-body tr').length===1");
      for (const width of [1440, 390]) await shot(`contacts-${width}`, width);
    });
    await check("reports: filters, date precedence, clear day, empty state and all EN/AR export actions", async () => {
      await tab("report"); await wait("d.querySelectorAll('#report-body tr').length===2");
      await fill("#report-date", "2026-11-10"); await fill("#report-month", "2026-10"); await fill("#report-channel", "whatsapp"); await fill("#report-source", "alert"); await click(".report-controls button");
      await wait("d.querySelector('#report-total').textContent==='2'");
      assert.equal(result.requests.filter(row => row.path === "/api/sms/report").at(-1).query, "?date=2026-11-10&channel=whatsapp&source=alert");
      for (let index = 1; index <= 6; index++) await click(`.report-export-row button:nth-of-type(${index})`);
      const exports = await browser.evaluate(sid, "window.__exports"); assert.equal(exports.length, 6);
      assert.ok(exports[0].endsWith("format=xlsx&lang=en&download=1")); assert.ok(exports[1].endsWith("format=xlsx&lang=ar&download=1"));
      assert.ok(exports[2].endsWith("format=pdf&lang=en")); assert.ok(exports[3].endsWith("format=pdf&lang=ar")); assert.ok(exports[4].endsWith("format=pdf&lang=en&download=1")); assert.ok(exports[5].endsWith("format=pdf&lang=ar&download=1"));
      await click(".report-controls .secondary-btn"); assert.equal(result.requests.filter(row => row.path === "/api/sms/report").at(-1).query, "?month=2026-10&channel=whatsapp&source=alert");
      for (const width of [1440, 768, 390]) {
        await shot(`report-${width}`, width);
        assert.equal(await evaluate("const buttons=Array.from(d.querySelectorAll('.report-controls button'),n=>n.getBoundingClientRect());const [a,b]=buttons;return a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;"),false,"Filter and Clear day must never overlap");
      }
      reportMode = "empty"; await click(".report-controls button"); await wait("d.querySelector('#report-empty').style.display==='block'"); reportMode = "data";
    });
    await check("quota: server values, gauge, last message, IP, admin save and server validation", async () => {
      await tab("quota"); await wait("d.querySelector('#quota-pct').textContent==='75%'");
      assert.equal(await evaluate("return d.querySelector('#server-ip').textContent;"), "192.0.2.10"); assert.equal(await evaluate("return d.querySelector('#status-last').textContent.includes('Fixture text <safe>');"), true);
      for (const width of [1440, 768, 390]) await shot(`quota-${width}`, width);
      await fill("#quota-total", "200"); await fill("#quota-renewal-day", "12"); await click("#quota-save-btn"); await wait("d.querySelector('#quota-pct').textContent==='38%'");
      assert.deepEqual(result.requests.filter(row => row.method === "PUT").at(-1).body, { totalContracted: "200", renewalDay: "12" });
      quotaError = true; await fill("#quota-renewal-day", "29"); await click("#quota-save-btn"); await wait("d.querySelector('#panel-quota').textContent.includes('between 1 and 28')"); quotaError = false;
      statusMode = "empty"; await tab("send"); await tab("quota"); await wait("d.querySelector('#status-last').textContent==='No messages sent yet.'");
    });
    await check("refresh loading, unavailable integration, empty units, failure and expired-session states", async () => {
      await tab("send"); unitsMode = "slow"; await click(".sms-live-toolbar button"); await wait("d.querySelector('.sms-transfer').dataset.state==='loading'"); await click(".send-btn"); await wait("d.querySelector('#send-result').textContent.includes('Wait for Wialon')"); await wait("d.querySelector('.sms-transfer').dataset.state==='connected'");
      for (const [mode, phase, text] of [["pending", "pending", "Waiting for Wialon"], ["empty", "connected", "No more available units."], ["error", "error", "Unable to load units"], ["expired", "error", "session expired"]]) {
        unitsMode = mode; await click(".sms-live-toolbar button"); await wait(`d.querySelector('.sms-transfer').dataset.state==='${phase}' && d.querySelector('.sms-transfer').textContent.includes(${JSON.stringify(text)})`); assert.equal(await evaluate("return d.querySelector('[data-count=selected]').textContent;"), "0");
      }
      unitsMode = "connected";
    });
    await check("customer permissions: SMS is fixed and report hidden; status-only and quota-only request boundaries", async () => {
      user = { displayName: "Fixture customer", role: "customer", permissions: { sms: true, status: true } }; const before = result.requests.length; await reload(); await wait("d.querySelector('.sms-transfer')?.dataset.state==='connected'");
      assert.equal(await evaluate("return Boolean(d.querySelector('#send-channel option[value=whatsapp]'));"), false); assert.equal(await evaluate("return Boolean(d.querySelector('[data-tab=report]'));"), false);
      await tab("quota"); await wait("Boolean(d.querySelector('#status-cycle-range').textContent)"); assert.equal(await evaluate("return Boolean(d.querySelector('.quota-settings-card'));"), false);
      assert.equal(result.requests.slice(before).some(row => row.path === "/api/sms/quota-settings"), false);
      user.permissions = { sms: true, quota: true, whatsapp: true }; const start = result.requests.length; await reload(); await wait("d.querySelector('#send-channel')?.textContent==='SMS'"); await tab("quota"); await wait("d.querySelector('#quota-total')?.value==='200'");
      assert.equal(await evaluate("return d.querySelector('#quota-total').disabled && !d.querySelector('#quota-save-btn') && !d.querySelector('.quota-overview-card');"), true);
      assert.equal(result.requests.slice(start).some(row => ["/api/sms/status", "/api/server-ip"].includes(row.path)), false);
      user.permissions = {}; const deniedStart = result.requests.length; await reload(); await wait("d.querySelector('[role=alert]')?.textContent.includes('permission')"); assert.equal(result.requests.slice(deniedStart).some(row => row.path !== "/api/me"), false);
      sessionError = true; await reload(); await wait("d.querySelector('[role=alert]')?.textContent.includes('session')"); sessionError = false;
    });
    await check("sidebar/header navigation, session retry and logout contracts", async () => {
      // EDIT BY NADA: This group owns its expired-session fixture so it can resume independently.
      sessionError=true;await reload();await wait("Boolean(d.querySelector('[role=alert] button'))");sessionError=false;
      user = { displayName: "Fixture Admin", role: "admin", permissions: {} }; await click("[role=alert] button"); await wait("Boolean(d.querySelector('#send-text'))&&!d.querySelector('.workspace-readonly').disabled");
      await browser.evaluate(sid, "[...document.querySelectorAll('.sidebar-page-link')].find(n=>n.textContent.trim()==='Dashboard').click()");
      await wait("document.querySelector('h1')?.textContent==='Dashboard'");
      // EDIT BY NADA: Wait for the destination's session/data hydration before clicking its React navigation controls.
      await wait("document.querySelector('.operations-stats strong')?.textContent==='0'");
      await browser.evaluate(sid, "[...document.querySelectorAll('.sidebar-page-link')].find(n=>n.textContent.trim()==='SMS / WhatsApp').click()"); await wait("Boolean(d.querySelector('#send-text'))&&!d.querySelector('.workspace-readonly').disabled");
      await click("#wialon-reports-btn"); await wait("location.pathname==='/wialon-reports.html'"); await reload(); await wait("Boolean(d.querySelector('#maintenance-btn'))");
      await click("#maintenance-btn"); await wait("document.querySelector('h1')?.textContent==='Maintenance Requests'");
      await wait("Boolean(document.querySelector('.operations-toolbar button'))&&!document.querySelector('.operations-toolbar button').disabled");
      await browser.evaluate(sid, "[...document.querySelectorAll('.sidebar-page-link')].find(n=>n.textContent.trim()==='SMS / WhatsApp').click()"); await wait("Boolean(d.querySelector('#send-text'))&&!d.querySelector('.workspace-readonly').disabled");
      await click(".sms-summary-link"); await wait("document.querySelector('h1')?.textContent==='Dashboard'"); await reload(); await wait("Boolean(d.querySelector('.logout-btn'))");
      await click(".logout-btn"); await wait("location.pathname==='/login.html'"); assert.equal(result.requests.filter(row => row.path === "/api/logout").at(-1).method, "POST");
      await reload(); await wait("Boolean(d.querySelector('#send-text'))&&!d.querySelector('.workspace-readonly').disabled"); await browser.evaluate(sid, "document.querySelector('#preview-logout').click()"); await wait("location.pathname==='/login.html'");
    });
    await check("English send failures, zero successful deliveries and tab focus preserve truthful response states",async()=>{
      await reload();await wait("d.querySelector('.sms-transfer')?.dataset.state==='connected'");
      await fill("#send-numbers","201000000000");await fill("#send-text","Isolated fixture only");sendMode="arabic";
      await click(".send-btn");await wait("d.querySelector('#send-result').textContent.includes('The messaging service could not complete this request.')");
      assert.equal(await evaluate("return Boolean(d.querySelector('#send-result .result-ok'));"),false);
      sendMode="arabic-result";await click(".send-btn");await wait("d.querySelector('#send-result').textContent.includes('0 sent, 1 failed')");
      assert.equal(await evaluate("return Boolean(d.querySelector('#send-result .result-ok'));"),false);sendMode="partial";
      await tab("contacts");assert.equal(await evaluate("return d.querySelector('[data-tab=contacts]').getAttribute('aria-selected');"),"true");
      await evaluate("d.querySelector('#contact-name').focus();");assert.equal(await evaluate("return getComputedStyle(d.activeElement).outlineColor;"),"rgb(145, 174, 125)");
    });
    await check("contact/report/IP failures remain visible and retryable; required contact validation remains intact",async()=>{
      await click(".contact-form button");
      contactError="load";await tab("send");await tab("contacts");await wait("d.querySelector('#panel-contacts [role=alert]')?.textContent.includes('Fixture contacts unavailable')");
      contactError="add";await fill("#contact-name","Fixture retry");await fill("#contact-phone","201200000000");const before=contacts.length;
      await click(".contact-form button");await wait("Boolean(d.querySelector('#panel-contacts [role=alert]'))");assert.equal(contacts.length,before);assert.equal(await evaluate("return d.querySelector('#contact-name').value;"),"Fixture retry");
      contactError="";await click(".contact-form button");await wait(`d.querySelectorAll('#contacts-body tr').length===${before+1}`);
      contactError="delete";await click("#contacts-body .danger-btn");await wait("d.querySelector('#panel-contacts').textContent.includes('Fixture contact deletion denied')");assert.equal(contacts.length,before+1);
      contactError="";await click("#contacts-body .danger-btn");await wait(`d.querySelectorAll('#contacts-body tr').length===${before}`);
      reportError=true;await tab("report");await wait("d.querySelector('#panel-report').textContent.includes('Fixture report unavailable')");
      reportError=false;await click(".report-controls button");await wait("d.querySelectorAll('#report-body tr').length===2");
      ipError=true;await tab("quota");await wait("d.querySelector('#server-ip').textContent==='Could not detect'");ipError=false;
    });
    await check("browser printing retains report-only content and the new table palette",async()=>{
      await tab("report");await wait("d.querySelectorAll('#report-body tr').length===2");
      await browser.send("Emulation.setEmulatedMedia",{media:"print"},sid);
      assert.deepEqual(await evaluate("return ['#preview-sidebar','.operations-hero','.tabs','#panel-send','#panel-report'].map(s=>getComputedStyle(d.querySelector(s)).display);"),["none","none","none","none","block"]);
      assert.equal(await evaluate("return getComputedStyle(d.querySelector('#panel-report th')).backgroundColor;"),"rgb(230, 239, 220)");
      await browser.send("Emulation.setEmulatedMedia",{media:"screen"},sid);await auditEnglish();
    });
    await check("unconfigured session 404 stays an English messaging failure with retry and no authenticated data",async()=>{
      sessionError=404;const before=result.requests.length;await reload();
      await wait("d.querySelector('[role=alert]')?.textContent.includes('Messaging is temporarily unavailable. Please retry.')");
      assert.equal(result.requests.slice(before).some(row=>row.path!=="/api/me"),false);
      // EDIT BY NADA: The readonly structure remains visible after session failure, without enabling sends or protected reads.
      assert.equal(await evaluate("return Boolean(d.querySelector('#send-text'))&&d.querySelector('.send-btn').matches(':disabled');"),true);
      sessionError=false;await click("[role=alert] button");await wait("d.querySelector('.sms-transfer')?.dataset.state==='connected'");
    });
    assert.deepEqual(result.languageFailures,[]);
    assert.equal(blockedApi, result.requests.length); assert.deepEqual(result.errors, []); assert.deepEqual(result.external, []);
    result.apiRequestsIntercepted = blockedApi; result.realMessagesSent = 0;
  } catch (error) { result.failure = error.stack; result.browserStderr = browser.stderr; if (sid) result.failurePage = await browser.evaluate(sid, "({url:location.href,text:document.body.innerText.slice(0,500)})").catch(() => null); process.exitCode = 1; }
  finally { await browser.close(); fs.writeFileSync(path.join(output, "results.json"), JSON.stringify(result, null, 2)); console.log(JSON.stringify({ ...result, comparisons: `${result.comparisons.length} modern workspace comparisons`, requests: `${result.requests.length} intercepted API requests` }, null, 2)); }
})();
