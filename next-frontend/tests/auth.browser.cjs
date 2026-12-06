// EDIT BY NADA: Authentication browser tests use generated synthetic inputs and CDP-fulfilled APIs; no backend/provider is contacted.
/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { randomBytes } = require("node:crypto");
const { BrowserPipe } = require("./helpers/sms-cdp-pipe.cjs");

const origin = "http://127.0.0.1:3001";
const output = path.resolve(__dirname, "../.next/diagnostics", `auth-${Date.now()}`);
fs.mkdirSync(output, { recursive: true });
const browser = new BrowserPipe(path.join(output, "profile"));
const password = randomBytes(24).toString("hex"), tokenA = randomBytes(24).toString("hex"), tokenB = randomBytes(24).toString("hex");
const encodedToken = tokenA + "+/=", secrets = [password, tokenA, tokenB, encodedToken];
const oauthDestination = "https://oauth-fixture.invalid/login.html?fixture=" + randomBytes(8).toString("hex");
const result = { output, checks: [], api: [], externalBlocked: 0, consoleLeaks: 0, urlLeaks: 0, runtimeErrors: [], comparisons: [] };
let sid, baselineSid, mode = "reject", pendingLocation = null, scriptId;
let activeCookie = "", callbackExpected = tokenA, responseGate = null, gateRelease = null;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const sanitize = text => secrets.reduce((value, secret) => value.split(secret).join("[redacted]").split(encodeURIComponent(secret)).join("[redacted]"), String(text));
const calls = pathname => result.api.filter(row => row.path === pathname);
const failure = (error, status = 401) => ({ status, value: { success: false, error } });

function fixture(request) {
  const url = new URL(request.url), body = request.postData ? JSON.parse(request.postData) : undefined;
  if (url.pathname === "/api/login") {
    assert.equal(request.method, "POST"); assert.deepEqual(Object.keys(body).sort(), ["accountType", "password", "username"]);
    assert.equal(body.accountType, "customer");
    assert.equal(body.username === "fixture-user", true, "username is trimmed"); assert.equal(body.password === password, true, "password bytes preserved");
    if (mode === "network") return { abort: true };
    if (mode === "malformed") return { raw: "<html>Unavailable</html>" };
    if (mode === "echo") return failure("Fixture rejected " + password);
    if (mode === "use-wialon") return failure("Use Login with Wialon", 400);
    if (mode !== "success") return failure("Fixture credentials rejected");
    activeCookie = randomBytes(24).toString("hex");
    return { value: { success: true, user: { role: "admin", displayName: "Fixture session" } }, cookie: activeCookie };
  }
  if (url.pathname === "/api/wialon-oauth-url") {
    assert.equal(request.method, "GET"); assert.equal(body, undefined);
    if (mode === "malformed") return { raw: "<html>Unavailable</html>" };
    if (mode === "network") return { abort: true };
    if (mode === "bad-url") return { value: { success: true, url: "javascript:alert(1)" } };
    return mode === "success" ? { value: { success: true, url: oauthDestination } } : failure("Fixture OAuth configuration missing", 500);
  }
  if (url.pathname === "/api/login/wialon-token") {
    assert.equal(request.method, "POST"); assert.deepEqual(Object.keys(body), ["access_token"]);
    assert.equal(body.access_token === callbackExpected, true, "fragment/query precedence and decoding retained");
    if (mode === "network") return { abort: true };
    if (mode === "malformed") return { raw: "<html>Unavailable</html>" };
    if (mode === "echo") return failure("Fixture invalid " + callbackExpected + " " + encodeURIComponent(callbackExpected));
    if (mode === "message") return { status: 403, value: { success: false, message: "Fixture callback denied" } };
    if (mode !== "success") return failure("Fixture token invalid");
    activeCookie = randomBytes(24).toString("hex");
    return { value: { success: true, user: { role: "admin", displayName: "Fixture session" } }, cookie: activeCookie };
  }
  if (url.pathname === "/api/me") {
    const cookie = request.headers.Cookie || request.headers.cookie || "";
    const hasSession = Boolean(activeCookie && cookie.includes("fms2go.sid=" + activeCookie));
    assert.equal(hasSession, true, "destination session request carries the mock HttpOnly cookie");
    return { value: { success: true, user: { role: "admin", displayName: "Fixture session", permissions: {} } } };
  }
  if (url.pathname === "/api/dashboard") return { value: { success: true, counters: { totalUnits: 1, onlineUnits: 1, offlineUnits: 0 }, units: [{ id: 1, name: "Fixture vehicle" }] } };
  if (url.pathname === "/api/maintenance/") return { value: { success: true, requests: [] } };
  throw new Error("Unexpected API path or method in authentication test");
}

browser.on(event => {
  if (event.method === "Runtime.consoleAPICalled") {
    const outputText = JSON.stringify(event.params.args);
    if (secrets.some(secret => outputText.includes(secret) || outputText.includes(encodeURIComponent(secret)))) result.consoleLeaks++;
  }
  if (event.method === "Runtime.exceptionThrown") result.runtimeErrors.push(sanitize(event.params.exceptionDetails.text));
  if (event.method !== "Fetch.requestPaused") return;
  void (async () => {
    const { request, requestId } = event.params, url = new URL(request.url);
    const send = (method, params) => browser.send(method, { requestId, ...params }, event.sessionId);
    const transported = url.origin + url.pathname + url.search + JSON.stringify(request.headers);
    if (secrets.some(secret => transported.includes(secret) || transported.includes(encodeURIComponent(secret)))) result.urlLeaks++;
    if (url.origin !== origin) {
      result.externalBlocked++;
      if (request.url === oauthDestination) {
        await send("Fetch.fulfillRequest", { responseCode: 200, responseHeaders: [{ name: "Content-Type", value: "text/html" }], body: Buffer.from("<!-- EDIT BY NADA: Isolated OAuth navigation fixture, never a provider request. --><h1>OAuth destination fixture</h1>").toString("base64") });
      } else await send("Fetch.failRequest", { errorReason: "BlockedByClient" });
      return;
    }
    if (url.pathname.startsWith("/api/")) {
      const row = { path: url.pathname, method: request.method }; result.api.push(row);
      const response = fixture(request);
      if (responseGate && ["/api/login", "/api/wialon-oauth-url", "/api/login/wialon-token"].includes(url.pathname)) await responseGate;
      if (response.abort) { await send("Fetch.failRequest", { errorReason: "ConnectionFailed" }); return; }
      const headers = [{ name: "Content-Type", value: response.raw ? "text/html" : "application/json" }];
      if (response.cookie) headers.push({ name: "Set-Cookie", value: `fms2go.sid=${response.cookie}; Path=/; HttpOnly; SameSite=Lax` });
      await send("Fetch.fulfillRequest", { responseCode: response.status || 200, responseHeaders: headers, body: Buffer.from(response.raw || JSON.stringify(response.value)).toString("base64") });
      return;
    }
    const baseline = { "/__auth_original_login__": "login.html", "/__auth_original_callback__": "wialon-callback.html" }[url.pathname];
    if (baseline) {
      // EDIT BY NADA: Compare original markup/CSS without executing its authentication or sensitive logging scripts.
      const html = fs.readFileSync(path.resolve(__dirname, "../../public", baseline), "utf8").replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, "");
      await send("Fetch.fulfillRequest", { responseCode: 200, responseHeaders: [{ name: "Content-Type", value: "text/html" }], body: Buffer.from(html).toString("base64") }); return;
    }
    await send("Fetch.continueRequest", {});
  })().catch(error => {
    result.runtimeErrors.push(sanitize(error.message));
    void browser.send("Fetch.failRequest", { requestId: event.params.requestId, errorReason: "BlockedByClient" }, event.sessionId).catch(() => {});
  });
});

async function attach() {
  const { targetId } = await browser.send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await browser.send("Target.attachToTarget", { targetId, flatten: true });
  for (const domain of ["Page", "Runtime", "Network"]) await browser.send(`${domain}.enable`, {}, sessionId);
  await browser.send("Fetch.enable", { patterns: [{ urlPattern: "*" }] }, sessionId);
  await browser.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] }, sessionId);
  return sessionId;
}
async function evaluate(code, session = sid) { return browser.evaluate(session, `(async()=>{const d=document.querySelector('#auth-frame')?.contentDocument||document;${code}})()`); }
async function wait(code, session = sid) { for (let attempt = 0; attempt < 150; attempt++) { if (await evaluate(`return (${code});`, session)) return; await sleep(80); } throw new Error("Browser condition did not complete: " + code); }
async function click(selector) { await evaluate(`d.querySelector(${JSON.stringify(selector)}).click();`); await sleep(30); }
async function fillCredentials() {
  // EDIT BY NADA: Pass generated values as CDP arguments rather than logging or embedding them in evaluated expressions.
  const target = await browser.send("Runtime.evaluate", { expression: "document.querySelector('#auth-frame').contentDocument.querySelector('#password')" }, sid);
  await browser.send("Runtime.callFunctionOn", { objectId: target.result.objectId, functionDeclaration: "function(value){this.value=value;this.ownerDocument.querySelector('#username').value='  fixture-user  ';}", arguments: [{ value: password }] }, sid);
}
async function navigate(page, location) {
  if (scriptId) await browser.send("Page.removeScriptToEvaluateOnNewDocument", { identifier: scriptId }, sid);
  pendingLocation = location || null;
  if (pendingLocation) {
    // EDIT BY NADA: Install query/fragment fixtures inside the browser before hydration, keeping synthetic tokens out of HTTP URLs/logs.
    const code = `if(location.pathname==='/wialon-callback.html')history.replaceState(null,'',location.pathname+${JSON.stringify(pendingLocation.search || "")}+${JSON.stringify(pendingLocation.hash || "")});`;
    ({ identifier: scriptId } = await browser.send("Page.addScriptToEvaluateOnNewDocument", { source: code }, sid));
  } else scriptId = undefined;
  await browser.send("Page.navigate", { url: origin + page }, sid);
  await wait(page === "/login.html" ? "Boolean(d.querySelector('#login-form'))" : "Boolean(d.querySelector('#status'))");
}
function holdResponse() { responseGate = new Promise(resolve => { gateRelease = resolve; }); }
function releaseResponse() { gateRelease?.(); responseGate = null; gateRelease = null; }
async function viewport(session, width, height) { await browser.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false }, session); }
async function screenshot(name, session = sid) {
  await browser.send("Page.bringToFront", {}, session); await sleep(180);
  const image = await browser.send("Page.captureScreenshot", { format: "png", fromSurface: true }, session);
  fs.writeFileSync(path.join(output, name + ".png"), Buffer.from(image.data, "base64"));
}
const metrics = kind => `const css=(selector,properties)=>{const node=d.querySelector(selector),s=d.defaultView.getComputedStyle(node),r=node.getBoundingClientRect();return {style:Object.fromEntries(properties.map(p=>[p,s[p]])),rect:[r.x,r.y,r.width,r.height].map(n=>Math.round(n*100)/100)};};return {body:css('body',['fontFamily','backgroundImage','color','display','alignItems','justifyContent']),card:css('${kind === "login" ? ".login-box" : ".box"}',['padding','borderRadius','backgroundImage','boxShadow']),brand:css('.brand',['marginBottom']),control:css('${kind === "login" ? "#username" : "#retry"}',['fontSize','padding','marginTop']),footer:css('${kind === "login" ? ".login-footer" : ".footer"}',['fontSize','marginTop'])};`;
async function compare(kind, width, height) {
  await viewport(sid, width, height); await viewport(baselineSid, width, height);
  // EDIT BY NADA: Finish finite entrance animations in both documents before measuring; background tabs can pause their compositor.
  for (const session of [sid, baselineSid]) {
    await browser.send("Page.bringToFront", {}, session);
    await evaluate("await d.fonts.ready;await Promise.all([...d.images].map(image=>image.decode().catch(()=>{})));for(const animation of d.getAnimations())if(animation.effect.getTiming().iterations!==Infinity)animation.finish();", session);
    await sleep(100);
  }
  const migrated = await evaluate(metrics(kind)), original = await evaluate(metrics(kind), baselineSid);
  result.comparisons.push({ page: kind, width, height, equal: JSON.stringify(migrated) === JSON.stringify(original), migrated, original });
  assert.deepEqual(migrated, original, "original layout and computed styles match");
  assert.equal(await evaluate("return d.documentElement.scrollWidth>d.defaultView.innerWidth;"), false, "no horizontal overflow");
  await screenshot(`${kind}-${width}x${height}`); await screenshot(`${kind}-original-${width}x${height}`, baselineSid);
}
async function check(name, run) { await run(); result.checks.push(name); console.log("PASS " + name); }

(async () => {
  try {
    sid = await attach(); baselineSid = await attach();
    await check("login route and original desktop/mobile/short-screen appearance", async () => {
      await navigate("/login.html");
      await browser.send("Page.navigate", { url: origin + "/__auth_original_login__" }, baselineSid); await wait("Boolean(d.querySelector('#login-form'))", baselineSid);
      for (const [width, height] of [[1440, 1000], [768, 900], [390, 844], [360, 740], [844, 600]]) await compare("login", width, height);
    });
    await check("native validation, password attributes and inactive reset link", async () => {
      const before = calls("/api/login").length; await click("#submit-btn");
      assert.equal(calls("/api/login").length, before);
      assert.equal(await evaluate("return d.querySelector('#username').required && d.querySelector('#password').required && d.querySelector('#password').type==='password' && d.querySelector('#password').autocomplete==='current-password';"), true);
      await click("#reset-password"); assert.equal(await evaluate("return location.pathname;"), "/login.html"); assert.equal(await evaluate("return location.hash;"), "");
    });
    await check("credentials loading, failure, retry, provider guidance, safe errors and malformed/network responses", async () => {
      await fillCredentials(); mode = "reject"; holdResponse(); const before = calls("/api/login").length;
      await evaluate("d.querySelector('#login-form').requestSubmit();d.querySelector('#login-form').requestSubmit();");
      await wait("d.querySelector('#submit-btn').textContent==='Signing in...' && d.querySelector('#submit-btn').disabled");
      assert.equal(calls("/api/login").length, before + 1); releaseResponse(); await wait("d.querySelector('#error-msg').textContent==='Fixture credentials rejected'");
      assert.equal(await evaluate("return d.querySelector('#submit-btn').disabled;"), false);
      for (const [nextMode, expected] of [["use-wialon", "Use Login with Wialon"], ["echo", "[redacted]"], ["malformed", "invalid response"], ["network", "fetch"]]) {
        mode = nextMode; await click("#submit-btn"); await wait(`d.querySelector('#error-msg').style.display==='block' && d.querySelector('#error-msg').textContent.toLowerCase().includes(${JSON.stringify(expected.toLowerCase())})`);
      }
    });
    await check("credentials success uses a mock HttpOnly session cookie and a full navigation to the existing dashboard", async () => {
      mode = "success"; await click("#submit-btn"); await wait("location.pathname==='/index.html' && document.querySelector('.operations-stats strong')?.textContent==='1'");
      assert.equal(await browser.evaluate(sid, "document.cookie.includes('fms2go.sid')"), false);
      const cookies = await browser.send("Network.getCookies", { urls: [origin] }, sid);
      assert.equal(cookies.cookies.some(cookie => cookie.name === "fms2go.sid" && cookie.httpOnly && cookie.value === activeCookie), true, "server cookie is retained");
    });
    await check("Wialon initiation configuration/error states and server-returned navigation are mocked", async () => {
      await navigate("/login.html");
      for (const [nextMode, expected] of [["reject", "configuration missing"], ["bad-url", "not configured"], ["malformed", "invalid response"], ["network", "fetch"]]) {
        mode = nextMode; await click("#passkey-btn"); await wait(`d.querySelector('#error-msg').style.display==='block' && d.querySelector('#error-msg').textContent.toLowerCase().includes(${JSON.stringify(expected)})`);
      }
      mode = "success"; holdResponse(); const before = calls("/api/wialon-oauth-url").length;
      await evaluate("d.querySelector('#passkey-btn').click();d.querySelector('#passkey-btn').click();"); await wait("d.querySelector('#passkey-btn').disabled");
      assert.equal(calls("/api/wialon-oauth-url").length, before + 1); releaseResponse(); await wait("location.hostname==='oauth-fixture.invalid'");
      assert.equal(await browser.evaluate(sid, "location.href") === oauthDestination, true, "navigation uses server URL unchanged");
    });
    await check("missing/empty tokens: original callback error presentation, no exchange, return-to-login navigation", async () => {
      const before = calls("/api/login/wialon-token").length; await navigate("/wialon-callback.html"); await wait("d.querySelector('#error').style.display==='block'");
      assert.equal(calls("/api/login/wialon-token").length, before);
      await browser.send("Page.navigate", { url: origin + "/__auth_original_callback__" }, baselineSid); await wait("Boolean(d.querySelector('#error'))", baselineSid);
      await evaluate("d.querySelector('#loader').style.display='none';d.querySelector('#status').style.display='none';d.querySelector('#error').textContent='Wialon لم يرجع access_token. جرب تسجيل الدخول مرة تانية.';d.querySelector('#error').style.display='block';d.querySelector('#retry').style.display='block';", baselineSid);
      for (const [width, height] of [[1440, 1000], [768, 900], [390, 844], [360, 740], [844, 600]]) await compare("callback", width, height);
      await click("#retry a"); await wait("Boolean(d.querySelector('#login-form')) && location.pathname==='/login.html'");
      await navigate("/wialon-callback.html", { hash: "#access_token=", search: "?access_token=" }); await wait("d.querySelector('#error').style.display==='block'"); assert.equal(calls("/api/login/wialon-token").length, before);
    });
    await check("fragment token precedence, callback loading, one exchange during effect replay and backend invalid-token handling", async () => {
      mode = "reject"; callbackExpected = tokenA; holdResponse(); const before = calls("/api/login/wialon-token").length;
      await navigate("/wialon-callback.html", { hash: "#access_token=" + tokenA, search: "?access_token=" + tokenB });
      await wait("d.querySelector('#status').textContent==='Authenticating with Observer...'");
      assert.equal(calls("/api/login/wialon-token").length, before + 1); releaseResponse(); await wait("d.querySelector('#error').textContent==='Fixture token invalid'");
      assert.equal(await evaluate("return d.querySelector('#loader').style.display==='none' && d.querySelector('#status').style.display==='none' && d.querySelector('#retry').style.display==='block';"), true);
    });
    await check("query fallback, encoded tokens, malformed response, server message, network failure and secret redaction", async () => {
      for (const [nextMode, hash, search, expectedToken, expectedError] of [
        ["reject", "#other=value", "?access_token=" + tokenB, tokenB, "Fixture token invalid"],
        ["message", "#access_token=", "?access_token=" + tokenB, tokenB, "Fixture callback denied"],
        ["malformed", "#access_token=" + tokenA, "", tokenA, "invalid response"],
        ["network", "#access_token=" + tokenA, "", tokenA, "fetch"],
        ["echo", "#access_token=" + encodeURIComponent(encodedToken), "", encodedToken, "[redacted]"],
      ]) {
        mode = nextMode; callbackExpected = expectedToken; const before = calls("/api/login/wialon-token").length;
        await navigate("/wialon-callback.html", { hash, search }); await wait(`d.querySelector('#error').style.display==='block' && d.querySelector('#error').textContent.toLowerCase().includes(${JSON.stringify(expectedError.toLowerCase())})`);
        assert.equal(calls("/api/login/wialon-token").length, before + 1);
        const visible = await evaluate("return d.body.textContent;"); assert.equal(secrets.some(secret => visible.includes(secret)), false, "secret absent from visible callback DOM");
      }
    });
    await check("successful fragment/query callbacks retain cookies, success presentation and replace navigation after the delay", async () => {
      for (const location of [{ hash: "#access_token=" + tokenA }, { search: "?access_token=" + tokenA }]) {
        mode = "success"; callbackExpected = tokenA; holdResponse(); const before = calls("/api/login/wialon-token").length;
        await navigate("/wialon-callback.html", location); await wait("d.querySelector('#status').textContent==='Authenticating with Observer...'");
        const historyBefore = await browser.send("Page.getNavigationHistory", {}, sid), released = Date.now(); releaseResponse();
        await wait("d.querySelector('#status')?.classList.contains('success')");
        assert.equal(await evaluate("return d.querySelector('#status').textContent;"), "Login successful. Opening Observer...");
        await wait("location.pathname==='/index.html' && document.querySelector('.operations-stats strong')?.textContent==='1'");
        assert.equal(Date.now() - released >= 400, true, "redirect delay retained");
        const historyAfter = await browser.send("Page.getNavigationHistory", {}, sid); assert.equal(historyAfter.entries.length, historyBefore.entries.length, "callback navigation replaces its history entry");
        assert.equal(calls("/api/login/wialon-token").length, before + 1);
      }
    });
    assert.equal(result.consoleLeaks, 0); assert.equal(result.urlLeaks, 0); assert.deepEqual(result.runtimeErrors, []);
    result.realAuthenticationAttempts = 0; result.realOAuthRequests = 0;
  } catch (error) { result.failure = sanitize(error.message); process.exitCode = 1; }
  finally {
    releaseResponse(); await browser.close();
    const report = sanitize(JSON.stringify(result, null, 2)); fs.writeFileSync(path.join(output, "results.json"), report);
    console.log(JSON.stringify({ output, passed: result.checks.length, apiRequestsIntercepted: result.api.length, comparisons: result.comparisons.length, consoleLeaks: result.consoleLeaks, urlLeaks: result.urlLeaks, runtimeErrors: result.runtimeErrors, failure: result.failure, realAuthenticationAttempts: result.realAuthenticationAttempts, realOAuthRequests: result.realOAuthRequests }, null, 2));
  }
})();
