// EDIT BY NADA: Pure adapters use intercepted fetch fixtures only; no backend module is imported or service contacted.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {createHash} from "node:crypto";
import { typescriptLoader } from "./helpers/typescript-loader.mjs";
const api = typescriptLoader()("src/features/unit-detail/unit-api.ts");
const unit = { name: "Fixture vehicle", accountGroup: "Fixture fleet", status: "Offline", isOffline: true, lastMessageTime: "10/11/2026 14:00", offlineDays: 2, location: "30.000,31.000", batteryVolts: 0, deviceBatteryVolts: 3.7, batterySource: "fixture-sensor", batteryStatus: "zero", hasMileage: true, hasFuel: false };

test("offline duration uses the current time minus last message and ignores cached readings", () => {
  const now = Date.parse("2026-12-06T12:00:00Z");
  assert.equal(api.formatOfflineDuration({ isOffline:true, lastMessageTime:"2026-12-05T09:30:00Z", offlineDays:99, offlineDurationHours:1 },now), "1 day 2 hours 30 minutes");
  assert.equal(api.formatOfflineDuration({ isOffline:true, lastMessageAt:"2026-12-05T09:30:00Z", lastMessageTime:"12/5/2026, 11:30:00 AM" },now+60000), "1 day 2 hours 31 minutes");
  assert.equal(api.formatOfflineDuration({ isOffline:true, lastMessageTime:"2026-12-06T14:00:00+02:00" },now), "0 hours");
  assert.equal(api.formatOfflineDuration({ isOffline:false, offlineDays:7 },now), "0 hours");
  assert.equal(api.formatOfflineDuration({ noData:true, offlineDurationHours:72 },now), "\u2014");
  assert.equal(api.formatOfflineDuration({ isOffline:true, lastMessageTime:"2026-12-06T11:59:59Z" },now), "Less than a minute");
});
test("missing, invalid, ambiguous and future dates never invent an offline duration", () => {
  const now=Date.parse("2026-12-06T12:00:00Z");
  for(const value of [undefined,"invalid","10/11/2026 14:00","2026-12-07T00:00:00Z"]) assert.equal(api.formatOfflineDuration({isOffline:true,lastMessageTime:value,offlineDurationHours:72},now), "\u2014");
});
async function fixture(response, run) {
  const original = globalThis.fetch, calls = [];
  globalThis.fetch = async (url, init) => { calls.push({ url, init }); return typeof response === "function" ? response() : response; };
  try { await run(calls); } finally { globalThis.fetch = original; }
}
test("id query uses the first id, preserves string bytes and URLSearchParams decoding", () => {
  assert.equal(api.unitIdFromSearch("?id=00017&id=99"), "00017");
  assert.equal(api.unitIdFromSearch("?id=0"), "0");
  assert.equal(api.unitIdFromSearch("?id=&id=17"), "");
  assert.equal(api.unitIdFromSearch("?id=" + encodeURIComponent("unit / & +?% وحدة")), "unit / & +?% وحدة");
  assert.equal(api.unitIdFromSearch("?id=a+b"), "a b");
  assert.equal(api.unitIdFromSearch("?unitId=17"), null);
});
test("detail and export use exact encoded paths without numeric coercion or new query parameters", () => {
  for (const id of ["17", "00017", "0", "unit / & +?% وحدة"]) {
    assert.equal(api.unitUrl(id), `/api/units/${encodeURIComponent(id)}`);
    assert.equal(api.unitExportUrl(id), `/api/reports/export-unit/${encodeURIComponent(id)}`);
  }
  assert.equal(api.unitExportUrl(null), null); assert.equal(api.unitExportUrl(""), null);
});
test("authenticated admin/customer page permissions mirror existing FMS page gating", async () => {
  for (const user of [{ role: "admin" }, { role: "customer", permissions: { units: true } }]) await fixture(Response.json({ success: true, user }), async calls => {
    assert.deepEqual(await api.readUnitAccess(), { kind: "allowed", user });
    assert.equal(calls[0].url, "/api/me"); assert.equal(calls[0].init.credentials, "same-origin");
  });
  for (const user of [{ role: "customer" }, { role: "customer", permissions: { units: false } }]) await fixture(Response.json({ success: true, user }), async () => {
    assert.deepEqual(await api.readUnitAccess(), { kind: "redirect", destination: "/index.html" });
  });
});
test("all non-OK session responses redirect to login; malformed/transport failures cannot authorize", async () => {
  for (const status of [401, 403, 500]) await fixture(new Response(null, { status }), async () => {
    assert.deepEqual(await api.readUnitAccess(), { kind: "redirect", destination: "/login.html" });
  });
  await fixture(Response.json({ success: true }), async () => { await assert.rejects(api.readUnitAccess()); });
  await fixture(() => { throw new Error("Fixture transport failure"); }, async () => { await assert.rejects(api.readUnitAccess()); });
});
test("detail reads only the existing same-origin GET and preserves response fields without deriving new data", async () => {
  await fixture(Response.json({ success: true, unit }), async calls => {
    assert.deepEqual(await api.loadUnit("17"), { kind: "unit", unit });
    assert.equal(calls.length, 1); assert.equal(calls[0].url, "/api/units/17");
    assert.equal(calls[0].init.method, undefined); assert.equal(calls[0].init.body, undefined); assert.equal(calls[0].init.credentials, "same-origin");
  });
});
test("missing/empty ids do not request a detail endpoint", async () => {
  await fixture(() => { throw new Error("Unexpected fetch"); }, async calls => {
    for (const id of [null, ""]) assert.deepEqual(await api.loadUnit(id), { kind: "error", error: "No unit id provided in URL (?id=...)" });
    assert.equal(calls.length, 0);
  });
});
test("401 redirects; 403/404/500 and false success retain source error handling", async () => {
  await fixture(new Response(null, { status: 401 }), async () => { assert.deepEqual(await api.loadUnit("17"), { kind: "redirect", destination: "/login.html" }); });
  for (const status of [403, 404, 500]) await fixture(Response.json({ success: false, error: "Fixture unavailable" }, { status }), async () => {
    assert.deepEqual(await api.loadUnit("17"), { kind: "error", error: "Fixture unavailable" });
  });
  await fixture(Response.json({ success: false }), async () => { assert.deepEqual(await api.loadUnit("17"), { kind: "error", error: "Failed to load unit" }); });
});
test("malformed JSON, absent unit data and transport failure use the original generic loading error", async () => {
  for (const value of ["invalid JSON", "null", JSON.stringify({ success: true }), JSON.stringify({ success: true, unit: null })]) await fixture(new Response(value), async () => {
    assert.deepEqual(await api.loadUnit("17"), { kind: "error", error: "Error loading unit data" });
  });
  await fixture(() => { throw new Error("Fixture offline"); }, async () => { assert.deepEqual(await api.loadUnit("17"), { kind: "error", error: "Error loading unit data" }); });
});
test("raw timestamps, offline days, coordinates, voltage text, zero styling and Yes/No sensor flags match production", () => {
  assert.deepEqual(api.unitFields(unit), { name: "Fixture vehicle", account: "Fixture fleet", status: "Offline", statusClass: "offline", lastMessage: "10/11/2026 14:00", offlineDays: "2", location: "30.000,31.000", battery: "0 V", deviceBattery: "3.7 V", batterySource: "fixture-sensor", batteryZero: true, mileage: "Yes", fuel: "No" });
  const absent = api.unitFields({ batteryVolts: null, deviceBatteryVolts: "", batterySource: "", hasMileage: false });
  assert.equal(absent.battery, "null V"); assert.equal(absent.deviceBattery, " V"); assert.equal(absent.batterySource, "none"); assert.equal(absent.mileage, "No");
  assert.equal(api.unitFields({ batteryVolts: 0, batteryStatus: "normal" }).batteryZero, false);
});
// EDIT BY NADA: Regression coverage distinguishes nullable innerText fields from the original voltage interpolation and source fallback.
test("nullable text fields match DOM innerText without changing voltage formatting or undefined/zero values", () => {
  for (const [property, output] of [["name", "name"], ["accountGroup", "account"], ["status", "status"], ["lastMessageTime", "lastMessage"], ["offlineDays", "offlineDays"], ["location", "location"]]) {
    assert.equal(api.unitFields({ [property]: null })[output], "");
    assert.equal(api.unitFields({ [property]: undefined })[output], "undefined");
    assert.equal(api.unitFields({ [property]: "" })[output], "");
    assert.equal(api.unitFields({ [property]: 0 })[output], "0");
  }
  for (const [value, expected] of [[null, "null V"], [undefined, "undefined V"], ["", " V"], [0, "0 V"]]) {
    const values = api.unitFields({ batteryVolts: value, deviceBatteryVolts: value });
    assert.equal(values.battery, expected); assert.equal(values.deviceBattery, expected);
  }
});
test("production CSS is unchanged beneath the marker; existing Units/report link encoders remain present", () => {
  // EDIT BY NADA: Preserve the local legacy backup without reading outside next-frontend.
  assert.equal(createHash("sha256").update(readFileSync(new URL("../public/observer-assets/unit-original.css",import.meta.url))).digest("hex"),"dc188b1eb3fba42efe7c9276fd539b430215ea033e5fbd12ed690341caefb0ac");
  const links = ["all-units/AllUnits.tsx", "operational-reports/OperationalReport.tsx", "observer-reports/ReportViewer.tsx"];
  for (const name of links) {
    const code = readFileSync(new URL("../src/features/" + name, import.meta.url), "utf8");
    assert.match(code, /\/unit\.html\?id=\$\{encodeURIComponent\((?:String\(unit\.id\)|unit\.id)\)\}/);
  }
});
