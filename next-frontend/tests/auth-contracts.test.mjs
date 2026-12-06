// EDIT BY NADA: In-memory authentication fixtures only; generated test inputs are never printed or sent to a service.
import assert from "node:assert/strict";
import { randomBytes, createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/features/auth/auth-api.ts", import.meta.url), "utf8");
const login = readFileSync(new URL("../src/features/auth/Login.tsx", import.meta.url), "utf8");
const header = readFileSync(new URL("../src/components/ObserverGlobalHeader.tsx", import.meta.url), "utf8");
const account = readFileSync(new URL("../src/features/auth/AccountProfile.tsx", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const api = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);
const secret = () => randomBytes(24).toString("hex");
async function fixture(response, run) {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => { calls.push({ url, init }); return typeof response === "function" ? response() : response; };
  try { await run(calls); } finally { globalThis.fetch = original; }
}

test("credentials use the existing JSON endpoint, username trimming, unmodified password and cookie policy", async () => {
  const password = " " + secret() + " ";
  await fixture(Response.json({ success: true }), async calls => {
    await api.credentialsLogin("  Fixture User  ", password);
    assert.equal(calls.length, 1); const call = calls[0], body = JSON.parse(call.init.body);
    assert.equal(call.url, "/api/login"); assert.equal(call.init.method, "POST");
    assert.deepEqual(Object.keys(body).sort(), ["password", "username"]);
    assert.equal(body.username === "Fixture User", true); assert.equal(body.password === password, true, "password bytes preserved");
    assert.equal(call.init.credentials, "same-origin"); assert.equal(call.init.headers["Content-Type"], "application/json");
  });
});
test("credentials failures preserve server errors and never return an authenticated user locally", async () => {
  for (const status of [400, 401, 500]) await fixture(Response.json({ success: false, error: "Fixture login rejected" }, { status }), async () => {
    await assert.rejects(api.credentialsLogin("Fixture", secret()), /Fixture login rejected/);
  });
  await fixture(Response.json({ success: false, useWialonOAuth: true, error: "Use Login with Wialon" }, { status: 400 }), async () => {
    await assert.rejects(api.credentialsLogin("Fixture", secret()), /Use Login with Wialon/);
  });
});
test("Wialon initiation uses only the exact URL returned by the established endpoint", async () => {
  const url = "https://oauth-fixture.invalid/login.html?fixture=" + randomBytes(8).toString("hex");
  await fixture(Response.json({ success: true, url }), async calls => {
    assert.equal(await api.wialonLoginUrl() === url, true, "server URL retained verbatim");
    assert.equal(calls.length, 1); assert.equal(calls[0].url, "/api/wialon-oauth-url");
    assert.equal(calls[0].init.method, undefined); assert.equal(calls[0].init.body, undefined);
    assert.equal(calls[0].init.credentials, "same-origin");
  });
  await fixture(Response.json({ success: false, error: "Fixture OAuth configuration missing" }, { status: 500 }), async () => {
    await assert.rejects(api.wialonLoginUrl(), /configuration missing/);
  });
});
// EDIT BY NADA: The redesigned form stays on the existing contracts and leaves Wialon credentials on Wialon's secure page.
test("Wialon credentials are entered on Wialon's page, with Observer account login kept separate", () => {
  assert.match(login, /Continue with Wialon/);
  assert.match(login, /Wialon users enter their email and password on Wialon.s secure page/);
  assert.match(login, /password is never shared with Observer/);
  assert.match(login, /Username or email/);
  assert.match(login, /auth-password-toggle/);
  assert.match(login, /type=\{passwordVisible \? "text" : "password"\}/);
});

// EDIT BY NADA: The global account UI may read the existing session and logout endpoint, but must not invent a backend profile/settings contract.
test("account menu and profile reuse only the existing session and logout contracts", () => {
  assert.match(header, /readReportSession/);
  assert.match(header, /fetch\("\/api\/logout"/);
  assert.match(header, /href="\/account.html"/);
  assert.match(header, /pointerdown/);
  assert.match(header, /event.key === "Escape"/);
  assert.match(account, /readReportSession\(true\)/);
  assert.match(account, /Account details are managed by your Observer Fleet administrator/);
  assert.doesNotMatch(account, /fetch\(|settings|password/i);
});

// EDIT BY NADA: Both public login portals omit the authenticated header.
test("login branding uses the supplied mark and both login portals hide the authenticated header", () => {
  const frame = readFileSync(new URL("../src/features/auth/AuthFrame.tsx", import.meta.url), "utf8");
  assert.match(frame, /observer-assets\/auth\/login-logo\.png/);
  assert.match(frame, /<strong>OBSERVER<\/strong>/);
  assert.match(header, /pathname === "\/login\.html"/);
  assert.match(header, /pathname === "\/employee-login\.html"/);
});
test("malformed and executable OAuth destinations cannot become redirects", async () => {
  for (const url of [undefined, "", "not a URL", "javascript:alert(1)", "data:text/html,test", `https://fixture:${secret()}@oauth-fixture.invalid/`]) {
    await fixture(Response.json({ success: true, url }), async () => { await assert.rejects(api.wialonLoginUrl(), /not configured/); });
  }
});
test("callback extraction matches fragment-first/query fallback and URLSearchParams decoding without invented token grammar", () => {
  const fragment = secret(), query = secret();
  assert.equal(api.callbackAccessToken("#access_token=" + fragment, "?access_token=" + query) === fragment, true);
  assert.equal(api.callbackAccessToken("", "?access_token=" + query) === query, true);
  assert.equal(api.callbackAccessToken("#access_token=", "?access_token=" + query) === query, true);
  assert.equal(api.callbackAccessToken("#other=value", "?access_token=" + query) === query, true);
  assert.equal(api.callbackAccessToken("#access_token=" + encodeURIComponent(fragment + "+/="), "") === fragment + "+/=", true);
  assert.equal(api.callbackAccessToken("#access_token=" + fragment + "&access_token=" + query, "") === fragment, true);
  for (const [hash, search] of [["", ""], ["#access_token=", "?access_token="], ["#token=value", "?error=denied"]]) assert.equal(api.callbackAccessToken(hash, search), null);
});
test("callback posts only access_token with credentials include and checks both HTTP status and success", async () => {
  const token = secret();
  await fixture(Response.json({ success: true }), async calls => {
    await api.exchangeWialonToken(token); const { url, init } = calls[0], body = JSON.parse(init.body);
    assert.equal(url, "/api/login/wialon-token"); assert.equal(init.method, "POST"); assert.equal(init.credentials, "include");
    assert.deepEqual(Object.keys(body), ["access_token"]); assert.equal(body.access_token === token, true);
  });
  await fixture(Response.json({ success: true }, { status: 401 }), async () => { await assert.rejects(api.exchangeWialonToken(token), /Login failed \(401\)/); });
  await fixture(Response.json({ success: false, error: "Fixture token invalid" }, { status: 401 }), async () => { await assert.rejects(api.exchangeWialonToken(token), /Fixture token invalid/); });
  await fixture(Response.json({ success: false, message: "Fixture access denied" }, { status: 403 }), async () => { await assert.rejects(api.exchangeWialonToken(token), /Fixture access denied/); });
});
test("malformed/non-JSON responses and transport failures do not create login success", async () => {
  for (const response of ["<html>Not connected</html>", "{invalid", "null", "[]"]) {
    await fixture(() => new Response(response), async () => {
      await assert.rejects(api.credentialsLogin("Fixture", secret()), /invalid response/);
      await assert.rejects(api.wialonLoginUrl(), /invalid response/);
      await assert.rejects(api.exchangeWialonToken(secret()), /invalid response/);
    });
  }
  await fixture(() => { throw new TypeError("Fixture network unavailable"); }, async () => {
    await assert.rejects(api.credentialsLogin("Fixture", secret()), /network unavailable/);
    await assert.rejects(api.exchangeWialonToken(secret()), /network unavailable/);
  });
});
test("error rendering redacts literal and encoded submitted secrets, including malicious HTML as text", async () => {
  const value = secret() + "+ /=<>";
  const text = `<script>fixture</script> ${value} ${encodeURIComponent(value)} ${encodeURI(value)} ${new URLSearchParams({ value }).toString().slice(6)}`;
  const safe = api.safeAuthMessage(text, "Fallback", [value]);
  assert.equal(safe.includes(value), false); assert.equal(safe.includes(encodeURIComponent(value)), false);
  assert.equal(safe.includes("[redacted]"), true); assert.equal(api.safeAuthMessage({}, "Fallback"), "Fallback");
  await fixture(Response.json({ success: false, error: text }, { status: 401 }), async () => {
    for (const operation of [() => api.credentialsLogin("Fixture", value), () => api.exchangeWialonToken(value)]) {
      const error = await operation().then(() => null, cause => cause);
      assert.equal(Boolean(error && !error.message.includes(value) && !error.message.includes(encodeURIComponent(value))), true, "secret absent from thrown error");
    }
  });
  await fixture(() => { throw new Error(value); }, async () => {
    const error = await api.exchangeWialonToken(value).then(() => null, cause => cause);
    assert.equal(Boolean(error && !error.message.includes(value)), true);
  });
});
// EDIT BY NADA: Verify retained frontend copies locally; never read files outside the authorized frontend directory.
test("retained auth CSS/assets are unchanged; redirect and callback delay remain exact", () => {
  for(const [path,hash] of [["public/observer-assets/auth/login-original.css","ef0b9bd2b8396e9dcd7063f0dc3bf4486508bb01afd3fca0e34bbe80e450387a"],["public/observer-assets/auth/wialon-callback-original.css","0e20d1876f74f8520ed19a4ef039c6181c9cee06aacf70f01125ac1347ce1b36"],["public/observer-assets/auth/login-logo.png","70dc118568bdfd6fa846c34d4b1c27186d255a33a877367c2c5895b8ce20049b"],["public/assets/login-bg-reference.jpg","c6467af87ce1fac37eb95ab6c75074a95c571d594fa6108427ad6078f501fe9d"]]) assert.equal(createHash("sha256").update(readFileSync(new URL("../"+path,import.meta.url))).digest("hex"),hash);
  assert.equal(api.AUTH_DESTINATION,"/index.html");assert.equal(api.CALLBACK_REDIRECT_DELAY,400);
});

test("authentication components contain markers and no logging, browser storage, reset workflow or embedded secrets", () => {
  for (const name of ["auth-api.ts", "Login.tsx", "WialonCallback.tsx", "AuthFrame.tsx"]) {
    const code = readFileSync(new URL(`../src/features/auth/${name}`, import.meta.url), "utf8");
    assert.match(code, /EDIT BY NADA/); assert.doesNotMatch(code, /console\.|localStorage|sessionStorage|reset-password\.html|dangerouslySetInnerHTML/);
  }
});
