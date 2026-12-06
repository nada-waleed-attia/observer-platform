// EDIT BY NADA: Diagnose existing SMS routing with pure configuration and in-memory fetch doubles; no backend target or fallback is enabled.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { createRequire } from "node:module";
import ts from "typescript";
import { stagingRewrites } from "../src/lib/staging-connection.mjs";
// EDIT BY NADA: Use installed Next path matching/destination expansion without a server or network transport.
const require = createRequire(import.meta.url);
const { getPathMatch } = require("next/dist/shared/lib/router/utils/path-match.js");
const { prepareDestination } = require("next/dist/shared/lib/router/utils/prepare-destination.js");
const origin = "http://127.0.0.1:45555";
const isolated = { OBSERVER_EXPRESS_ORIGIN: origin, OBSERVER_STAGING_ISOLATED: "true", PORT: "3001" };
const smsPaths = ["/api/me", "/api/logout", "/api/sms/units", "/api/contacts/groups", "/api/contacts", "/api/contacts/:id", "/api/sms/send", "/api/sms/report", "/api/sms/report/export", "/api/sms/quota-settings", "/api/sms/status", "/api/server-ip"];
function resolve(rules, address) {
  const url = new URL(address, "http://next.test.invalid");
  for (const rule of rules) {
    const params = getPathMatch(rule.source)(url.pathname);
    if (params) return prepareDestination({ destination: rule.destination, params, query: Object.fromEntries(url.searchParams), appendParamsToQuery: false }).parsedDestination;
  }
}
const source = readFileSync(new URL("../src/features/observer-reports/report-api.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const session = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);
// EDIT BY NADA: Execute the existing SMS adapters only with in-memory fetch doubles.
const smsSource = readFileSync(new URL("../src/features/sms/sms-api.ts", import.meta.url), "utf8");
const smsCompiled = ts.transpileModule(smsSource, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const sms = await import(`data:text/javascript;base64,${Buffer.from(smsCompiled).toString("base64")}`);
async function fixture(response, run) {
  const original = globalThis.fetch, calls = [];
  globalThis.fetch = async (url, init) => { calls.push({ url, init }); return typeof response === "function" ? response() : response; };
  try { await run(calls); } finally { globalThis.fetch = original; }
}
test("SMS uses the existing shared session reader and same-origin GET /api/me", async () => {
  const workspace = readFileSync(new URL("../src/features/sms/SmsWorkspace.tsx", import.meta.url), "utf8");
  const provider = readFileSync(new URL("../src/features/observer-reports/ReportSession.tsx", import.meta.url), "utf8");
  assert.match(workspace, /<ReportSessionProvider>/); assert.match(provider, /readReportSession/);
  await fixture(Response.json({ success: true, user: { role: "customer", permissions: { sms: true } } }), async calls => {
    const response = await session.readReportSession(true); assert.equal(response.user.role, "customer");
    assert.equal(calls.length, 1); assert.equal(calls[0].url, "/api/me"); assert.equal(calls[0].init.method, undefined);
    assert.equal(calls[0].init.credentials, "same-origin"); assert.equal(calls[0].init.body, undefined);
  });
});
test("unset target produces no API rewrites and the example filename does not enable a connection", () => {
  assert.deepEqual(stagingRewrites({}), []);
  assert.deepEqual(stagingRewrites({ OBSERVER_EXPRESS_ORIGIN: "", OBSERVER_STAGING_ISOLATED: "false" }), []);
  const config = readFileSync(new URL("../next.config.ts", import.meta.url), "utf8");
  assert.match(config, /afterFiles:\s*stagingRewrites\(\)/);
  assert.equal(existsSync(new URL("../src/app/api/me/route.ts", import.meta.url)), false);
  const example = readFileSync(new URL("../staging.env.example", import.meta.url), "utf8");
  assert.match(example, /OBSERVER_EXPRESS_ORIGIN=\s*\r?\n/);
});
test("only explicitly approved isolated configuration maps GET /api/me to the identical Express path", () => {
  // EDIT BY NADA: This is an in-memory function argument, not an environment setting, listening port or approved deployment target.
  const origin = "http://127.0.0.1:45555";
  assert.throws(() => stagingRewrites({ OBSERVER_EXPRESS_ORIGIN: origin }), /isolation/);
  const rules = stagingRewrites({ OBSERVER_EXPRESS_ORIGIN: origin, OBSERVER_STAGING_ISOLATED: "true", PORT: "3001" });
  assert.deepEqual(rules.find(rule => rule.source === "/api/me"), { source: "/api/me", destination: origin + "/api/me" });
  assert.equal(rules.some(rule => /sms|whatsapp|wialon/.test(rule.source)), false);
});
test("Next HTML 404 remains a rejected session request, without fake user data or fallback endpoints", async () => {
  await fixture(new Response("<html>This page could not be found.</html>", { status: 404, headers: { "Content-Type": "text/html" } }), async calls => {
    await assert.rejects(session.readReportSession(true), error => error.status === 404 && error.message === "Reports are temporarily unavailable. Please retry.");
    assert.equal(calls.length, 1); assert.equal(calls[0].url, "/api/me");
  });
});
test("401, 403 and transport failures cannot become authenticated sessions", async () => {
  for (const status of [401, 403]) await fixture(Response.json({ success: false }, { status }), async () => {
    await assert.rejects(session.readReportSession(true), error => error.status === status);
  });
  await fixture(() => { throw new Error("Fixture unavailable"); }, async () => { await assert.rejects(session.readReportSession(true), /could not be reached/); });
});
test("explicit retry rereads the existing endpoint after 404, rather than caching success or guessing another origin", async () => {
  await fixture(new Response(null, { status: 404 }), async () => { await assert.rejects(session.readReportSession(true)); });
  await fixture(Response.json({ success: true, user: { role: "customer", permissions: { sms: true } } }), async calls => {
    assert.equal((await session.readReportSession(true)).user.role, "customer");
    assert.equal(calls.length, 1); assert.equal(calls[0].url, "/api/me");
  });
});

// EDIT BY NADA: The opt-in extends only SMS paths; the unchanged existing workspace rules remain in place.
test("SMS opt-in adds exactly ten verified paths and leaves all twelve existing rewrites identical", () => {
  const original = stagingRewrites(isolated);
  const enabled = stagingRewrites({ ...isolated, OBSERVER_STAGING_SMS_ENABLED: "true" });
  // EDIT BY NADA: Pin the pre-existing workspace contract so SMS cannot silently remove, reorder or broaden its routes.
  assert.deepEqual(original.map(rule => rule.source), ["/api/me", "/api/logout", "/api/dashboard", "/api/reports/view", "/api/reports/view-sensors", "/api/reports/export", "/api/reports/export-sensors", "/api/reports/export-pdf", "/api/maintenance", "/api/maintenance/:path*", "/api/installations", "/api/installations/:path*"]);
  assert.equal(original.length, 12); assert.equal(enabled.length, 22);
  assert.deepEqual(enabled.slice(0, original.length), original);
  const additions = enabled.filter(rule => !original.some(existing => existing.source === rule.source));
  assert.deepEqual(additions.map(rule => rule.source), smsPaths.filter(source => !["/api/me", "/api/logout"].includes(source)));
  assert.equal(new Set(enabled.map(rule => rule.source)).size, enabled.length);
  for (const rule of additions) assert.equal(rule.destination, origin + rule.source);
  for (const value of [undefined, "", "false", "TRUE", "1"]) assert.deepEqual(stagingRewrites({ ...isolated, OBSERVER_STAGING_SMS_ENABLED: value }), original);
});

test("SMS opt-in cannot enable a connection without a target and explicit isolation approval", () => {
  assert.deepEqual(stagingRewrites({ OBSERVER_STAGING_SMS_ENABLED: "true" }), []);
  assert.deepEqual(stagingRewrites({ OBSERVER_STAGING_SMS_ENABLED: "true", OBSERVER_EXPRESS_ORIGIN: "  ", OBSERVER_STAGING_ISOLATED: "true" }), []);
  for (const approval of [undefined, "false", "TRUE", "1"]) assert.throws(() => stagingRewrites({ ...isolated, OBSERVER_STAGING_ISOLATED: approval, OBSERVER_STAGING_SMS_ENABLED: "true" }), /isolation/);
  for (const target of ["http://localhost:45555", "https://production.invalid", "http://127.0.0.1:3001", "http://127.0.0.1:45555/other", "http://127.0.0.1:45555?other=1", "http://127.0.0.1:45555#other", "http://test:invalid@127.0.0.1:45555", "file:///isolated"]) {
    assert.throws(() => stagingRewrites({ ...isolated, OBSERVER_EXPRESS_ORIGIN: target, OBSERVER_STAGING_SMS_ENABLED: "true" }));
  }
});

test("installed Next matcher resolves every SMS dependency to the exact configured Express origin and path", () => {
  const rules = stagingRewrites({ ...isolated, OBSERVER_STAGING_SMS_ENABLED: "true" });
  for (const address of smsPaths.map(path => path.replace(":id", "fixture-contact"))) {
    const target = resolve(rules, address);
    assert.ok(target, address);
    assert.equal(target.protocol, "http:"); assert.equal(target.hostname, "127.0.0.1"); assert.equal(target.port, "45555");
    assert.equal(target.pathname, address); assert.deepEqual(target.query, {});
  }
  for (const address of ["/api/contacts?group=Ops%20%26%20Field", "/api/sms/report?date=2026-11-10&channel=whatsapp&source=alert", "/api/sms/report/export?month=2026-11&format=pdf&lang=ar&download=1", "/api/me?destination=https%3A%2F%2Funapproved.invalid"]) {
    const url = new URL(address, "http://next.test.invalid"), target = resolve(rules, address);
    assert.equal(target.hostname, "127.0.0.1"); assert.equal(target.port, "45555");
    assert.equal(target.pathname, url.pathname); assert.deepEqual(target.query, Object.fromEntries(url.searchParams));
  }
});

test("SMS opt-in cannot capture unrelated APIs, unknown SMS operations, nested contacts or page URLs", () => {
  const rules = stagingRewrites({ ...isolated, OBSERVER_STAGING_SMS_ENABLED: "true" });
  for (const address of ["/api/admin/users", "/api/login", "/api/login/wialon-token", "/api/wialon-oauth-url", "/api/wialon-reports", "/api/units/17", "/api/unknown", "/api/sms", "/api/sms/unknown", "/api/sms/send/extra", "/api/sms/report/export/extra", "/api/contacts/a/b", "/api/server-ip/extra", "/sms.html", "/units.html", "/index.html", "/maintenance.html"]) assert.equal(resolve(rules, address), undefined, address);
  const original = stagingRewrites(isolated);
  for (const address of ["/api/dashboard", "/api/reports/view?filter=all", "/api/maintenance", "/api/maintenance/fixture", "/api/installations", "/api/installations/fixture"]) assert.deepEqual(resolve(rules, address), resolve(original, address));
});

test("all real SMS adapters, both message channels and six export URLs resolve through the opt-in without changing credentials", async () => {
  const rules = stagingRewrites({ ...isolated, OBSERVER_STAGING_SMS_ENABLED: "true" });
  await fixture(() => Response.json({ success: true, user: { role: "customer", permissions: { sms: true } } }), async calls => {
    await session.readReportSession(true);
    await sms.loadUnits(); await sms.loadGroups(); await sms.loadContacts(); await sms.loadContacts("Ops & Field");
    await sms.addContact({ name: "Fixture", phoneNumber: "TEST_ONLY", group: "General" }); await sms.deleteContact("fixture-contact");
    for (const channel of ["sms", "whatsapp"]) await sms.sendMessage({ numbers: "TEST_ONLY", text: "Fixture, never delivered", unitId: "", unitName: "", channel });
    await sms.loadQuota(); await sms.saveQuota({ totalContracted: "5000", renewalDay: "11" });
    await sms.loadStatus(); await sms.loadServerIp(); await sms.logout();
    const filters = { date: "2026-11-10", month: "2026-11", channel: "sms", source: "manual" };
    await sms.loadReport(filters);
    assert.equal(calls.length, 15);
    for (const { url, init } of calls) {
      const target = resolve(rules, url);
      assert.ok(target, url); assert.equal(target.hostname, "127.0.0.1"); assert.equal(target.port, "45555");
      assert.equal(target.pathname, new URL(url, origin).pathname);
      assert.equal(init.credentials, "same-origin"); assert.equal(init.redirect, "error");
    }
    for (const lang of ["en", "ar"]) for (const [format, download] of [["xlsx", false], ["pdf", false], ["pdf", true]]) {
      const target = resolve(rules, sms.exportUrl(filters, format, lang, download));
      assert.equal(target.pathname, "/api/sms/report/export"); assert.equal(target.hostname, "127.0.0.1"); assert.equal(target.port, "45555");
      assert.equal(target.query.format, format); assert.equal(target.query.lang, lang);
      assert.equal(target.query.download, format === "xlsx" || download ? "1" : undefined);
    }
  });
});

test("SMS read and mutation adapters preserve permission failures instead of fabricating successful actions", async () => {
  for (const status of [401, 403]) await fixture(() => Response.json({ success: false, error: `Fixture denied ${status}` }, { status }), async () => {
    for (const action of [sms.loadUnits, sms.loadGroups, sms.loadContacts, sms.loadQuota, sms.loadStatus, sms.loadServerIp,
      () => sms.addContact({ name: "Fixture", phoneNumber: "TEST_ONLY", group: "General" }),
      () => sms.deleteContact("fixture-contact"),
      () => sms.sendMessage({ numbers: "TEST_ONLY", text: "Fixture", unitId: "", unitName: "", channel: "sms" }),
      () => sms.saveQuota({ totalContracted: "1", renewalDay: "11" })]) await assert.rejects(action(), new RegExp(`Fixture denied ${status}`));
  });
});
