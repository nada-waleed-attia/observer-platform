// EDIT BY NADA: Compare real production markup with React using intercepted APIs and test-only data; no backend/provider is run.
/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const { BrowserPipe } = require("./helpers/sms-cdp-pipe.cjs");
const origin = "http://127.0.0.1:3001", output = path.resolve(__dirname, "../.next/diagnostics", `unit-detail-${Date.now()}`);
fs.mkdirSync(output, { recursive: true });
const browser = new BrowserPipe(path.join(output, "profile"));
const result = { output, checks: [], api: [], external: [], errors: [], comparisons: [], downloads: [], links: [] };
let sid, baselineSid, user = { role: "admin", displayName: "Fixture admin", permissions: {} }, sessionMode = "ok", unitMode = "ok", holdPath = "", release;
let gate = null, linkId = 17;
let unit = { name: "Fixture vehicle", accountGroup: "Fixture fleet", status: "Offline", isOffline: true, lastMessageTime: "10/11/2026 14:00:00", offlineDays: 2, location: "30.000,31.000", batteryVolts: 0, deviceBatteryVolts: 3.7, batterySource: "Fixture sensor", batteryStatus: "zero", hasMileage: true, hasFuel: false };
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const count = prefix => result.api.filter(row => row.path.startsWith(prefix)).length;
function fixture(request) {
  const url = new URL(request.url);
  if (url.pathname === "/api/me") {
    if (sessionMode === "network") return { abort: true };
    if (sessionMode === "malformed") return { raw: "not JSON" };
    if (sessionMode !== "ok") return { status: Number(sessionMode), value: { success: false, error: "Fixture session unavailable" } };
    return { value: { success: true, user } };
  }
  if (url.pathname.startsWith("/api/units/")) {
    assert.equal(request.method, "GET"); assert.equal(request.postData, undefined);
    if (unitMode === "network") return { abort: true };
    if (unitMode === "malformed") return { raw: "<html>Unavailable</html>" };
    if (unitMode === "empty") return { value: { success: true, unit: null } };
    if (unitMode === "fallback") return { value: { success: false } };
    if (unitMode !== "ok") return { status: Number(unitMode), value: { success: false, error: unitMode === "404" ? "Unit not found or you do not have access to it" : "Fixture detail unavailable" } };
    return { value: { success: true, unit } };
  }
  if (url.pathname.startsWith("/api/reports/export-unit/")) {
    assert.equal(request.method, "GET"); assert.equal(url.search, "");
    return { raw: "EDIT BY NADA: Isolated download fixture, not a generated production workbook.", type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", disposition: 'attachment; filename="unit-fixture.xlsx"' };
  }
  if (url.pathname === "/api/dashboard") return { value: { success: true, units: [{ id: linkId, ...unit }], counters: { totalUnits: 1, onlineUnits: unit.isOffline ? 0 : 1, offlineUnits: unit.isOffline ? 1 : 0 } } };
  if (url.pathname === "/api/maintenance/") return { value: { success: true, requests: [] } };
  if (url.pathname === "/api/reports/view") return { raw: '<table><thead><tr><th>Unit Name</th><th>Status</th></tr></thead><tbody><tr><td>Fixture vehicle</td><td>Offline</td></tr></tbody></table>', type: "text/html" };
  throw new Error("Unexpected API contract: " + request.method + " " + url.pathname);
}
browser.on(event => {
  if (event.method === "Runtime.exceptionThrown") result.errors.push(event.params.exceptionDetails.text);
  if (event.method === "Browser.downloadWillBegin") result.downloads.push({ url: event.params.url, filename: event.params.suggestedFilename });
  if (event.method !== "Fetch.requestPaused") return;
  void (async () => {
    const { request, requestId } = event.params, url = new URL(request.url);
    const send = (method, params) => browser.send(method, { requestId, ...params }, event.sessionId);
    if (url.origin !== origin) { result.external.push(request.url); await send("Fetch.failRequest", { errorReason: "BlockedByClient" }); return; }
    if (url.pathname.startsWith("/api/")) {
      result.api.push({ path: url.pathname, method: request.method, query: url.search, session: event.sessionId === sid ? "migrated" : "original" });
      const response = fixture(request);
      if (event.sessionId === sid && gate && (url.pathname === holdPath || url.pathname.startsWith(holdPath + "/"))) await gate;
      if (response.abort) { await send("Fetch.failRequest", { errorReason: "ConnectionFailed" }); return; }
      const headers = [{ name: "Content-Type", value: response.type || (response.raw ? "text/html" : "application/json") }];
      if (response.disposition) headers.push({ name: "Content-Disposition", value: response.disposition });
      await send("Fetch.fulfillRequest", { responseCode: response.status || 200, responseHeaders: headers, body: Buffer.from(response.raw || JSON.stringify(response.value)).toString("base64") }); return;
    }
    if (url.pathname === "/__unit_original__") {
      await send("Fetch.fulfillRequest", { responseCode: 200, responseHeaders: [{ name: "Content-Type", value: "text/html" }], body: fs.readFileSync(path.resolve(__dirname, "../../public/unit.html")).toString("base64") }); return;
    }
    // EDIT BY NADA: The referenced production logo is absent. Preserve its 404 in both documents without substituting another asset.
    if (url.pathname === "/assets/logo-icon.jpg") { await send("Fetch.fulfillRequest", { responseCode: 404, body: "" }); return; }
    await send("Fetch.continueRequest", {});
  })().catch(error => { result.errors.push(error.message); void browser.send("Fetch.failRequest", { requestId: event.params.requestId, errorReason: "BlockedByClient" }, event.sessionId).catch(() => {}); });
});
async function attach() {
  const { targetId } = await browser.send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await browser.send("Target.attachToTarget", { targetId, flatten: true });
  for (const domain of ["Page", "Runtime", "Network"]) await browser.send(`${domain}.enable`, {}, sessionId);
  await browser.send("Fetch.enable", { patterns: [{ urlPattern: "*" }] }, sessionId);
  return sessionId;
}
const documentSetup = "const docs=[];const visit=doc=>{docs.push(doc);for(const frame of doc.querySelectorAll('iframe')){try{if(frame.contentDocument)visit(frame.contentDocument);}catch{}}};visit(document);const d=docs.find(doc=>doc.querySelector('#u-name'))||docs.find(doc=>doc.querySelector('[data-report=all]'))||document;";
const evaluate = (code, session = sid) => browser.evaluate(session, `(async()=>{${documentSetup}${code}})()`);
async function wait(code, session = sid) { for (let attempt = 0; attempt < 160; attempt++) { if (await evaluate(`return (${code});`, session)) return; await sleep(80); } throw new Error("Timeout: " + code); }
async function click(selector) { await evaluate(`d.querySelector(${JSON.stringify(selector)}).click();`); await sleep(40); }
async function navigate(search = "?id=17", session = sid) { await browser.send("Page.navigate", { url: origin + (session === sid ? "/unit.html" : "/__unit_original__") + search }, session); await wait("Boolean(d.querySelector('#loading'))", session); }
async function ready(session = sid) { await wait("d.querySelector('#content')?.style.display==='block'", session); }
function hold(prefix) { holdPath = prefix; gate = new Promise(resolve => { release = resolve; }); }
function resume() { release?.(); release = null; gate = null; holdPath = ""; }
const fields = ["u-name", "u-account", "u-status-badge", "u-lastmsg", "u-offlinedays", "u-location", "u-battery", "u-devbattery", "u-battsource", "u-mileage", "u-fuel"];
const values = "return Object.fromEntries(" + JSON.stringify(fields) + ".map(id=>[id,d.getElementById(id).textContent]));";
const metrics = "const css=(selector,props)=>{const node=d.querySelector(selector),s=d.defaultView.getComputedStyle(node),r=node.getBoundingClientRect();return {style:Object.fromEntries(props.map(p=>[p,s[p]])),rect:[r.x,r.y,r.width,r.height].map(n=>Math.round(n*100)/100)};};return {body:css('body',['fontFamily','color','backgroundImage']),page:css('.page',['width','padding']),header:css('.header',['padding','borderRadius','gap','backgroundImage']),buttons:css('.header-buttons',['flexDirection','gap']),hero:css('.unit-title',['padding','backgroundImage']),grid:css('.grid',['gridTemplateColumns','gap']),card:css('.field-card',['padding','minHeight','backgroundImage']),source:css('#u-battsource',['fontSize']),error:css('#error-box',['padding','margin','display'])};";
async function shot(name, session = sid) { await browser.send("Page.bringToFront", {}, session); await sleep(150); const screenshot = await browser.send("Page.captureScreenshot", { format: "png", fromSurface: true }, session); fs.writeFileSync(path.join(output, name + ".png"), Buffer.from(screenshot.data, "base64")); }
async function check(name, run) { await run(); result.checks.push(name); console.log("PASS " + name); }

(async () => {
  try {
    await browser.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: path.join(output, "downloads"), eventsEnabled: true });
    sid = await attach(); baselineSid = await attach();
    await check("loaded production values and desktop/mobile geometry match the unchanged original", async () => {
      await navigate(); await ready(); await navigate("?id=17", baselineSid); await ready(baselineSid);
      assert.deepEqual(await evaluate(values), await evaluate(values, baselineSid));
      assert.equal(await evaluate("return d.querySelectorAll('.grid>.field-card').length;"), 9);
      for (const [width, height] of [[1440, 1000], [1024, 900], [768, 900], [390, 844], [360, 740]]) {
        for (const session of [sid, baselineSid]) { await browser.send("Page.bringToFront", {}, session); await browser.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false }, session); await evaluate("d.defaultView.scrollTo(0,0);await d.fonts.ready;", session); }
        await sleep(150); const migrated = await evaluate(metrics), original = await evaluate(metrics, baselineSid);
        result.comparisons.push({ width, height, equal: JSON.stringify(migrated) === JSON.stringify(original), migrated, original }); assert.deepEqual(migrated, original);
        assert.equal(await evaluate("return d.documentElement.scrollWidth>d.defaultView.innerWidth;"), false);
        await shot(`loaded-${width}`); await shot(`original-${width}`, baselineSid);
      }
    });
    await check("raw empty/null fields, source fallback, online status and sensor flags retain production rendering", async () => {
      const original = unit;
      unit = { name: "", accountGroup: null, status: "Online", isOffline: false, lastMessageTime: "No Data", offlineDays: "N/A", location: null, batteryVolts: null, deviceBatteryVolts: "", batterySource: "", batteryStatus: "normal", hasMileage: false, hasFuel: true };
      await navigate(); await ready(); await navigate("?id=17", baselineSid); await ready(baselineSid);
      assert.deepEqual(await evaluate(values), await evaluate(values, baselineSid));
      assert.equal(await evaluate("return d.querySelector('#u-status-badge').classList.contains('online') && !d.querySelector('#u-battery-card').classList.contains('batt-zero');"), true);
      // EDIT BY NADA: Check all direct innerText fields against the production renderer for null and missing values, separately from voltage templates.
      for (const fields of [{ name: null, accountGroup: null, status: null, lastMessageTime: null, offlineDays: null, location: null, batteryVolts: null, deviceBatteryVolts: null }, {}]) {
        unit = fields; await navigate(); await ready(); await navigate("?id=17", baselineSid); await ready(baselineSid);
        assert.deepEqual(await evaluate(values), await evaluate(values, baselineSid));
      }
      unit = original;
    });
    await check("loading spans authentication and detail requests; content stays hidden and initialization is not duplicated", async () => {
      hold("/api/me"); const before = count("/api/units/"); await navigate();
      assert.equal(await evaluate("return d.querySelector('#loading').style.display!=='none' && d.querySelector('#content').style.display==='none';"), true); assert.equal(count("/api/units/"), before);
      resume(); await ready(); assert.equal(count("/api/units/"), before + 1);
      hold("/api/units"); await navigate(); await wait("d.querySelector('#loading').style.display!=='none'"); await shot("loading-mobile"); resume(); await ready();
    });
    await check("missing/empty/duplicate ids and exact encoded values follow URLSearchParams without coercion", async () => {
      for (const search of ["", "?id=", "?id=&id=17", "?unitId=17#id=17"]) { const before = count("/api/units/"); await navigate(search); await wait("d.querySelector('#error-box').textContent==='No unit id provided in URL (?id=...)'"); assert.equal(count("/api/units/"), before); const exports = count("/api/reports/export-unit/"); await click(".excel-btn"); assert.equal(count("/api/reports/export-unit/"), exports); }
      for (const id of ["00017", "0", "unit / & +?% وحدة"]) { await navigate("?other=value&id=" + encodeURIComponent(id) + "&id=99#id=123"); await ready(); assert.equal(result.api.filter(row => row.path.startsWith("/api/units/")).at(-1).path, "/api/units/" + encodeURIComponent(id)); }
    });
    await check("not found, forbidden, server errors, empty responses and malformed/network failures hide protected content", async () => {
      for (const [mode, expected] of [["404", "Unit not found or you do not have access to it"], ["403", "Fixture detail unavailable"], ["500", "Fixture detail unavailable"], ["fallback", "Failed to load unit"], ["empty", "Error loading unit data"], ["malformed", "Error loading unit data"], ["network", "Error loading unit data"]]) {
        unitMode = mode; await navigate(); await wait(`d.querySelector('#error-box').textContent===${JSON.stringify(expected)}`); assert.equal(await evaluate("return d.querySelector('#content').style.display==='none' && d.querySelector('#loading').style.display==='none';"), true);
      }
      await shot("detail-error-mobile"); unitMode = "ok";
    });
    await check("session failures and detail 401 redirect to login; customers without units permission redirect to dashboard", async () => {
      for (const status of ["401", "403", "500"]) { sessionMode = status; const before = count("/api/units/"); await browser.send("Page.navigate", { url: origin + "/unit.html?id=17" }, sid); await wait("location.pathname==='/login.html'"); assert.equal(count("/api/units/"), before); }
      for (const mode of ["network", "malformed"]) { sessionMode = mode; await navigate(); await wait("d.querySelector('#error-box').textContent==='Error loading unit data'"); }
      sessionMode = "ok"; unitMode = "401"; await browser.send("Page.navigate", { url: origin + "/unit.html?id=17" }, sid); await wait("location.pathname==='/login.html'"); unitMode = "ok";
      user = { role: "customer", displayName: "Fixture customer", permissions: { dashboard: true, units: false } }; const before = count("/api/units/"); await browser.send("Page.navigate", { url: origin + "/unit.html?id=17" }, sid); await wait("location.pathname==='/index.html' && document.querySelector('.operations-stats strong')?.textContent==='1'"); assert.equal(count("/api/units/"), before);
      user.permissions.units = true; await navigate(); await ready(); user = { role: "admin", displayName: "Fixture admin", permissions: {} };
    });
    await check("Excel initiates the original native attachment GET using the query id, including during error states", async () => {
      const id = "00017"; await navigate("?id=" + id); await ready(); const before = count("/api/reports/export-unit/"); await click(".excel-btn");
      await wait(`location.pathname==='/unit.html'`); for (let i = 0; i < 50 && result.downloads.length === 0; i++) await sleep(80);
      assert.equal(count("/api/reports/export-unit/"), before + 1); assert.ok(result.downloads.some(row => row.url.endsWith("/api/reports/export-unit/00017") && row.filename === "unit-fixture.xlsx"));
      unitMode = "404"; await navigate(); await wait("Boolean(d.querySelector('#error-box').textContent)"); const failedBefore = count("/api/reports/export-unit/"); await click(".excel-btn"); for (let i = 0; i < 40 && count("/api/reports/export-unit/") === failedBefore; i++) await sleep(80); assert.equal(count("/api/reports/export-unit/"), failedBefore + 1); unitMode = "ok";
    });
    await check("Back to Units and existing All Units mouse/keyboard links preserve exact IDs", async () => {
      await navigate(); await ready(); await click(".back-btn"); await wait("Boolean(document.querySelector('.units-table-wrap tbody tr[tabindex]'))");
      await browser.evaluate(sid, "document.querySelector('.units-table-wrap tbody tr[tabindex]').click()"); await ready(); assert.equal(await evaluate("return d.defaultView.parent.location.search;"), "?id=17"); result.links.push({ source: "All Units click", id: "17" });
      linkId = "unit / & +?% وحدة"; await browser.send("Page.navigate", { url: origin + "/units.html" }, sid); await wait("Boolean(document.querySelector('.units-table-wrap tbody tr[tabindex]'))");
      await browser.evaluate(sid, "document.querySelector('.units-table-wrap tbody tr[tabindex]').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))"); await ready();
      assert.equal(result.api.filter(row => row.path.startsWith("/api/units/")).at(-1).path, "/api/units/" + encodeURIComponent(linkId)); result.links.push({ source: "All Units keyboard", id: linkId }); linkId = 17;
    });
    await check("Observer Reports and operational report links open the original unit id without shared changes", async () => {
      await browser.send("Page.navigate", { url: origin + "/observer-reports.html" }, sid); await wait("Boolean(d.querySelector('[data-report=all] .btn-view:not(:disabled)'))"); await click('[data-report="all"] .btn-view');
      await wait("Boolean(document.querySelector('#report-content a[href^=\"/unit.html?id=\"]'))"); const href = await browser.evaluate(sid, "document.querySelector('#report-content a[href^=\"/unit.html?id=\"]').getAttribute('href')"); assert.equal(href, "/unit.html?id=17");
      await browser.evaluate(sid, "document.querySelector('#report-content a[href^=\"/unit.html?id=\"]').click()"); await ready(); assert.equal(result.api.filter(row => row.path.startsWith("/api/units/")).at(-1).path, "/api/units/17"); result.links.push({ source: "Observer Reports", id: "17" });
      await browser.send("Page.navigate", { url: origin + "/offline-units.html" }, sid); await wait("Boolean(document.querySelector('.operational-table tbody tr[tabindex]'))"); await browser.evaluate(sid, "document.querySelector('.operational-table tbody tr[tabindex]').click()"); await ready(); assert.equal(result.api.filter(row => row.path.startsWith("/api/units/")).at(-1).path, "/api/units/17"); result.links.push({ source: "Offline Units", id: "17" });
    });
    assert.deepEqual(result.errors, []); assert.deepEqual(result.external, []); result.realBackendRequests = 0; result.realExternalRequests = 0;
  } catch (error) { result.failure = error.message; process.exitCode = 1; }
  finally { resume(); await browser.close(); fs.writeFileSync(path.join(output, "results.json"), JSON.stringify(result, null, 2)); console.log(JSON.stringify({ output, passed: result.checks.length, comparisons: result.comparisons.length, apiRequestsIntercepted: result.api.length, errors: result.errors, external: result.external, failure: result.failure, realBackendRequests: result.realBackendRequests, realExternalRequests: result.realExternalRequests }, null, 2)); }
})();
