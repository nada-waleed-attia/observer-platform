import test from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { typescriptLoader } from "./helpers/typescript-loader.mjs";
const { readPreviewSms, savePreviewSms, previewCycle, filterPreviewMessages, cairoDay } = typescriptLoader()("src/features/sms/development-sms-store.ts");
const json = name => JSON.parse(readFileSync(new URL('../integration/json/' + name, import.meta.url), 'utf8'));
const contacts = json('fixture-sms-contacts.json'), quota = json('fixture-sms-quota.json'), messages = json('fixture-sms-messages.json');
const seed = { fixtureRevision: quota.fixtureRevision, contacts: contacts.contacts, quota: quota.settings, attempts: [] };
const filters = { date: "", month: "2026-12", channel: "all", source: "all", status: "all" };
test("SMS JSON samples resolve shared accounts and units with unique reserved phone numbers", () => {
  const directory = json('fixture-entities.json'), units = json('fixture-sms-units.json').units;
  assert.equal(units.length, 12); assert.equal(contacts.contacts.length, 8); assert.equal(messages.messages.length, 28);
  const accounts = new Set(directory.accounts.map(row => row.id)), unitIds = new Set(units.map(row => row.id));
  for (const row of units) { assert.equal(directory.units.find(unit => unit.id === row.id)?.accountId, row.accountId); assert.match(row.mobileNumber, /^120255501\d\d$/); }
  for (const row of contacts.contacts) { assert.ok(accounts.has(row.accountId)); assert.match(row.phoneNumber, /^120255501\d\d$/); }
  assert.equal(new Set(contacts.contacts.map(row => row.phoneNumber)).size, contacts.contacts.length);
  assert.equal(new Set(units.map(row => row.mobileNumber)).size, units.length);
  assert.equal(new Set(messages.messages.map(row => row.id)).size, messages.messages.length);
  assert.ok(messages.messages.every(row => unitIds.has(row.unitId) && Number.isFinite(Date.parse(row.createdAt))));
  const cycle = previewCycle(quota.settings.renewalDay, new Date('2026-12-02T10:00:00Z'));
  const used = messages.messages.filter(row => ['sent', 'simulated'].includes(row.status) && cairoDay(row.createdAt) >= cycle.start && cairoDay(row.createdAt) < cycle.end).length;
  assert.ok(used > 0 && used < quota.settings.totalContracted);
});
test("preview contacts and quota persist per user, with corrupt data isolated and invalid settings rejected", () => {
  const values = new Map(), storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  const original = readPreviewSms(storage, "admin", seed); assert.equal(original.contacts.length, contacts.contacts.length); assert.deepEqual(original.quota, quota.settings);
  const saved = { ...original, contacts: [...original.contacts, { id: "test", name: "Private contact", phoneNumber: "12025550103", group: "Test" }], quota: { totalContracted: 2500, renewalDay: 20 } };
  savePreviewSms(storage, "admin", saved); assert.deepEqual(readPreviewSms(storage, "admin", seed), saved); assert.deepEqual(readPreviewSms(storage, "other", seed), original);
  for (const quota of [{ totalContracted: -1, renewalDay: 11 }, { totalContracted: 1000, renewalDay: 32 }, { totalContracted: 1.5, renewalDay: 10 }]) assert.throws(() => savePreviewSms(storage, "admin", { ...saved, quota }));
  assert.throws(() => savePreviewSms({ setItem() { throw Error("Storage unavailable"); } }, "admin", saved));
  assert.deepEqual(readPreviewSms(storage, "admin", { ...seed, fixtureRevision: "new-json-revision" }), { ...seed, fixtureRevision: "new-json-revision" });
  storage.setItem("observer:sms-preview:v1:admin", "invalid JSON"); assert.deepEqual(readPreviewSms(storage, "admin", seed), original);
});
test("quota cycles use Cairo dates and clamp late renewal days across short months", () => {
  assert.deepEqual(previewCycle(11, new Date("2026-12-02T10:00:00Z")), { start: "2026-11-11", end: "2026-12-11" });
  assert.deepEqual(previewCycle(11, new Date("2026-12-11T10:00:00Z")), { start: "2026-12-11", end: "2027-01-11" });
  assert.deepEqual(previewCycle(31, new Date("2027-02-28T10:00:00Z")), { start: "2027-02-28", end: "2027-03-31" });
  assert.equal(cairoDay("2026-12-01T22:30:00Z"), "2026-12-02");
});
test("history day overrides month and channel/source/status filters combine on exactly the exportable rows", () => {
  const rows = [{ id: "one", createdAt: "2026-12-02T10:00:00Z", channel: "sms", source: "manual", status: "simulated" }, { id: "two", createdAt: "2026-11-25T10:00:00Z", channel: "whatsapp", source: "saved_group", status: "failed" }, { id: "bad-date", createdAt: "invalid" }];
  assert.deepEqual(filterPreviewMessages(rows, filters).map(row => row.id), ["one"]);
  assert.deepEqual(filterPreviewMessages(rows, { ...filters, date: "2026-11-25", channel: "whatsapp", source: "saved_group", status: "failed" }).map(row => row.id), ["two"]);
  assert.deepEqual(filterPreviewMessages(rows, { ...filters, channel: "whatsapp" }), []);
});
