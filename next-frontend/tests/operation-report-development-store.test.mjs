// EDIT BY NADA: Behavioral tests use in-memory storage only; real Development fixtures and browser data are never changed.
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

if (!globalThis.crypto) globalThis.crypto = webcrypto;
const source = readFileSync(new URL("../src/features/preview-data/operation-report-development-store.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const storeModule = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);

class MemoryStorage {
  values = new Map();
  getItem(key) { return this.values.get(key) ?? null; }
  setItem(key, value) { this.values.set(key, value); }
  removeItem(key) { this.values.delete(key); }
}
const item = { unitId: "SYN-UNIT-025", unitName: "Customer A vehicle", imei: "DEV-OP-IMEI-100001", serialNumber: "SERIAL-1", simNumber: "SIM-1", oldImei: "OLD-1", oldSerialNumber: "OLD-SERIAL-1", oldSimNumber: "OLD-SIM-1", notes: "Development test" };
const reportFor = (ownerId, accountId) => ({ ownerId, ownerRole: "customer", accountId, companyId: "SYN-COMPANY-001", companyName: "Synthetic Fleet Company", maintenanceDate: "2026-11-24", employeeName: "Development technician", jobTitle: "Field technician", createdByName: ownerId, items: [item], photos: [{ name: "proof.png", type: "image/png", dataUrl: "data:image/png;base64,AA==" }] });

test("two Development customers persist only their own isolated Operation Reports", () => {
  const storage = new MemoryStorage(), store = storeModule.operationReportStore(storage);
  const customerA = store.create(reportFor("SYN-USER-CUSTOMER-A", "SYN-ACCOUNT-002"));
  const customerB = store.create(reportFor("SYN-USER-CUSTOMER-B", "SYN-ACCOUNT-003"));
  assert.equal(store.list().length, 2);
  assert.equal(storeModule.operationReportsForDevelopmentIdentity(store.list(), { id: "SYN-USER-CUSTOMER-A", role: "customer", accountId: "SYN-ACCOUNT-002" }).map((report) => report._id)[0], customerA._id);
  assert.equal(storeModule.operationReportsForDevelopmentIdentity(store.list(), { id: "SYN-USER-CUSTOMER-B", role: "customer", accountId: "SYN-ACCOUNT-003" }).map((report) => report._id)[0], customerB._id);
  assert.equal(storeModule.operationReportStore(storage).list()[0].photos[0].name, "proof.png");
});

test("a Development customer cannot delete another customer's Operation Report", () => {
  const storage = new MemoryStorage(), store = storeModule.operationReportStore(storage);
  const customerA = store.create(reportFor("SYN-USER-CUSTOMER-A", "SYN-ACCOUNT-002"));
  const customerB = store.create(reportFor("SYN-USER-CUSTOMER-B", "SYN-ACCOUNT-003"));
  assert.equal(store.remove(customerB._id, "SYN-USER-CUSTOMER-A"), false);
  assert.equal(store.list().length, 2);
  assert.equal(store.remove(customerA._id, "SYN-USER-CUSTOMER-A"), true);
  assert.deepEqual(store.list().map((report) => report._id), [customerB._id]);
});

test("corrupt Development Operation Report storage is rejected without accepting data", () => {
  const storage = new MemoryStorage(); storage.setItem("observer-development-operation-reports-v1", "{invalid");
  assert.throws(() => storeModule.operationReportStore(storage).list(), /Saved Development Operation Report data is invalid/);
});
