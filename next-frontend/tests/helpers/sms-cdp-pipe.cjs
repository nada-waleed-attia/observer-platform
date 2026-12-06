// EDIT BY NADA: SMS-only browser helper disables the unavailable nested renderer sandbox; CDP intercepts every API and blocks external requests. Shared helper is unchanged.
// EDIT BY NADA: Installed Chrome over anonymous pipes; no debug TCP service, browser download, or application server.
/* eslint-disable @typescript-eslint/no-require-imports -- EDIT BY NADA: Node test helper. */
const { spawn } = require('node:child_process');
const path = require('node:path');

class BrowserPipe {
  // EDIT BY NADA: LCD rasterization is opt-in; callers without options retain their existing Chrome arguments.
  // EDIT BY NADA: Visible mode is opt-in for the isolated manager review; all existing test callers remain headless.
  constructor(profile, { disableLcdText = false, headless = true } = {}) {
    this.id = 0; this.buffer = ''; this.pending = new Map(); this.listeners = [];
    this.process = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
      // EDIT BY NADA: Only the Observer Reports comparison opts into this rendering experiment.
      ...(disableLcdText === true ? ['--disable-lcd-text'] : []),
      // EDIT BY NADA: Match the browser's backing surface to the declared DPR instead of relying on a scaled default 800px window.
      '--no-sandbox', ...(headless ? ['--headless=new'] : []), '--disable-gpu', '--force-device-scale-factor=1', '--window-size=1440,1100', '--remote-debugging-pipe', '--no-first-run', '--no-default-browser-check',
      '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-default-apps', '--disable-extensions',
      '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows',
      // EDIT BY NADA: Permit explicit loopback entry URLs while keeping every other hostname unresolved in this test browser.
      '--no-proxy-server', '--host-resolver-rules=MAP observer-preview.localhost 127.0.0.1, MAP localhost 127.0.0.1, EXCLUDE 127.0.0.1, MAP * ~NOTFOUND',
      `--user-data-dir=${path.resolve(profile)}`, 'about:blank',
    ], { windowsHide: headless, stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] });
    this.stderr = '';
    this.process.stderr.on('data', bytes => { this.stderr = (this.stderr + bytes).slice(-4000); });
    this.process.stdio[4].on('data', bytes => {
      this.buffer += bytes;
      let boundary;
      while ((boundary = this.buffer.indexOf('\0')) >= 0) {
        const value = this.buffer.slice(0, boundary); this.buffer = this.buffer.slice(boundary + 1);
        if (!value) continue;
        const message = JSON.parse(value);
        if (message.id) {
          const request = this.pending.get(message.id);
          if (!request) continue;
          this.pending.delete(message.id); clearTimeout(request.timeout);
          if (message.error) request.reject(new Error(JSON.stringify(message.error))); else request.resolve(message.result);
        } else for (const callback of this.listeners) callback(message);
      }
    });
  }
  on(callback) { this.listeners.push(callback); }
  send(method, params = {}, sessionId) {
    return new Promise((resolve, reject) => {
      const id = ++this.id;
      // EDIT BY NADA: Allow the isolated Windows renderer to finish full-viewport screenshot composition.
      const timeout = setTimeout(() => { this.pending.delete(id); reject(new Error('CDP timeout: ' + method)); }, method === 'Page.captureScreenshot' ? 30000 : 15000);
      this.pending.set(id, { resolve, reject, timeout });
      this.process.stdio[3].write(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }) + '\0');
    });
  }
  async evaluate(sessionId, expression, contextId) {
    // EDIT BY NADA: Include the evaluated operation in diagnostics without logging cookies or session payloads.
    let result;
    try { result = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, ...(contextId ? { contextId } : {}) }, sessionId); }
    catch (error) { throw new Error(`${error.message}: ${expression.slice(0, 160)}`); }
    if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
  }
  async close() {
    try { await this.send('Browser.close'); } catch { /* EDIT BY NADA: Terminate only the test-owned browser if its control pipe has closed. */ }
    this.process.stdio[3].destroy(); this.process.stdio[4].destroy(); this.process.stderr.destroy();
    if (this.process.exitCode === null) this.process.kill();
    for (const request of this.pending.values()) clearTimeout(request.timeout);
  }
}

module.exports = { BrowserPipe };
