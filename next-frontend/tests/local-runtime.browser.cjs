// EDIT BY NADA: Diagnose only the already-running local Next frontend; never start Express or fabricate API/PDF responses.
/* eslint-disable @typescript-eslint/no-require-imports -- EDIT BY NADA: Reuse installed Node/Chrome tooling without dependencies. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { BrowserPipe } = require('./helpers/cdp-pipe.cjs');

const origin = 'http://localhost:3000'; // EDIT BY NADA: Verify the exact local URL requested by Nada.
const output = path.resolve(__dirname, '../.next/diagnostics', `local-runtime-${Date.now()}`);
fs.mkdirSync(output, { recursive: true });
const results = { output, origin, checks: [], responses: [], api: [], layouts: [], exceptions: [], consoleErrors: [], resourceLogErrors: [], blocked: [], integrationVerified: false, realPdfVerified: false }; // EDIT BY NADA: Network console messages remain separate from JavaScript errors.
const browser = new BrowserPipe(path.join(output, 'browser-profile'));
let sessionId;
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

browser.on(message => {
  if (message.sessionId !== sessionId) return;
  if (message.method === 'Runtime.exceptionThrown') results.exceptions.push(message.params.exceptionDetails.text);
  if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') results.consoleErrors.push(message.params.args.map(value=>value.value || value.description).join(' '));
  // EDIT BY NADA: Include Chrome's resource errors, which are not Runtime.consoleAPICalled events.
  if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') {
    const entry=message.params.entry;
    results.resourceLogErrors.push({source:entry.source,text:entry.text,url:entry.url});
  }
  if (message.method === 'Network.responseReceived') {
    const response = message.params.response;
    results.responses.push({ url: response.url, status: response.status, type: message.params.type });
  }
  if (message.method === 'Fetch.requestPaused') {
    const { requestId, request } = message.params;
    // EDIT BY NADA: The only permitted network destination is this local Next process; no backend is forwarded or mocked.
    const permitted = new URL(request.url).origin === origin;
    if (!permitted) results.blocked.push(request.url);
    browser.send(permitted ? 'Fetch.continueRequest' : 'Fetch.failRequest', permitted ? { requestId } : { requestId, errorReason: 'BlockedByClient' }, sessionId)
      .catch(error => results.exceptions.push(error.message));
  }
});

async function waitFor(expression) {
  for (let attempt=0;attempt<100;attempt++) {
    try { if (await browser.evaluate(sessionId,expression)) return; } catch { /* EDIT BY NADA: A redirect can replace the execution context normally. */ }
    await delay(100);
  }
  throw new Error('Local page did not reach the expected state: '+expression);
}

async function run() {
  const entry = await fetch(origin+'/', { redirect: 'manual' });
  results.entry = { status: entry.status, location: entry.headers.get('location') };
  assert.equal(entry.status,307);
  assert.equal(entry.headers.get('location'),'/observer-reports.html');
  await entry.body.cancel();
  results.checks.push('Root returns a temporary redirect to the existing route');

  // EDIT BY NADA: These are real local Next 404s, not mocked backend tests or evidence of report generation.
  for (const endpoint of ['/api/me','/api/reports/view?filter=all&view=unit','/api/reports/view?filter=offline&view=unit','/api/reports/export?filter=all&format=pdf&view=unit','/api/reports/export?filter=all&format=xlsx&view=unit']) {
    const response = await fetch(origin+endpoint,{redirect:'manual'});
    results.api.push({ endpoint, status: response.status, contentType: response.headers.get('content-type'), disposition: response.headers.get('content-disposition') });
    await response.body.cancel();
  }

  const { targetId } = await browser.send('Target.createTarget',{url:'about:blank'});
  ({ sessionId } = await browser.send('Target.attachToTarget',{targetId,flatten:true}));
  for (const domain of ['Page','Runtime','Network','Log']) await browser.send(domain+'.enable',{},sessionId); // EDIT BY NADA: Inspect actual browser resource errors too.
  await browser.send('Fetch.enable',{patterns:[{urlPattern:'*'}]},sessionId);
  await browser.send('Emulation.setDeviceMetricsOverride',{width:1440,height:1100,deviceScaleFactor:1,mobile:false},sessionId);
  results.navigation=await browser.send('Page.navigate',{url:origin+'/'},sessionId);
  // EDIT BY NADA: Preserve browser navigation failures explicitly instead of timing out with an unexplained blank page.
  assert.equal(results.navigation.errorText,undefined,'Chrome could not reach the local Next process');
  await waitFor('location.pathname === "/observer-reports.html" && document.querySelector("#operations-app.observer-reports-app .operations-hero h1")?.textContent === "Observer Reports"'); // EDIT BY NADA: Assert the report heading in the approved direct-rendered route.
  results.finalUrl = await browser.evaluate(sessionId,'location.href');
  assert.equal(results.finalUrl,origin+'/observer-reports.html');
  results.checks.push('Actual browser URL follows the root redirect and renders Observer Reports');
  await waitFor('document.querySelector("#preview-sidebar")?.getAttribute("aria-busy") === "false"');
  results.sessionErrorVisible = await browser.evaluate(sessionId,'!!document.querySelector("#operations-app.observer-reports-app .report-access-state")?.textContent'); // EDIT BY NADA: Session feedback is a single quiet in-page status, not a duplicated sidebar alert.
  assert.equal(results.sessionErrorVisible,true,'Unavailable backend must remain visible as a session error');

  for (const width of [360,390,768,1024,1440]) {
    const height=width<700?844:1100;
    await browser.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false},sessionId);
    await browser.evaluate(sessionId,'document.fonts.ready.then(()=>true)'); // EDIT BY NADA: Direct rendering uses the route document's font set.
    await delay(800);
    const layout = await browser.evaluate(sessionId,`(()=>{const report=document.querySelector('#operations-app.observer-reports-app .operations-content');const select=report.querySelector('#observer-battery-filter');return {width:innerWidth,outerOverflow:document.documentElement.scrollWidth>innerWidth,reportOverflow:report.scrollWidth>report.clientWidth,reportTitle:document.querySelector('#operations-app.observer-reports-app .operations-hero h1').textContent,font:getComputedStyle(document.querySelector('.sidebar-page-link')).fontFamily,batteryOptions:[...select.options].map(option=>option.value)}})()`); // EDIT BY NADA: Measure the actual direct-rendered report region.
    results.layouts.push(layout);
    assert.equal(layout.outerOverflow,false,'Outer horizontal overflow at '+width);
    assert.equal(layout.reportOverflow,false,'Report horizontal overflow at '+width);
    assert.deepEqual(layout.batteryOptions,['down','zero','low']);
    const screenshot = await browser.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,fromSurface:true},sessionId);
    fs.writeFileSync(path.join(output,`report-${width}.png`),Buffer.from(screenshot.data,'base64'));
  }
  results.checks.push('Five viewport layouts render without horizontal overflow; all Battery choices remain present');

  await browser.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false},sessionId);
  await browser.evaluate(sessionId,'document.querySelector("#mobile-menu-toggle").click();true');
  assert.equal(await browser.evaluate(sessionId,'document.querySelector("#mobile-menu-toggle").getAttribute("aria-expanded")'), 'true');
  await browser.evaluate(sessionId,'document.querySelector("#mobile-menu-toggle").click();true');
  results.checks.push('Mobile navigation expands and closes');

  // EDIT BY NADA: A disconnected /api/me must fail closed; transport-only runtime checks must not claim a working report action.
  results.reportControlsDisabled = await browser.evaluate(sessionId,'[...document.querySelectorAll("#operations-app.observer-reports-app .btn-excel,#operations-app.observer-reports-app .btn-pdf")].every(button=>button.disabled)'); // EDIT BY NADA: Offline exports stay protected while Unit View can open the empty shell.
  assert.equal(results.reportControlsDisabled,true);
  results.checks.push('Unavailable real backend leaves exports disabled with a visible Retry state');
  const assetErrors = results.responses.filter(response=>response.status>=400 && !new URL(response.url).pathname.startsWith('/api/'));
  results.assetErrors=assetErrors;
  assert.equal(assetErrors.length,0);
  assert.equal(results.exceptions.length,0);
  assert.equal(results.blocked.length,0);
  results.frontendRuntimePassed=true;
  // EDIT BY NADA: Keep integration status explicitly unresolved even when local layout/navigation checks pass.
  results.integrationStatus='Blocked: no approved isolated Express/session/database environment is connected to Next';
}

(async()=>{try{await run()}catch(error){results.frontendRuntimePassed=false;results.error=error.stack;process.exitCode=1;}finally{await browser.close();fs.writeFileSync(path.join(output,'results.json'),JSON.stringify(results,null,2));console.log(JSON.stringify(results,null,2));}})();
