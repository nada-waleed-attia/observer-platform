// EDIT BY NADA: Validate centralized synthetic fixture syntax, shared IDs and dashboard counter consistency.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";

const jsonDirectory = fileURLToPath(new URL("../integration/json/", import.meta.url));
const readJson = (name) => JSON.parse(readFileSync(join(jsonDirectory, name), "utf8"));
const require = createRequire(import.meta.url);

test("all central JSON files parse and synthetic fixture IDs agree", () => {
  const files = readdirSync(jsonDirectory).filter((name) => name.endsWith(".json"));
  assert.ok(files.length > 0);
  for (const file of files) assert.doesNotThrow(() => JSON.parse(readFileSync(join(jsonDirectory, file), "utf8")), file);

  const entities = readJson("fixture-entities.json");
  const fleet = readJson("fixture-fleet.json");
  const installations = readJson("fixture-installations.json");
  const maintenanceReports = readJson("fixture-maintenance-reports.json");
  const observerReports = readJson("fixture-observer-reports.json");
  const smsMessages = readJson("fixture-sms-messages.json");
  const units = new Map(entities.units.map((unit) => [unit.id, unit]));
  const companyIds = new Set(entities.companies.map((company) => company._id));
  const referencedUnitIds = [
    ...fleet.unitIds,
    ...installations.reports.flatMap((report) => report.items.map((item) => item.unitId)),
    ...maintenanceReports.reports.flatMap((report) => report.items.map((item) => item.unitId)),
    ...observerReports.reports.flatMap((report) => report.unitIds),
    ...smsMessages.messages.map((message) => message.unitId),
  ];
  assert.ok(referencedUnitIds.every((id) => units.has(id)), "all fixture references resolve to the shared unit directory");
  assert.ok([...installations.reports, ...maintenanceReports.reports].every((report) => companyIds.has(report.companyId)));
  // EDIT BY NADA: Keep shared-account totals separate from Admin fleet counters.
  const fleetUnits = entities.units.filter((unit) => fleet.unitIds.includes(unit.id));
  assert.equal(entities.units.length, 42);
  assert.equal(fleetUnits.length, 24);
  assert.equal(fleet.counters.totalUnits, fleetUnits.length);
  assert.equal(fleet.counters.onlineUnits, fleetUnits.filter((unit) => !unit.isOffline).length);
  assert.equal(fleet.counters.offlineUnits, fleetUnits.filter((unit) => unit.isOffline).length);
  assert.equal(fleet.counters.noDataUnits, fleetUnits.filter((unit) => unit.noData || !unit.lastMessageTime).length);
  assert.equal(fleet.counters.lowBatteryUnits, fleetUnits.filter((unit) => unit.batteryStatus === "low").length);
  assert.equal(fleet.counters.batteryZeroUnits, fleetUnits.filter((unit) => Number(unit.batteryVolts) === 0).length);
  assert.ok(smsMessages.messages.every((message) => /\+1 202-555-01\d\d/.test(message.recipient)));
});

test("six target domains contain browseable synthetic records", () => {
  const installs = readJson("fixture-installations.json").reports;
  const reports = readJson("fixture-maintenance-reports.json").reports;
  const messages = readJson("fixture-sms-messages.json").messages;
  assert.ok(readJson("fixture-fleet.json").unitIds.length > 3);
  assert.ok(readJson("fixture-observer-reports.json").reports.length >= 3);
  assert.ok(messages.length >= 3);
  assert.deepEqual(new Set(messages.map((message) => message.channel)), new Set(["sms", "whatsapp"]));
  assert.deepEqual(new Set(messages.map((message) => message.status)), new Set(["sent", "failed", "pending", "simulated"]));
  assert.ok(installs.length >= 3);
  assert.deepEqual(new Set(installs.map((report) => report.status)), new Set(["completed", "in_progress", "scheduled"]));
  assert.ok(reports.length >= 3);
  assert.ok(reports.some((report) => report.result === "Follow-up required"));
  assert.ok(readJson("fixture-maintenance.json").requests.length >= 2);
});

test("production cannot select the JSON provider or allow fixture mutations", () => {
  const ts = require("typescript");
  const source = readFileSync(new URL("../src/features/preview-data/dataMode.ts", import.meta.url), "utf8");
  const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const sandboxModule = { exports: {} };
  const sandbox = { module: sandboxModule, exports: sandboxModule.exports, process: { env: { NODE_ENV: "production" } } };
  runInNewContext(output, sandbox);
  assert.equal(sandboxModule.exports.isDevelopmentJsonMode(), false);
  sandbox.process.env.NODE_ENV = "development";
  assert.equal(sandboxModule.exports.isDevelopmentJsonMode(), true);
  sandbox.process.env.NEXT_PUBLIC_OBSERVER_DATA_PROVIDER = "backend";
  assert.equal(sandboxModule.exports.isDevelopmentJsonMode(), false);

  const previewProvider = readFileSync(new URL("../src/features/preview-data/PreviewDataProvider.tsx", import.meta.url), "utf8");
  const operationsApi = readFileSync(new URL("../src/features/operations/operations-api.ts", import.meta.url), "utf8");
  const reportApi = readFileSync(new URL("../src/features/maintenance-report/maintenance-report-api.ts", import.meta.url), "utf8");
  const observerPage = readFileSync(new URL("../src/features/observer-reports/ObserverReports.tsx", import.meta.url), "utf8");
  const smsPage = readFileSync(new URL("../src/features/sms/SmsWorkspace.tsx", import.meta.url), "utf8");
  assert.match(previewProvider, /if \(!isDevelopmentJsonMode\(\)\) throw new Error/);
  assert.match(operationsApi, /if \(isDevelopmentJsonMode\(\)\) throw unavailableFixtureMutation/);
  // EDIT BY NADA: Development Operation Reports use scoped browser-local persistence.
  assert.match(reportApi, /export const deleteReport = \(id: string\) => isDevelopmentJsonMode\(\) \? developmentJsonProvider\.deleteMaintenanceReport\(id\).*export const createReport = \(form: FormData\) => isDevelopmentJsonMode\(\) \? developmentJsonProvider\.createMaintenanceReport\(form\)/s);
  assert.match(observerPage, /isDevelopmentJsonMode\(\) \? <DevelopmentObserverReports \/> : <ReportSessionProvider>/);
  assert.match(smsPage, /isDevelopmentJsonMode\(\) \? <DevelopmentSmsWorkspace \/> : <ReportSessionProvider>/);
});
