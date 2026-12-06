// EDIT BY NADA: Compare the real legacy page with the migrated page using installed Chrome/CDP only.
/* eslint-disable @typescript-eslint/no-require-imports -- EDIT BY NADA: These imports belong to the Node CommonJS test runner. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const sharp = require('sharp');
/* eslint-enable @typescript-eslint/no-require-imports */

const root = path.resolve(__dirname, '..');
const output = path.join(root, '.next', 'diagnostics', `observer-reports-${Date.now()}`);
fs.mkdirSync(output, { recursive: true });
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const original = fs.readFileSync(path.resolve(root, '../public/observer-reports.html'));
const port = 3001;
const referencePort = 3002;
// EDIT BY NADA: Separate deliberately intercepted navigation from unexpected resource failures.
const interceptedNavigationIds = new Set();
const logs = { consoleErrors: [], consoleWarnings: [], exceptions: [], failedRequests: [], interceptedNavigationAborts: [], badResponses: [], externalRequests: [], forbiddenBackendRequests: [], navigation: [], terminal: '' };

// EDIT BY NADA: The reference server serves one unchanged HTML file, never Express or API handlers.
const reference = http.createServer((req, res) => {
  if (req.url === '/observer-reports.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(original);
  } else if (req.url === '/favicon.ico') {
    res.writeHead(204); res.end();
  } else {
    logs.forbiddenBackendRequests.push(req.url);
    res.writeHead(404); res.end();
  }
});

class CDP {
  constructor(socket) {
    this.socket = socket; this.id = 0; this.pending = new Map(); this.listeners = new Map();
    socket.addEventListener('message', event => {
      const message = JSON.parse(event.data);
      if (message.id) {
        const p = this.pending.get(message.id);
        if (!p) return;
        this.pending.delete(message.id); clearTimeout(p.timer);
        if (message.error) p.reject(new Error(JSON.stringify(message.error)));
        else p.resolve(message.result);
      } else for (const callback of this.listeners.get(message.method) || []) {
        Promise.resolve(callback(message.params)).catch(error => logs.exceptions.push(String(error)));
      }
    });
  }
  static async connect(url) {
    const socket = new WebSocket(url);
    await new Promise((resolve, reject) => { socket.addEventListener('open', resolve, { once: true }); socket.addEventListener('error', reject, { once: true }); });
    return new CDP(socket);
  }
  on(method, callback) { this.listeners.set(method, [...(this.listeners.get(method) || []), callback]); }
  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++this.id;
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error('CDP timeout: ' + method)); }, 30000);
      this.pending.set(id, { resolve, reject, timer });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }
  async evaluate(expression) {
    const result = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
  }
}

// EDIT BY NADA: Collect every rendered element and pseudo-element without changing application styles.
const snapshotExpression = `(() => {
  const root = document.querySelector('.page');
  const read = (element, pseudo) => {
    const style = getComputedStyle(element, pseudo);
    // EDIT BY NADA: CSS minification serializes equivalent zero positions as 0px instead of 0%.
    const values = Object.fromEntries([...style].filter(key => !key.startsWith('--')).map(key => [key, /^background-(image|position)$/.test(key) ? style.getPropertyValue(key).replace(/\\b0(?:%|px)(?=[\\s,)]|$)/g, '0') : style.getPropertyValue(key)]));
    const box = element.getBoundingClientRect();
    return { tag: element.tagName, classes: element === document.documentElement ? [] : [...element.classList].filter(c => !c.endsWith('_root')), text: element.children.length ? '' : element.textContent.replace(/\\s+/g, ' ').trim(), disabled: !!element.disabled, values, box: pseudo ? null : [box.x,box.y,box.width,box.height], before: pseudo ? null : read(element, '::before'), after: pseudo ? null : read(element, '::after') };
  };
  return { title: document.title, lang: document.documentElement.lang, direction: getComputedStyle(document.body).direction, elements: [document.documentElement, document.body, root, ...root.querySelectorAll('*')].map(el => read(el)), modes: [...document.querySelectorAll('.actions')].map(el => el.getAttribute('data-mode')), image: {src: root.querySelector('img').src, width: root.querySelector('img').naturalWidth, height: root.querySelector('img').naturalHeight} };
})()`;

function differences(a, b, current = '') {
  if (typeof a !== typeof b) return [{ path: current, original: a, migrated: b }];
  if (a && typeof a === 'object') {
    return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap(key => differences(a[key], b[key], `${current}.${key}`));
  }
  return a === b ? [] : [{ path: current, original: a, migrated: b }];
}

let app, chrome, browser, originalPage, migratedPage;
const results = { output, comparisons: [], interactions: [], logs };

async function configurePage(debugPort, origin) {
  const target = await (await fetch(`http://127.0.0.1:${debugPort}/json/new?about:blank`, { method: 'PUT' })).json();
  const cdp = await CDP.connect(target.webSocketDebuggerUrl);
  cdp.origin = origin;
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable'); await cdp.send('Network.enable');
  await cdp.send('DOM.enable'); await cdp.send('CSS.enable');
  cdp.on('Runtime.consoleAPICalled', event => {
    const message = event.args.map(a => a.value || a.description || '').join(' ');
    if (event.type === 'error') logs.consoleErrors.push({ origin, message });
    if (event.type === 'warning') logs.consoleWarnings.push({ origin, message });
  });
  cdp.on('Runtime.exceptionThrown', event => logs.exceptions.push({ origin, details: event.exceptionDetails }));
  cdp.on('Network.loadingFailed', event => {
    const intentional = interceptedNavigationIds.has(event.requestId) && event.errorText === 'net::ERR_ABORTED' && event.canceled;
    (intentional ? logs.interceptedNavigationAborts : logs.failedRequests).push({ origin, ...event });
  });
  cdp.on('Network.responseReceived', event => { if (event.response.status >= 400) logs.badResponses.push({ origin, url: event.response.url, status: event.response.status }); });
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__reportOpenCalls=[];window.open=(...args)=>{window.__reportOpenCalls.push(args);return null;};' });
  // EDIT BY NADA: Capture navigation contracts before any request can reach a backend or external service.
  cdp.on('Fetch.requestPaused', async event => {
    const url = new URL(event.request.url);
    if (url.origin !== origin) {
      logs.externalRequests.push(url.href);
      await cdp.send('Fetch.failRequest', { requestId: event.requestId, errorReason: 'BlockedByClient' });
    } else if (url.pathname.startsWith('/api/') || url.pathname === '/index.html') {
      if (event.networkId) interceptedNavigationIds.add(event.networkId);
      logs.navigation.push({ origin, method: event.request.method, path: url.pathname + url.search });
      await cdp.send('Fetch.fulfillRequest', { requestId: event.requestId, responseCode: 204 });
    } else await cdp.send('Fetch.continueRequest', { requestId: event.requestId });
  });
  await cdp.send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
  return cdp;
}

async function navigate(cdp, width, height, scheme = 'light') {
  // EDIT BY NADA: Activate each headless tab; background tabs can suspend animation frames.
  await cdp.send('Page.bringToFront');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
  await cdp.send('Page.navigate', { url: cdp.origin + '/observer-reports.html' });
  for (let n = 0; n < 100; n++) {
    if (await cdp.evaluate("document.readyState === 'complete' && !!document.querySelector('.page') && [...document.images].every(i => i.complete)")) break;
    if (n === 99) throw new Error('Page did not load: ' + cdp.origin);
    await delay(100);
  }
  await cdp.evaluate('document.fonts.ready.then(() => true)');
  await delay(400);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0 });
  await delay(220);
}

async function compare(label, screenshot = true) {
  // EDIT BY NADA: Allow the original 180ms transitions to finish in each foreground tab before capture.
  const snapshots = [], pictures = [];
  for (const [name, cdp] of [['original', originalPage], ['migrated', migratedPage]]) {
    await cdp.send('Page.bringToFront');
    await delay(400);
    snapshots.push(await cdp.evaluate(snapshotExpression));
    if (screenshot) {
      const metrics = await cdp.send('Page.getLayoutMetrics');
      const capture = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: Math.ceil(metrics.cssContentSize.width), height: Math.ceil(metrics.cssContentSize.height), scale: 1 } });
      const picture = Buffer.from(capture.data, 'base64'); pictures.push(picture);
      fs.writeFileSync(path.join(output, `${label}-${name}.png`), picture);
    }
  }
  const [a,b] = snapshots;
  const diffs = differences(a, b);
  const result = { label, computedStyleDifferences: diffs.length, differences: diffs.slice(0, 50) };
  if (screenshot) {
    const decoded = await Promise.all(pictures.map(p => sharp(p).ensureAlpha().raw().toBuffer({ resolveWithObject: true })));
    result.dimensions = decoded.map(p => [p.info.width, p.info.height]);
    if (decoded[0].data.length !== decoded[1].data.length || JSON.stringify(result.dimensions[0]) !== JSON.stringify(result.dimensions[1])) result.differentPixels = 'different dimensions';
    else {
      let pixels = 0;
      for (let n = 0; n < decoded[0].data.length; n += 4) if (!decoded[0].data.subarray(n,n+4).equals(decoded[1].data.subarray(n,n+4))) pixels++;
      result.differentPixels = pixels;
    }
  }
  results.comparisons.push(result);
  console.log(JSON.stringify({ label, computedStyleDifferences: result.computedStyleDifferences, differentPixels: result.differentPixels }));
}

async function clickBoth(selector) {
  for (const page of [originalPage, migratedPage]) await page.evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  await delay(200);
}

async function checkInteractions() {
  for (const page of [originalPage, migratedPage]) await navigate(page, 1440, 1000);
  for (let card = 1; card <= 3; card++) {
    const filter = ['all','battery0','offline'][card - 1];
    const view = `.card:nth-child(${card}) .btn-view`;
    for (const mode of ['unit','group']) {
      await clickBoth(view);
      const expected = `/api/reports/view?filter=${filter}&view=${mode}` + (mode === 'group' ? '&groupBy=account' : '');
      for (const page of [originalPage, migratedPage]) {
        const calls = await page.evaluate('window.__reportOpenCalls');
        assert.deepEqual(calls.at(-1), [expected, '_blank', 'noopener,noreferrer']);
      }
      results.interactions.push({ action: expected, passed: true });
      const currentMode = mode === 'unit' ? 'group' : 'unit';
      for (const format of ['xlsx','pdf']) {
        const start = logs.navigation.length;
        await clickBoth(`.card:nth-child(${card}) .btn-${format === 'xlsx' ? 'excel' : 'pdf'}`);
        const expectedExport = `/api/reports/export?filter=${filter}&format=${format}&view=${currentMode}` + (currentMode === 'group' ? '&groupBy=account' : '');
        assert.deepEqual(logs.navigation.slice(start).map(n => ({ method:n.method,path:n.path })), [{ method:'GET',path:expectedExport },{ method:'GET',path:expectedExport }]);
        results.interactions.push({ action: expectedExport, passed: true });
      }
      await compare(`interaction-${filter}-${mode}`, false);
    }
  }
  await clickBoth('.btn-sensor-view');
  for (const page of [originalPage,migratedPage]) assert.deepEqual((await page.evaluate('window.__reportOpenCalls')).at(-1), ['/api/reports/view-sensors','_blank','noopener,noreferrer']);
  results.interactions.push({ action: 'sensor view', passed: true });
  for (const format of ['xlsx','pdf']) {
    const start = logs.navigation.length;
    await clickBoth(`.featured .btn-${format === 'xlsx' ? 'excel' : 'pdf'}`);
    assert.deepEqual(logs.navigation.slice(start).map(n => n.path), Array(2).fill(`/api/reports/export-sensors?format=${format}`));
    results.interactions.push({ action: `sensor ${format}`, passed: true });
  }
  const before = logs.navigation.length;
  await clickBoth('.soon button');
  assert.equal(logs.navigation.length, before);
  for (const page of [originalPage,migratedPage]) assert.equal(await page.evaluate("[...document.querySelectorAll('.soon button')].every(b=>b.disabled)"),true);
  results.interactions.push({ action: 'Coming Soon buttons remain disabled', passed: true });
  await clickBoth('.back-btn');
  assert.deepEqual(logs.navigation.slice(-2).map(n => n.path), ['/index.html','/index.html']);
  results.interactions.push({ action: 'full Dashboard navigation', passed: true });
}

async function run() {
  await new Promise((resolve,reject) => { reference.once('error',reject); reference.listen(referencePort,'127.0.0.1',resolve); });
  app = spawn(process.execPath, ['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(port)], { cwd: root, windowsHide: true, env: { ...process.env, NODE_OPTIONS:'--use-system-ca' }, stdio:['ignore','pipe','pipe'] });
  app.stdout.on('data',b=>{logs.terminal+=b;}); app.stderr.on('data',b=>{logs.terminal+=b;});
  for (let n = 0; n < 100; n++) {
    try { const response = await fetch(`http://127.0.0.1:${port}/observer-reports.html`); if (response.ok) break; } catch { /* EDIT BY NADA: Wait only for the test-owned Next process. */ }
    if (app.exitCode !== null || n === 99) throw new Error('Next failed to start: '+logs.terminal);
    await delay(200);
  }
  const profile = path.join(output,'chrome-profile');
  chrome = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', ['--headless=new','--remote-debugging-port=0','--remote-debugging-address=127.0.0.1',`--user-data-dir=${profile}`,'--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-component-update','--disable-sync','--disable-default-apps','--disable-extensions','--disable-renderer-backgrounding','--disable-background-timer-throttling','--disable-backgrounding-occluded-windows','about:blank'], { windowsHide:true,stdio:'ignore' });
  let active;
  for (let n=0;n<100;n++) {
    const f=path.join(profile,'DevToolsActivePort');
    if(fs.existsSync(f)){active=fs.readFileSync(f,'utf8').trim().split(/\r?\n/);break;}
    await delay(100);
  }
  if(!active) throw new Error('Chrome debugger unavailable');
  browser=await CDP.connect(`ws://127.0.0.1:${active[0]}${active[1]}`);
  originalPage=await configurePage(active[0],`http://127.0.0.1:${referencePort}`);
  migratedPage=await configurePage(active[0],`http://127.0.0.1:${port}`);
  for(const [width,height] of [[1440,1000],[1024,900],[901,1000],[900,1000],[899,1000],[621,1000],[620,1000],[619,1000],[390,844]]) {
    for(const page of [originalPage,migratedPage])await navigate(page,width,height);
    await compare(`normal-${width}`);
  }
  for(const page of [originalPage,migratedPage])await navigate(page,1440,1000,'dark');
  await compare('dark-1440');
  for(const selector of ['.card','.btn-view','.btn-excel','.btn-pdf','.back-btn','.soon button','.btn-sensor-view']) {
    for(const page of [originalPage,migratedPage]) {
      // EDIT BY NADA: Force identical CSS hover states so foreground-tab changes cannot clear one side.
      await navigate(page,1440,1000,'dark');
      const document = await page.send('DOM.getDocument');
      const node = await page.send('DOM.querySelector',{nodeId:document.root.nodeId,selector});
      await page.send('CSS.forcePseudoState',{nodeId:node.nodeId,forcedPseudoClasses:['hover']});
      const cardIndex=await page.evaluate(`(() => {const el=document.querySelector(${JSON.stringify(selector)}).closest('.card');return el ? [...document.querySelectorAll('.card')].indexOf(el)+1 : 0;})()`);
      if(cardIndex){const card=await page.send('DOM.querySelector',{nodeId:document.root.nodeId,selector:'.card:nth-child('+cardIndex+')'});await page.send('CSS.forcePseudoState',{nodeId:card.nodeId,forcedPseudoClasses:['hover']});}
    }
    await delay(250); await compare('hover-'+selector.replace(/[^a-z]/gi,'-'));
  }
  for(const page of [originalPage,migratedPage]){
    await navigate(page,1440,1000);
    await page.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
    await page.send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
    assert.equal(await page.evaluate("document.activeElement.className"),'back-btn');
    // EDIT BY NADA: Keep the keyboard focus ring stable when alternating screenshot tabs.
    const document=await page.send('DOM.getDocument');
    const node=await page.send('DOM.querySelector',{nodeId:document.root.nodeId,selector:'.back-btn'});
    await page.send('CSS.forcePseudoState',{nodeId:node.nodeId,forcedPseudoClasses:['focus','focus-visible']});
  }
  await compare('keyboard-focus');
  await clickBoth('.card .btn-view'); await compare('group-selected');
  await checkInteractions();
  assert.equal(logs.externalRequests.length,0);assert.equal(logs.forbiddenBackendRequests.length,0);
  assert.equal(logs.exceptions.length,0);assert.equal(logs.consoleErrors.length,0);assert.equal(logs.badResponses.length,0);
  assert.equal(logs.consoleWarnings.length,0);assert.equal(logs.failedRequests.length,0);
  assert.equal(results.comparisons.every(r=>r.computedStyleDifferences===0&&(!('differentPixels'in r)||r.differentPixels===0)),true,'Visual differences must be resolved');
}

// EDIT BY NADA: Stop only processes created by this test, including when comparison fails.
(async()=>{
  try { await run(); results.passed=true; }
  catch(error){ results.passed=false;results.error=error.stack;process.exitCode=1;console.error(error.stack); }
  finally {
    if(browser) {try{await browser.send('Browser.close');}catch{ /* EDIT BY NADA: Chrome may close the socket before acknowledging. */ }browser.socket.close();}
    if(originalPage)originalPage.socket.close();if(migratedPage)migratedPage.socket.close();
    if(chrome&&chrome.exitCode===null) { await Promise.race([once(chrome,'exit'),delay(3000)]); if(chrome.exitCode===null)chrome.kill(); }
    if(app&&app.exitCode===null){app.kill();await Promise.race([once(app,'exit'),delay(5000)]);}
    await new Promise(resolve=>reference.close(resolve));
    fs.writeFileSync(path.join(output,'results.json'),JSON.stringify(results,null,2));
    // EDIT BY NADA: Keep full diagnostics in results.json; print only readable test totals.
    console.log(JSON.stringify({passed:results.passed,output,comparisons:results.comparisons.length,interactions:results.interactions.length,logCounts:Object.fromEntries(Object.entries(logs).map(([key,value])=>[key,Array.isArray(value)?value.length:value])),error:results.error}));
  }
})();
