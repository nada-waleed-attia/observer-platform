// EDIT BY NADA: Retired historical Preview comparison; not part of Next.js testing or acceptance and must not be run.
// EDIT BY NADA: Kept for historical evidence only; it requires the cancelled Preview:4174 and is not a Next.js prerequisite.
/* eslint-disable @typescript-eslint/no-require-imports -- EDIT BY NADA: Installed Node/Chrome test runner without new dependencies. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
// EDIT BY NADA: Record the exact local font bytes in screenshot metadata without additional packages.
const { createHash } = require('node:crypto');
const { BrowserPipe } = require('./helpers/cdp-pipe.cjs');

const output = path.resolve(__dirname, '../.next/diagnostics', `observer-reports-preview-${Date.now()}`);
fs.mkdirSync(output, { recursive: true });
// EDIT BY NADA: Keep the existing port default and permit the approved current local frontend without changing app configuration.
const nextPort = Number(process.env.OBSERVER_NEXT_PORT || 3001);
assert.ok([3000,3001].includes(nextPort), 'Only the approved local Next ports are supported');
const nextOrigin = `http://observer-preview.localhost:${nextPort}`;
// EDIT BY NADA: Scope LCD-disabled rendering to this comparison after validating its port; other callers keep their default.
const browser = new BrowserPipe(path.join(output, 'browser-profile'), { disableLcdText: true });
const allowed = new Set(['http://observer-preview.localhost:4174', nextOrigin]);
const pagesBySession = new Map();
const results = { output, reference: 'Preview Mode', comparisons: [], interactions: [], failures: [], warnings: [], httpErrors: [], blocked: [], realBackendRequests: 0 };
let sessionStatus = 200, sessionRole = 'admin', logoutStatus = 200;
// EDIT BY NADA: Synthetic transport fixtures exist only in this test; every API is intercepted before transmission.
let sessionUnitsPermission=true, reportStatus=200, exportMode='valid';
const testUnits=[{id:1,name:'TEST-UNIT-A',accountGroup:'TEST ACCOUNT A',deviceType:'TEST TYPE A'},{id:2,name:'TEST-UNIT-B',accountGroup:'TEST ACCOUNT B',deviceType:'TEST TYPE B'}];
function testReport(url) {
  const sensor=url.pathname.endsWith('view-sensors');
  const headers=sensor?['Unit Name','Device Type','Serial Number','Mobile Number','Battery (V)']:['Account','Unit Name','Status','Battery (V)'];
  let units=testUnits;
  if(url.searchParams.get('search'))units=units.filter(unit=>unit.name.toLowerCase().includes(url.searchParams.get('search').toLowerCase()));
  return '<script>window.__untrustedExecuted=true</script><img src="https://blocked-test.invalid/no"><table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+units.map((u,index)=>'<tr>'+(sensor?[u.name,u.deviceType,'TEST IMEI','TEST MOBILE','12.2']:[u.accountGroup,u.name,index?'Offline':'Online','12.2']).map(value=>'<td>'+value+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
}
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const runtimeOnly = process.argv.includes('--runtime-only'); // EDIT BY NADA: Recheck service interactions without rerunning unrelated raster captures; never claim visual acceptance.

async function configure(sessionId, page) {
  pagesBySession.set(sessionId, page);
  await browser.send('Runtime.enable', {}, sessionId);
  await browser.send('Page.enable', {}, sessionId);
  // EDIT BY NADA: Inspect styles in Preview's frame and Next's direct document from the start.
  await browser.send('DOM.enable', {}, sessionId);
  await browser.send('CSS.enable', {}, sessionId);
  await browser.send('Network.enable', {}, sessionId);
  await browser.send('Network.setCacheDisabled', { cacheDisabled: true }, sessionId);
  await browser.send('Fetch.enable', { patterns: [{ urlPattern: '*' }] }, sessionId);
}
browser.on(message => {
  const page = pagesBySession.get(message.sessionId);
  if (message.method === 'Target.attachedToTarget' && page) {
    configure(message.params.sessionId, page)
      .then(() => browser.send('Runtime.runIfWaitingForDebugger', {}, message.params.sessionId))
      .catch(error => results.failures.push(error.message));
  }
  if (!page) return;
  if (message.method === 'Runtime.executionContextCreated' && message.params.context.auxData?.isDefault) {
    const context = message.params.context;
    page.contexts.set(`${message.sessionId}:${context.id}`, { sessionId: message.sessionId, id: context.id });
  }
  if (message.method === 'Runtime.executionContextDestroyed') page.contexts.delete(`${message.sessionId}:${message.params.executionContextId}`);
  if (message.method === 'Runtime.executionContextsCleared') {
    for (const [key, context] of page.contexts) if (context.sessionId === message.sessionId) page.contexts.delete(key);
  }
  if (message.method === 'Runtime.exceptionThrown') results.failures.push(message.params.exceptionDetails.text);
  if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') results.failures.push(`console: ${JSON.stringify(message.params.args)}`);
  // EDIT BY NADA: Inspect asset/network errors separately from deliberately mocked session failures.
  if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'warning') results.warnings.push(JSON.stringify(message.params.args));
  if (message.method === 'Network.responseReceived' && message.params.response.status >= 400) {
    const response = message.params.response, pathname = new URL(response.url).pathname;
    if (!pathname.startsWith('/api/')) results.httpErrors.push({ url: response.url, status: response.status }); // EDIT BY NADA: Expected API failure tests are not asset failures.
  }
  if (message.method === 'Fetch.requestPaused') {
    const { requestId, request } = message.params;
    const url = new URL(request.url);
    // EDIT BY NADA: Exercise both real font-loading states deterministically; do not pair a cold native control with a warm one.
    if (url.pathname.endsWith('/cairo-variable.ttf') && page.fontMode === 'cold' && !page.fontsReleased) {
      page.fontQueue.push(() => browser.send('Fetch.continueRequest',{requestId},message.sessionId));
      return;
    }
    if (page.fontMode === 'warm' && !page.scriptsReleased &&
      ((page.name === 'preview' && url.pathname === '/preview/page-behaviors.js') || (page.name === 'next' && message.params.resourceType === 'Script'))) {
      page.scriptQueue.push(() => browser.send('Fetch.continueRequest',{requestId},message.sessionId));
      return;
    }
    const fulfill = (code, body = '', type = 'application/json', extra = []) => browser.send('Fetch.fulfillRequest', {
      requestId, responseCode: code, responseHeaders: [{ name: 'Content-Type', value: type },...extra], body: Buffer.from(body).toString('base64'),
    }, message.sessionId);
    let work;
    if (url.origin === nextOrigin && url.pathname === '/api/me' && request.method === 'GET') {
      // EDIT BY NADA: Explicit test-only session stub; never shipped in application code and never forwarded.
      page.sessionReads++;
      work = delay(100).then(() => fulfill(sessionStatus, JSON.stringify({ success: sessionStatus === 200, user: { role: sessionRole,permissions:{units:sessionUnitsPermission} } })));
    } else if(url.origin===nextOrigin && url.pathname==='/api/dashboard') {
      work=fulfill(200,JSON.stringify({success:true,units:testUnits}));
    } else if(url.origin===nextOrigin && ['/api/reports/view','/api/reports/view-sensors'].includes(url.pathname)) {
      page.reportRequests.push(url.pathname+url.search);
      work=delay(160).then(()=>fulfill(reportStatus,reportStatus===200?testReport(url):'TEST ONLY service failure','text/html'));
    } else if(url.origin===nextOrigin && ['/api/reports/export','/api/reports/export-sensors'].includes(url.pathname)) {
      page.exportRequests.push(url.pathname+url.search);
      const pdf=url.searchParams.get('format')==='pdf';
      work=fulfill(200,exportMode==='valid'?(pdf?'%PDF-TEST ONLY':Buffer.from([80,75,3,4,0])):'TEST ONLY not a document',exportMode==='valid'?(pdf?'application/pdf':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'):'text/html',[{name:'Content-Disposition',value:'attachment; filename="test-only.'+(pdf?'pdf':'xlsx')+'"'}]);
    } else if (url.origin === nextOrigin && url.pathname === '/api/logout' && request.method === 'POST') {
      page.logoutRequests++;
      work = delay(300).then(() => fulfill(logoutStatus, JSON.stringify({ success: logoutStatus === 200 })));
    } else if (!allowed.has(url.origin) || url.pathname.startsWith('/api/') || url.pathname.startsWith('/__preview/')) {
      results.blocked.push({ page: page.name, url: url.href });
      work = browser.send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' }, message.sessionId);
    } else if (page.name === 'next' && /\.html$/.test(url.pathname) && url.pathname !== '/observer-reports.html') {
      // EDIT BY NADA: Observe legacy-page navigation without sending it or leaving the comparison document.
      page.navigation.push(url.pathname); work = fulfill(204);
    } else work = browser.send('Fetch.continueRequest', { requestId }, message.sessionId);
    work.catch(error => results.failures.push(error.message));
  }
});

async function newPage(name, origin) {
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
  const page = { name, origin, sessionId, targetId, contexts: new Map(), navigation: [], sessionReads: 0, logoutRequests: 0,
    reportRequests:[],exportRequests:[], // EDIT BY NADA: Observe actual frontend requests without a real backend.
    fontMode:'cold',fontsReleased:false,scriptsReleased:false,fontQueue:[],scriptQueue:[] };
  await configure(sessionId, page);
  await browser.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true }, sessionId);
  await browser.send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__reportOpenCalls=[];window.open=(...args)=>{window.__reportOpenCalls.push(args);return null;};window.__testFileHandoffs=[];const originalCreate=URL.createObjectURL.bind(URL);URL.createObjectURL=blob=>{window.__testFileHandoffs.push({type:blob.type,size:blob.size});return originalCreate(blob)};' }, sessionId); // EDIT BY NADA: Test-only handoff observation, never a real saved-file assertion.
  return page;
}
// EDIT BY NADA: Keep Preview's iframe while resolving Next report content in the top-level document.
async function frame(page, initial = false) {
  for (let retry = 0; retry < 70; retry++) {
    for (const context of [...page.contexts.values()]) {
      if (page.name === 'next' && context.sessionId !== page.sessionId) continue;
      try {
        const isReport = page.name === 'next'
          ? '!!document.querySelector("#operations-app.observer-reports-app") && document.querySelectorAll("#operations-app.observer-reports-app .cards > .card").length === 4'
          : `document.body?.id === "observer-reports-view" && ${initial ? '!!document.querySelector(".header")' : 'document.querySelectorAll(".card").length === 4'}`;
        if (await browser.evaluate(context.sessionId, isReport, context.id)) return context;
      } catch { /* EDIT BY NADA: Discard contexts replaced by a normal frame navigation. */ }
    }
    await delay(100);
  }
  throw new Error(`Report document not ready: ${page.name}`);
}
async function inside(page, expression) {
  const context = await frame(page);
  return browser.evaluate(context.sessionId, expression, context.id);
}
async function ready(page) {
  if (page.fontMode === 'cold' && !page.fontsReleased) {
    const context=await frame(page);
    page.initialControlHeight=await browser.evaluate(context.sessionId,'document.querySelector("#observer-battery-filter").getBoundingClientRect().height',context.id);
    page.fontsReleased=true;
    await Promise.all(page.fontQueue.splice(0).map(release=>release()));
  } else if (page.fontMode === 'warm' && !page.scriptsReleased) {
    let context;
    if (page.name==='preview') context=await frame(page,true);
    for (let attempt=0;attempt<80;attempt++) {
      const exists=await browser.evaluate(context?.sessionId||page.sessionId,'[...document.fonts].some(face=>face.family.replaceAll(String.fromCharCode(34),"")==="Cairo")',context?.id);
      if(exists)break;
      await delay(50);
    }
    await browser.evaluate(context?.sessionId||page.sessionId,'Promise.all([document.fonts.ready,document.fonts.load("650 12px Cairo")]).then(()=>true)',context?.id);
    page.scriptsReleased=true;
    await Promise.all(page.scriptQueue.splice(0).map(release=>release()));
  }
  // EDIT BY NADA: Wait for shell fonts plus report fonts/images in Preview's frame or Next's direct document.
  await browser.evaluate(page.sessionId, 'Promise.all([document.fonts.ready,document.fonts.load("600 13px Cairo"),...[...document.images].map(image=>image.decode())]).then(()=>true)');
  await inside(page, 'Promise.all([document.fonts.ready,document.fonts.load("650 12px Cairo"),...[...document.images].map(image=>image.decode())]).then(()=>true)');
  for (let retry = 0; retry < 30; retry++) {
    if (page.name !== 'next' || await browser.evaluate(page.sessionId, 'document.querySelector("#preview-sidebar").getAttribute("aria-busy")==="false"')) break;
    await delay(100);
  }
  await delay(700);
}
async function navigate(page, width, height) {
  console.log(JSON.stringify({ phase: 'navigate', page: page.name, width }));
  // EDIT BY NADA: Native image decoding can be deferred in a background tab; activate each comparison page first.
  await browser.send('Page.bringToFront', {}, page.sessionId);
  page.fontsReleased=false;page.scriptsReleased=false;page.fontQueue=[];page.scriptQueue=[];
  // EDIT BY NADA: Keep physical backing dimensions and CSS emulation at a true 1:1 scale for both targets.
  const { windowId } = await browser.send('Browser.getWindowForTarget', { targetId: page.targetId });
  await browser.send('Browser.setWindowBounds', { windowId, bounds: { width, height, windowState: 'normal' } });
  await browser.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, scale: 1, mobile: false }, page.sessionId);
  await browser.send('Page.navigate', { url: page.origin + (page.name === 'preview' ? '/?page=observer-reports.html' : '/observer-reports.html') }, page.sessionId);
  await ready(page);
  console.log(JSON.stringify({ phase: 'ready', page: page.name, width }));
}
async function stabilize(page) {
  await browser.send('Page.bringToFront', {}, page.sessionId);
  // EDIT BY NADA: Freeze CSS time identically, retaining the original animation rules and their visible state.
  const freeze = '(async()=>{const animations=document.getAnimations();for(const animation of animations){animation.pause();await animation.ready;animation.currentTime=animation.effect.getTiming().iterations===Infinity?1000:2000;}await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));return true})()';
  await browser.evaluate(page.sessionId, freeze);
  await inside(page, freeze);
  // EDIT BY NADA: Development tooling is not product UI; remove only its test-document overlay for pixel comparison.
  await browser.evaluate(page.sessionId, 'document.querySelector("nextjs-portal")?.remove();true');
  await delay(80);
}
const metrics = `(() => {
  // EDIT BY NADA: Measure the inner text/actions too, so a responsive clipping difference cannot hide behind matching card geometry.
  const direct = Boolean(document.querySelector("#operations-app.observer-reports-app"));
  const selectors = ['.page','.header','.brand','.logo-box','.brand-text h1','.back-btn','.intro','.intro-label','.intro h2','.intro p','.cards','[data-report="all"]','[data-report="all"] h3','[data-report="all"] p','[data-report="all"] .actions','[data-report="battery0"]','[data-report="battery0"] h3','[data-report="battery0"] p','[data-report="offline"]','.featured','.featured-top','.featured-heading p','#observer-battery-filter'];
  // EDIT BY NADA: Compare equivalent shell elements while keeping the report-content measurements unchanged.
  const directSelectors = {'.page':'#operations-app.observer-reports-app .page','.header':'.operations-hero--reports','.brand':'.operations-hero-brand','.logo-box':'.operations-hero-logo','.brand-text h1':'.operations-hero-brand h1','.back-btn':'.operations-hero--reports > a'};
  const properties=['color','background-color','background-image','font-family','font-size','font-weight','line-height','padding','margin','border-radius','box-shadow','gap','grid-template-columns'];
  return Object.fromEntries(selectors.map(selector=>{const element=document.querySelector(direct?(directSelectors[selector]||selector):selector);if(!element)throw new Error('Missing report comparison element: '+selector);const style=getComputedStyle(element),rect=element.getBoundingClientRect();return [selector,{text:element.children.length?'':element.textContent.replace(/\\s+/g,' ').trim(),box:[rect.x,rect.y,rect.width,rect.height].map(value=>Math.round(value*100)/100),styles:Object.fromEntries(properties.map(key=>[key,style.getPropertyValue(key)]))}];}));
})()`;
let preview, next;
// EDIT BY NADA: Save actual launch arguments/version, measured viewport and rendering state beside every screenshot.
// These diagnostics never read cookies, tokens or real backend data, and do not alter CSS or the pixel threshold.
async function captureScreenshot(page, label) {
  const screenshotOptions = { format: 'png', captureBeyondViewport: false, fromSurface: true };
  const { windowId } = await browser.send('Browser.getWindowForTarget', { targetId: page.targetId });
  const metadata = {
    capturedAtUtc: new Date().toISOString(), // EDIT BY NADA: Timestamp the per-image environment record.
    chrome: results.chrome,
    screenshotOptions,
    fontMode: page.fontMode,
    fontSha256: createHash('sha256').update(fs.readFileSync(path.resolve(__dirname,'../public/observer-assets/cairo-variable.ttf'))).digest('hex'),
    cacheDisabled: true,
    browserWindow: await browser.send('Browser.getWindowBounds', { windowId }),
    shell: await browser.evaluate(page.sessionId,'({url:location.href,viewport:{width:innerWidth,height:innerHeight},dpr:devicePixelRatio,scale:visualViewport.scale,platform:navigator.platform,userAgent:navigator.userAgent,colorDepth:screen.colorDepth,reducedMotion:matchMedia("(prefers-reduced-motion: reduce)").matches,font:getComputedStyle(document.querySelector(".sidebar-page-link")).font,smoothing:getComputedStyle(document.querySelector(".sidebar-page-link")).webkitFontSmoothing,fontStatus:document.fonts.status})'),
    report: await inside(page,'({viewport:{width:innerWidth,height:innerHeight},dpr:devicePixelRatio,scale:visualViewport.scale,reducedMotion:matchMedia("(prefers-reduced-motion: reduce)").matches,fontStatus:document.fonts.status,batteryHeight:document.querySelector("#observer-battery-filter").getBoundingClientRect().height,fonts:[...document.fonts].map(font=>({family:font.family,status:font.status,weight:font.weight})),animations:document.getAnimations().map(animation=>({name:animation.animationName,time:animation.currentTime,playState:animation.playState}))})'),
  };
  const image = await browser.send('Page.captureScreenshot', screenshotOptions, page.sessionId);
  const file = path.join(output, `${label}-${page.name}.png`);
  fs.writeFileSync(file, Buffer.from(image.data, 'base64'));
  fs.writeFileSync(file+'.json', JSON.stringify(metadata,null,2));
  return { file, metadata };
}
async function compare(label) {
  label=(next.fontMode==='warm'?'warm-':'')+label;
  const files = [], snapshots = [], environment = [], details = [], screenshots = []; // EDIT BY NADA: Retain per-image settings in results as well as sidecars.
  for (const page of [preview, next]) {
    // EDIT BY NADA: Measure and photograph each foreground page in the same paint state.
    // Previously Promise.all measured a background document and capture followed tab activation immediately.
    await stabilize(page);
    const paint = 'new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))';
    await browser.evaluate(page.sessionId, paint);
    await inside(page, paint);
    snapshots.push(await inside(page, metrics));
    environment.push({
      report: await inside(page,'({width:innerWidth,height:innerHeight,bodyHeight:document.body.getBoundingClientRect().height,animations:document.getAnimations().map(animation=>({time:animation.currentTime,name:animation.animationName,rate:animation.playbackRate}))})'),
      shell: await browser.evaluate(page.sessionId,'(()=>{const reportRegion=document.querySelector("#operations-app.observer-reports-app .operations-content")||document.querySelector("#page-frame");return {height:innerHeight,width:innerWidth,font:getComputedStyle(document.body).font,weight:getComputedStyle(document.querySelector(".sidebar-page-link")).fontWeight,reportRegion:reportRegion.getBoundingClientRect().toJSON()}})()'), // EDIT BY NADA: Measure the direct Next report region or the existing Preview frame.
    });
    if (label === 'normal-1440') {
      const nativeDiagnostic = '(() => {const values=element=>({html:element.outerHTML,rect:element.getBoundingClientRect().toJSON(),styles:Object.fromEntries([...getComputedStyle(element)].map(key=>[key,getComputedStyle(element).getPropertyValue(key)]))});return {fonts:[...document.fonts].map(font=>({family:font.family,status:font.status,weight:font.weight})),select:values(document.querySelector("#observer-battery-filter")),option:values(document.querySelector("#observer-battery-filter option")),html:values(document.documentElement).styles,body:values(document.body).styles};})()';
      details.push({
        report: await inside(page,nativeDiagnostic),
        shell: await browser.evaluate(page.sessionId,'({fonts:[...document.fonts].map(font=>({family:font.family,status:font.status,weight:font.weight})),styles:Object.fromEntries([...getComputedStyle(document.querySelector(".sidebar-page-link"))].map(key=>[key,getComputedStyle(document.querySelector(".sidebar-page-link")).getPropertyValue(key)]))})'),
      });
      // EDIT BY NADA: Record the actual platform fonts, not just the declared family, for native text and sidebar labels.
      const context = await frame(page);
      await browser.send('DOM.getDocument',{depth:-1,pierce:true},context.sessionId);
      const selected = await browser.send('Runtime.evaluate',{expression:'document.querySelector("#observer-battery-filter")',contextId:context.id},context.sessionId);
      const node = await browser.send('DOM.requestNode',{objectId:selected.result.objectId},context.sessionId);
      details.at(-1).platformFonts = await browser.send('CSS.getPlatformFontsForNode',{nodeId:node.nodeId},context.sessionId);
      const label = await browser.send('Runtime.evaluate',{expression:'document.querySelector(".sidebar-page-link span:last-child")'},page.sessionId);
      await browser.send('DOM.getDocument',{depth:-1,pierce:true},page.sessionId);
      const labelNode = await browser.send('DOM.requestNode',{objectId:label.result.objectId},page.sessionId);
      details.at(-1).sidebarFonts = await browser.send('CSS.getPlatformFontsForNode',{nodeId:labelNode.nodeId},page.sessionId);
      details.at(-1).sidebarText = await browser.evaluate(page.sessionId,`(()=>{const text=document.querySelector('.sidebar-page-link span:last-child');const range=document.createRange();range.selectNodeContents(text);const read=element=>{const style=getComputedStyle(element);return {rect:element.getBoundingClientRect().toJSON(),styles:Object.fromEntries([...style].map(key=>[key,style.getPropertyValue(key)])),smoothing:style.webkitFontSmoothing,textRendering:style.textRendering};};return {text:read(text),glyphBounds:range.getBoundingClientRect().toJSON(),body:read(document.body),html:read(document.documentElement)};})()`);
    }
    // EDIT BY NADA: Capture the actual page surface; Windows headless view capture can return an unrelated blank window.
    const screenshot = await captureScreenshot(page,label); // EDIT BY NADA: Every image records its real browser environment.
    files.push(screenshot.file); screenshots.push(screenshot);
  }
  if (details.length) fs.writeFileSync(path.join(output,'diagnostic-normal-1440.json'),JSON.stringify(details,null,2));
  const differences = [];
  for (const key of Object.keys(snapshots[0])) if (JSON.stringify(snapshots[0][key]) !== JSON.stringify(snapshots[1][key])) differences.push({ selector: key, preview: snapshots[0][key], next: snapshots[1][key] });
  const decoded = await Promise.all(files.map(file => sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true })));
  // EDIT BY NADA: Reject invalid/backing-window captures before applying the unchanged exact pixel comparison.
  for (let index=0;index<decoded.length;index++) {
    assert.equal(decoded[index].info.width,environment[index].shell.width,'Screenshot must cover the actual page viewport');
    assert.equal(decoded[index].info.height,environment[index].shell.height,'Screenshot must cover the actual page viewport');
    const colors=new Set();
    for(let offset=0;offset<decoded[index].data.length;offset+=4)colors.add(decoded[index].data.readUInt32LE(offset));
    assert.ok(colors.size>100,'Reject blank captures rather than recording a false zero-difference result');
  }
  let differentPixels = 0;
  if (decoded[0].data.length !== decoded[1].data.length) differentPixels = -1;
  else for (let index = 0; index < decoded[0].data.length; index += 4) if (decoded[0].data.subarray(index,index+4).compare(decoded[1].data.subarray(index,index+4))) differentPixels++;
  const result = { label, differentPixels, metricDifferences: differences.length, differences, files, environment, screenshots }; // EDIT BY NADA: Preserve the unchanged exact comparison and attach reproducibility evidence.
  results.comparisons.push(result); console.log(JSON.stringify({ label, differentPixels, metricDifferences: differences.length }));
}
async function forceReportState(page, selector, states) {
  // EDIT BY NADA: Apply the same pseudo state through DevTools without changing reference CSS or application behavior.
  const context = await frame(page);
  await browser.send('DOM.enable', {}, context.sessionId);
  await browser.send('CSS.enable', {}, context.sessionId);
  await browser.send('DOM.getDocument', { depth: -1, pierce: true }, context.sessionId);
  const value = await browser.send('Runtime.evaluate', { expression: `document.querySelector(${JSON.stringify(selector)})`, contextId: context.id }, context.sessionId);
  const { nodeId } = await browser.send('DOM.requestNode', { objectId: value.result.objectId }, context.sessionId);
  await browser.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: states }, context.sessionId);
}
function passed(label) { results.interactions.push(label); }
async function click(selector) { await inside(next, `document.querySelector(${JSON.stringify(selector)}).click();true`); }
// EDIT BY NADA: Exercise the React viewer with intercepted test-only reports instead of obsolete window.open assertions.
async function parent(expression){return browser.evaluate(next.sessionId,expression);}
async function waitParent(expression){for(let retry=0;retry<80;retry++){if(await parent(expression))return;await delay(60);}throw new Error('Viewer condition not reached: '+expression);}
async function waitReport(){await waitParent('document.querySelector("#report-panel")?.open && document.querySelector("#report-content")?.getAttribute("aria-busy")==="false"');}
async function closeViewer(){await parent('document.querySelector("#report-back").click();true');await waitParent('!document.querySelector("#report-panel")');}
async function field(selector,value){await parent(`(()=>{const element=document.querySelector(${JSON.stringify(selector)});const proto=element.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(element,${JSON.stringify(value)});element.dispatchEvent(new Event(element.tagName==='SELECT'?'change':'input',{bubbles:true}));return true})()`);}
async function choose(selector,values){await parent(`(()=>{const element=document.querySelector(${JSON.stringify(selector)});for(const option of element.options)option.selected=${JSON.stringify(values)}.includes(option.value);element.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);}
async function lastOpen(){return parent('window.__reportOpenCalls.at(-1)?.[0]');}
async function run() {
  // EDIT BY NADA: Test handoffs must not create files in the user's Downloads folder.
  await browser.send('Browser.setDownloadBehavior',{behavior:'deny'});
  // EDIT BY NADA: Read the running browser version and actual process launch arguments, rather than assuming a Chrome release.
  results.chrome = { version: await browser.send('Browser.getVersion'), executable: browser.process.spawnfile, launchArguments: browser.process.spawnargs.slice(1) };
  preview = await newPage('preview', 'http://observer-preview.localhost:4174');
  next = await newPage('next', nextOrigin); // EDIT BY NADA: Use the explicitly selected approved local port.
  // EDIT BY NADA: Default runs retain every visual case; this explicit mode reports visualPassed=null.
  if (!runtimeOnly) {
  // EDIT BY NADA: Retain every original case and add the same suite with Cairo loaded before control creation.
  for (const fontMode of ['cold','warm']) {
  for(const page of [preview,next])page.fontMode=fontMode;
  for (const page of [preview,next]) {
    await browser.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]},page.sessionId);
    for(const context of page.contexts.values())await browser.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]},context.sessionId).catch(()=>{});
  }
  for (const width of [1440, 1040, 900, 720, 640, 390]) {
    for (const page of [preview, next]) await navigate(page, width, width === 390 ? 844 : 1100);
    await compare(`normal-${width}`);
    // EDIT BY NADA: Optional diagnosis is never a passing acceptance run; the normal command still runs every cold/warm case.
    if (process.argv.includes('--diagnostic-first')) { results.diagnosticOnly=true; return; }
  }
  for (const page of [preview, next]) await browser.evaluate(page.sessionId, 'document.querySelector("#mobile-menu-toggle").click();true');
  await compare('mobile-menu-open');
  for (const page of [preview,next]) assert.equal(await browser.evaluate(page.sessionId,'document.querySelector("#mobile-menu-toggle").getAttribute("aria-expanded")==="true"&&getComputedStyle(document.querySelector("#mobile-sidebar-controls")).display==="flex"'),true);
  passed('Mobile menu expanded state and visible choices match Preview');
  for (const page of [preview, next]) await navigate(page, 1440, 1100);
  for (const page of [preview, next]) {
    const document = await browser.send('DOM.getDocument', {}, page.sessionId);
    await browser.send('CSS.enable', {}, page.sessionId);
    const { nodeId } = await browser.send('DOM.querySelector', { nodeId: document.root.nodeId, selector: '.sidebar-page-link.is-selected' }, page.sessionId);
    await browser.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['hover'] }, page.sessionId);
  }
  await compare('sidebar-hover');
  for (const selector of ['[data-report="all"]', '[data-report="all"] .btn-view', '[data-report="all"] .btn-excel']) {
    for (const page of [preview,next]) await forceReportState(page, selector, ['hover']);
    await compare('hover-' + selector.replace(/[^a-z]/gi,''));
    for (const page of [preview,next]) await forceReportState(page, selector, []);
  }
  for (const page of [preview, next]) await inside(page, 'document.querySelector(".back-btn").focus();true');
  for (const page of [preview,next]) await forceReportState(page,'.back-btn',['focus','focus-visible']);
  await compare('report-focus');
  for (const page of [preview, next]) {
    await browser.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }, page.sessionId);
    // EDIT BY NADA: Apply emulated media to Preview's report frame or Next's direct report document.
    const context = await frame(page);
    await browser.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }, context.sessionId);
    assert.equal(await inside(page, '[document.body,document.querySelector(".intro"),document.querySelector(".card")].every(element=>getComputedStyle(element,"::before").animationName==="none"&&getComputedStyle(element).animationName==="none")'), true);
  }
  await compare('reduced-motion'); passed('Reduced Motion disables approved page animations');
  }
  } else { results.scope='runtime-only';await navigate(next,1440,1100); }
  // EDIT BY NADA: Validate real frontend behavior with explicitly synthetic transport, never production or a live Express process.
  assert.ok(next.sessionReads>0);const beforeReads=next.sessionReads;await delay(300);assert.equal(next.sessionReads,beforeReads);passed('Shared session has no repeated polling');
  await click('[data-report="all"] .btn-view');await waitParent('document.querySelector("#report-panel")?.open');assert.equal(await parent('document.querySelector("#report-panel").contains(document.activeElement)'),true);await waitReport();
  assert.equal(await parent('document.querySelectorAll("#report-content tbody tr").length'),2);assert.equal(await parent('!!window.__untrustedExecuted'),false);passed('Scoped report cells render in React; injected HTML/scripts/resources remain inert; native modal focus works');
  await field('[name=search]','TEST-UNIT-B');await parent('document.querySelector(".report-runtime-filters").requestSubmit();true');await delay(50);await waitReport();assert.equal(await parent('document.querySelectorAll("#report-content tbody tr").length'),1);assert.match(next.reportRequests.at(-1),/search=TEST-UNIT-B/);passed('Search queries the existing view contract and renders its returned rows');
  await field('[name=sort]','battery-desc');await delay(50);await waitReport();assert.match(next.reportRequests.at(-1),/sort=battery-desc/);
  await field('[name=connection]','offline');await delay(50);await waitReport();assert.match(next.reportRequests.at(-1),/connection=offline/);passed('Sorting and connection filters retain active search');
  await field('[name=view]','group');await delay(50);await waitReport();assert.match(next.reportRequests.at(-1),/view=group/);assert.match(next.reportRequests.at(-1),/groupBy=account/);assert.equal(await parent('document.querySelector("[name=sort]").disabled'),true);passed('Group uses actual account ordering without inventing aggregate totals');
  for(const format of ['pdf','xlsx']){const before=await parent('window.__testFileHandoffs.length');await parent(`document.querySelector('[data-report-download=${format}]').click();true`);await waitParent(`window.__testFileHandoffs.length===${before+1}`);assert.match(next.exportRequests.at(-1),new RegExp('format='+format));assert.match(next.exportRequests.at(-1),/search=TEST-UNIT-B/);assert.match(next.exportRequests.at(-1),/connection=offline/);assert.match(next.exportRequests.at(-1),/view=group/);await waitParent('!document.querySelector("[data-report-download=pdf]").disabled');}
  passed('PDF/XLSX MIME/signature validation reaches browser handoff with retained query; actual disk downloads denied');
  exportMode='html';const handoffs=await parent('window.__testFileHandoffs.length');await parent('document.querySelector("[data-report-download=pdf]").click();true');await waitParent('document.querySelector("#report-content [role=alert]")?.textContent.includes("Nothing was downloaded")');assert.equal(await parent('window.__testFileHandoffs.length'),handoffs);exportMode='valid';passed('An HTML error is never saved or reported as a successful PDF');await closeViewer();
  for(const range of ['down','zero','low']){await inside(next,`(()=>{const select=document.querySelector('#observer-battery-filter');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(select,'${range}');select.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);await click('[data-report="battery0"] .btn-excel');await waitReport();assert.match(next.reportRequests.at(-1),new RegExp('battery='+range));await closeViewer();}passed('All three Battery ranges open the real service viewer with the selected query');
  await click('[data-report="offline"] .btn-pdf');await waitReport();assert.match(await parent('document.querySelector("#report-content").textContent'),/6–12 hours/);assert.match(next.reportRequests.at(-1),/filter=offline/);await closeViewer();passed('Offline keeps the actual service rule and a visible threshold explanation');
  for(const selector of ['.btn-sensor-view','.featured .btn-excel','.featured .btn-pdf']){await click(selector);await waitReport();assert.equal(await parent('document.querySelector("#active-report-title").textContent'),'Sensor Report');assert.equal(next.reportRequests.at(-1),'/api/reports/view-sensors');await closeViewer();}passed('Every Sensor action opens the correctly titled Sensor Report using its own API');
  await click('.btn-sensor-view');await waitReport();await choose('[name=devices]',['TEST TYPE A']);await choose('[name=accounts]',['TEST ACCOUNT B']);await waitParent('document.querySelectorAll("#report-content tbody tr").length===0');await choose('[name=devices]',[]);await waitParent('document.querySelectorAll("#report-content tbody tr").length===1');assert.match(await parent('document.querySelector("#report-content tbody").textContent'),/TEST-UNIT-B/);assert.match(await parent('document.querySelector("[data-report-download=pdf]").textContent'),/full PDF/);await closeViewer();passed('Dynamic Sensor multi-select uses AND logic; clearing one preserves the other; full-export limitation is explicit');
  reportStatus=500;await click('[data-report="all"] .btn-excel');await waitReport();assert.ok(await parent('!!document.querySelector("#report-content [role=alert]")'));assert.equal(await parent('document.querySelector("[data-report-download=pdf]").disabled'),true);reportStatus=200;await parent('document.querySelector("#report-content [role=alert] button").click();true');await delay(60);await waitReport();assert.equal(await parent('document.querySelectorAll("#report-content tbody tr").length'),2);await closeViewer();passed('Report failure, disabled exports and Retry recover without stale success');
  await browser.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false},next.sessionId);await click('[data-report="all"] .btn-excel');await waitReport();assert.equal(await parent('document.documentElement.scrollWidth<=innerWidth'),true);assert.equal(await parent('getComputedStyle(document.querySelector(".report-table-scroll")).overflowY'),'auto');assert.equal(await parent('document.documentElement.style.overflow'), 'hidden');await captureScreenshot(next,'runtime-viewer-390');await closeViewer();passed('Mobile report keeps fixed controls and a separately scrolling data table');
  await browser.send('Emulation.setDeviceMetricsOverride',{width:1440,height:1100,deviceScaleFactor:1,mobile:false},next.sessionId);await click('.btn-sensor-view');await waitReport();await captureScreenshot(next,'runtime-sensor-1440');await closeViewer();
  // EDIT BY NADA: Preserve the existing external-link handoff assertion without contacting the service.
  await parent(`document.querySelector('[data-page="external:wialon"]').click();true`);assert.equal(await lastOpen(),'https://hosting.wialon.eu/?lang=en');passed('External hosting link remains a navigation-only test, with no service contact');
  sessionStatus=401;await navigate(next,1440,1100);assert.match(await inside(next,'document.querySelector(".report-access-state").textContent'),/session/);assert.equal(await inside(next,'document.querySelector(".btn-view").disabled'),false);assert.equal(await inside(next,'document.querySelector(".btn-pdf").disabled'),true);passed('Expired session allows the empty viewer shell but protects data and exports'); // EDIT BY NADA: Offline view access is distinct from authorization.
  sessionStatus=200;sessionRole='customer';sessionUnitsPermission=false;await navigate(next,1440,1100);assert.equal(await inside(next,'document.querySelector(".btn-view").disabled'),true);assert.equal(await parent(`!!document.querySelector('[data-page="admin-users.html"]')`),false);
  passed('Customer without units permission cannot request reports');
  sessionUnitsPermission=true;await navigate(next,1440,1100);assert.equal(await inside(next,'document.querySelector(".btn-view").disabled'),false);passed('Customer with units permission receives report controls without Admin navigation');
  logoutStatus=500;await parent('document.querySelector("#preview-logout").click();true');await delay(80);assert.equal(await parent('document.querySelector("#preview-logout").disabled'),true);await delay(400);assert.match(await parent('document.querySelector("#preview-sidebar [role=alert]").textContent'),/Sign out failed/);passed('Existing logout loading/error behavior remains intact');
  logoutStatus=200;await parent('document.querySelector("#preview-logout").click();true');await delay(450);assert.ok(next.navigation.includes('/login.html'));passed('Existing POST logout and login destination preserved with intercepted test response');
  assert.equal(results.blocked.length,0); assert.equal(results.failures.length,0); assert.equal(results.httpErrors.length,0);
  results.visualPassed = runtimeOnly ? null : results.comparisons.every(value => value.metricDifferences === 0 && value.differentPixels === 0); // EDIT BY NADA: Unrun visual checks are never reported as passing.
  results.functionalPassed = true;
  if(!runtimeOnly)assert.equal(results.visualPassed,true,'Preview visual differences remain; inspect saved images/metrics');
}

(async()=>{try{await run();results.passed=results.diagnosticOnly?null:true}catch(error){results.passed=false;results.error=error.stack;process.exitCode=1;console.error(error.stack)}finally{await browser.close();fs.writeFileSync(path.join(output,'results.json'),JSON.stringify(results,null,2));console.log(JSON.stringify({output,diagnosticOnly:!!results.diagnosticOnly,passed:results.passed,visualPassed:results.visualPassed,functionalPassed:results.functionalPassed,comparisons:results.comparisons.length,interactions:results.interactions.length,failures:results.failures.length,blocked:results.blocked.length}));}})();
