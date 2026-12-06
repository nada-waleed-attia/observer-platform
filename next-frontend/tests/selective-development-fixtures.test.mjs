// EDIT BY NADA: Verify Development fixture boundaries, deduplication, and safe retry behavior.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import ts from "typescript";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const provider = read("../src/features/preview-data/PreviewDataProvider.tsx");
const adapter = read("../src/features/preview-data/developmentJsonProvider.ts");
const serverWorkflowStore = read("../src/lib/development-test-workflow-store.ts");
const compiled = ts.transpileModule(read("../src/features/preview-data/selective-fixture-loader.ts"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const compiledModule = { exports: {} };
new Function("module", "exports", compiled)(compiledModule, compiledModule.exports);
const { createSelectiveFixtureLoader } = compiledModule.exports;

function fixtureRequests(methodName) {
  const start = adapter.indexOf(`async ${methodName}(`);
  assert.notEqual(start, -1, `method ${methodName} exists`);
  const end = adapter.indexOf("\n  },", start);
  assert.notEqual(end, -1, `method ${methodName} has a complete body`);
  return [...adapter.slice(start, end).matchAll(/loadDevelopmentFixtures\(([^)]*)\)/g)]
    .flatMap((match) => [...match[1].matchAll(/"([^"]+)"/g)].map((key) => key[1]));
}

test("Development page methods request only their required fixture groups", () => {
  const browserFixtureFiles = [
    "fixture-entities.json",
    "fixture-fleet.json",
    "fixture-support-tickets.json",
    "fixture-support-ticket-details.json",
    "fixture-maintenance.json",
    "fixture-installations.json",
    "fixture-maintenance-reports.json",
    "fixture-operation-report-devices.json",
    "fixture-engineer-review.json",
    "fixture-observer-reports.json",
    "fixture-sms-messages.json",
    "fixture-sms-contacts.json",
    "fixture-sms-units.json",
    "fixture-sms-quota.json",
    "technical-support-test-customers.json",
    "technical-support-test-units.json",
    "technical-support-test-technicians.json",
    "fixture-admin-on-behalf-tickets.json",
    "fixture-auth-users.json",
  ];
  assert.deepEqual([...provider.matchAll(/import\("\.\.\/\.\.\/\.\.\/integration\/json\/([^"]+)"\)/g)].map((match) => match[1]), browserFixtureFiles);

  const expectedRequests = {
    loadUnit: ["fleet"],
    loadDashboard: ["fleet"],
    loadObserverReports: ["observerReports"],
    loadObserverReportCenter: ["observerReports"],
    loadSmsMessages: ["smsMessages"],
    loadSmsWorkspace: ["smsMessages", "smsContacts", "smsUnits", "smsQuota"],
    loadMaintenanceRequests: ["maintenance"],
    loadMaintenanceVehicles: [],
    loadInstallationCompanies: [],
    loadInstallationReports: ["installations"],
    loadInstallationUnits: [],
    loadMaintenanceReports: ["maintenanceReports"],
    loadMaintenanceReportCompanies: [],
    loadMaintenanceReportUnits: [],
    listCustomerTickets: ["entities", "support", "adminOnBehalfTickets"],
    loadCustomerTicketDetails: ["supportTicketDetails", "adminOnBehalfTickets"],
    loadTechnicalSupportWorkspace: ["entities", "support", "adminOnBehalfTickets", "authUsers", "technicalSupportTestCustomers", "technicalSupportTestUnits", "technicalSupportTestTechnicians"],
    loadEngineerReviewWorkspace: ["entities", "technicalSupportTestCustomers", "technicalSupportTestUnits"],
  };
  for (const [method, expected] of Object.entries(expectedRequests)) {
    assert.deepEqual(fixtureRequests(method), expected, method);
  }
  const technicalSupportMethod = adapter.slice(adapter.indexOf("async loadTechnicalSupportWorkspace("), adapter.indexOf("\n  async loadEngineerReviewWorkspace("));
  assert.match(technicalSupportMethod, /user\?\.role === "admin" && \(user\.email === "admin@gmail\.com" \|\| user\.id === "SYN-USER-WORKFLOW-REVIEW"\)\s*\?\s*await loadDevelopmentFixtures\("technicalSupportTestCustomers", "technicalSupportTestUnits", "technicalSupportTestTechnicians"\)/);
  assert.match(provider, /if \(!isDevelopmentJsonMode\(\)\) throw new Error/);
  assert.doesNotMatch(provider, /technical-support-test-assignments\.json|technical-support-test-workflow\.json/);
  assert.match(serverWorkflowStore, /technical-support-test-workflow\.json/);
  assert.match(serverWorkflowStore, /technical-support-test-assignments\.json/);
});

test("fixture requests import only the requested files and reuse loaded groups across Development pages", async () => {
  const calls = new Map();
  const loaders = Object.fromEntries(["entities", "fleet", "maintenance", "support"].map((key) => [
    key,
    async () => {
      calls.set(key, (calls.get(key) ?? 0) + 1);
      return { default: { key } };
    },
  ]));
  const load = createSelectiveFixtureLoader(loaders);

  assert.deepEqual(await load("entities", "fleet"), {
    entities: { key: "entities" },
    fleet: { key: "fleet" },
  });
  assert.deepEqual([...calls.keys()].sort(), ["entities", "fleet"]);
  await load("entities", "maintenance");
  assert.deepEqual([...calls.keys()].sort(), ["entities", "fleet", "maintenance"]);
  assert.equal(calls.get("entities"), 1);
  assert.equal(calls.get("support"), undefined);
});

test("concurrent requests for the same fixture share one import", async () => {
  let resolveFixture;
  let importCount = 0;
  const load = createSelectiveFixtureLoader({
    entities: () => {
      importCount += 1;
      return new Promise((resolve) => { resolveFixture = resolve; });
    },
  });

  const first = load("entities");
  const second = load("entities");
  await Promise.resolve();
  assert.equal(importCount, 1);
  resolveFixture({ default: { ready: true } });
  assert.deepEqual(await Promise.all([first, second]), [
    { entities: { ready: true } },
    { entities: { ready: true } },
  ]);
});

test("failed fixture imports reject visibly and can be retried", async () => {
  let attempts = 0;
  const load = createSelectiveFixtureLoader({
    entities: async () => {
      attempts += 1;
      if (attempts === 1) throw new Error("fixture unavailable");
      return { default: { recovered: true } };
    },
  });

  await assert.rejects(load("entities"), /fixture unavailable/);
  assert.deepEqual(await load("entities"), { entities: { recovered: true } });
  assert.equal(attempts, 2);
});
