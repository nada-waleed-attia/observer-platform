// EDIT BY NADA: Browser-only All Units acceptance test; all API replies are isolated test mocks, never Express.
/* eslint-disable @typescript-eslint/no-require-imports -- EDIT BY NADA: Node's existing test runner and CDP helper. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { BrowserPipe } = require("./helpers/cdp-pipe.cjs");

const origin = "http://localhost:3000";
const output = path.resolve(__dirname, "../.next/diagnostics", `all-units-${Date.now()}`);
fs.mkdirSync(output, { recursive: true });
const browser = new BrowserPipe(path.join(output, "browser-profile"));
let sessionId;
const results = { output, browser: [], external: [], consoleErrors: [], exceptions: [], downloads: [] };
const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

const mockBootstrap = `(() => {
  const units = [
    { id: 1, name: "CR14", accountGroup: "Nile Logistics", isOffline: true, lastMessageTime: "2026-11-09 08:00", location: "Cairo", offlineDays: 2, batteryVolts: 0, deviceBatteryVolts: 3.7 },
    { id: 2, name: "DT-009", accountGroup: "Delta Transport", isOffline: false, lastMessageTime: "2026-11-09 10:00", location: "Giza", offlineDays: 0, batteryVolts: 12000, deviceBatteryVolts: 3.7 },
    { id: 3, name: "OD-022", accountGroup: "Oasis Distribution", isOffline: true, lastMessageTime: "2026-11-08 10:00", location: "Alexandria", offlineDays: 1, batteryVolts: 9000, deviceBatteryVolts: 3.7 }
  ];
  const json = (body) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  const pdf = new Blob([new Uint8Array([37,80,68,70,45,49,46,55])], { type: "application/pdf" });
  const xlsx = new Blob([new Uint8Array([80,75,3,4,0])], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  window.__allUnitsDownloads = [];
  const originalClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { window.__allUnitsDownloads.push({ download: this.download, href: this.href }); };
  window.fetch = async (input) => {
    const url = new URL(typeof input === "string" ? input : input.url, location.origin);
    if (url.origin !== location.origin) throw new Error("Unexpected external request: " + url.href);
    if (url.pathname === "/api/me") return json({ success: true, user: { role: "admin", displayName: "Nada · Demo Admin", permissions: { units: true } } });
    if (url.pathname === "/api/dashboard") return json({ success: true, counters: { totalUnits: 3, onlineUnits: 1, offlineUnits: 2 }, units });
    if (url.pathname === "/api/reports/export") {
      const format = url.searchParams.get("format");
      const body = format === "pdf" ? pdf : xlsx;
      const type = body.type;
      return new Response(body, { status: 200, headers: { "content-type": type, "content-disposition": "attachment; filename=all-units." + format } });
    }
    if (url.pathname === "/api/logout") return new Response(null, { status: 204 });
    return new Response(null, { status: 404 });
  };
})()`;

browser.on((message) => {
  if (message.sessionId !== sessionId) return;
  if (message.method === "Runtime.exceptionThrown") results.exceptions.push(message.params.exceptionDetails.text);
  if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") results.consoleErrors.push(message.params.args.map((item) => item.value || item.description || "").join(" "));
  if (message.method === "Network.requestWillBeSent") {
    const url = message.params.request.url;
    if (!url.startsWith(origin)) results.external.push(url);
  }
});

async function waitFor(expression) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (await browser.evaluate(sessionId, expression)) return;
    await delay(100);
  }
  throw new Error(`Timed out: ${expression}`);
}

async function capture(width, height, name) {
  await browser.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false }, sessionId);
  await browser.evaluate(sessionId, "document.fonts.ready.then(() => true)");
  await delay(350);
  const image = await browser.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false, fromSurface: true }, sessionId);
  fs.writeFileSync(path.join(output, `${name}.png`), Buffer.from(image.data, "base64"));
  const viewport = await browser.evaluate(sessionId, "({ width: innerWidth, overflow: document.documentElement.scrollWidth > innerWidth })");
  results.browser.push({ name, ...viewport });
  assert.equal(viewport.overflow, false, `${name} has outer horizontal overflow`);
}

async function run() {
  const { targetId } = await browser.send("Target.createTarget", { url: "about:blank" });
  ({ sessionId } = await browser.send("Target.attachToTarget", { targetId, flatten: true }));
  for (const domain of ["Page", "Runtime", "Network"]) await browser.send(`${domain}.enable`, {}, sessionId);
  await browser.send("Page.addScriptToEvaluateOnNewDocument", { source: mockBootstrap }, sessionId);
  await browser.send("Page.navigate", { url: `${origin}/units.html` }, sessionId);
  await waitFor("document.querySelectorAll('#all-units-app tbody tr').length === 3");
  assert.equal(await browser.evaluate(sessionId, "document.querySelector('#all-units-title').textContent"), "All Units");
  assert.equal(await browser.evaluate(sessionId, "document.querySelector('.fleet-directory-toolbar span').textContent.trim()"), "3 of 3 units");

  await browser.evaluate(sessionId, `(() => { const input = document.querySelector('.units-search-control input'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(input, 'CR14'); input.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await waitFor("document.querySelectorAll('#all-units-app tbody tr').length === 1");
  assert.equal(await browser.evaluate(sessionId, "document.querySelector('#all-units-app tbody tr td:nth-child(3) strong').textContent"), "CR14");

  await browser.evaluate(sessionId, `(() => { const select = document.querySelectorAll('.units-select-control select')[0]; select.value = 'offline'; select.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await waitFor("document.querySelectorAll('#all-units-app tbody tr').length === 1");
  await browser.evaluate(sessionId, "document.querySelector('.units-reset').click()");
  await waitFor("document.querySelectorAll('#all-units-app tbody tr').length === 3");

  await browser.evaluate(sessionId, "[...document.querySelectorAll('.fleet-export-actions button')][0].click()");
  await waitFor("window.__allUnitsDownloads.length === 1");
  assert.equal(await browser.evaluate(sessionId, "window.__allUnitsDownloads[0].download"), "all-units.xlsx");

  await capture(1440, 1000, "desktop");
  await capture(768, 1000, "tablet");
  await capture(390, 844, "mobile");
  assert.deepEqual(results.external, []);
  assert.deepEqual(results.exceptions, []);
  assert.deepEqual(results.consoleErrors, []);
}

(async () => { try { await run(); } catch (error) { results.error = error.stack; process.exitCode = 1; } finally { await browser.close(); fs.writeFileSync(path.join(output, "results.json"), JSON.stringify(results, null, 2)); console.log(JSON.stringify(results, null, 2)); } })();
