// EDIT BY NADA: Verify Development account scoping with fixture-only identities and records; no browser storage or ticket writes.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";
import { typescriptLoader } from "./helpers/typescript-loader.mjs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const scopeSource = read("../src/features/preview-data/customer-data-scope.ts");
const providerSource = read("../src/features/preview-data/developmentJsonProvider.ts");
const gateSource = read("../src/features/auth/DevelopmentCustomerAccessGate.tsx");
const sidebarSource = read("../src/features/all-units/AllUnitsSidebar.tsx");
const layoutSource = read("../src/app/layout.tsx");
const authFixture = JSON.parse(read("../integration/json/fixture-auth-users.json"));
const entitiesFixture = JSON.parse(read("../integration/json/fixture-entities.json"));

function loadCommonJs(source, localRequire = () => { throw new Error("Unexpected module dependency."); }, globals = {}) {
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const commonJsModule = { exports: {} };
  vm.runInNewContext(output, { module: commonJsModule, exports: commonJsModule.exports, require: localRequire, ...globals });
  return commonJsModule.exports;
}

const scope = loadCommonJs(scopeSource);
const loadDependency = typescriptLoader();
const userA = authFixture.users.find((user) => user.id === "SYN-USER-CUSTOMER-A");
const userB = authFixture.users.find((user) => user.id === "SYN-USER-CUSTOMER-B");
const unitsA = entitiesFixture.units.filter((unit) => unit.accountId === userA.accountId);
const unitsB = entitiesFixture.units.filter((unit) => unit.accountId === userB.accountId);

test("Customer A and B resolve distinct unit scopes in both directions", () => {
  assert.ok(userA?.role === "customer" && userA.accountId);
  assert.ok(userB?.role === "customer" && userB.accountId);
  assert.notEqual(userA.accountId, userB.accountId);
  assert.ok(unitsA.length > 0);
  assert.ok(unitsB.length > 0);
  assert.deepEqual(Array.from(scope.unitsForDevelopmentIdentity(entitiesFixture.units, userA), (unit) => unit.id), unitsA.map((unit) => unit.id));
  assert.deepEqual(Array.from(scope.unitsForDevelopmentIdentity(entitiesFixture.units, userB), (unit) => unit.id), unitsB.map((unit) => unit.id));
  assert.equal(scope.unitsForDevelopmentIdentity(entitiesFixture.units, userA).some((unit) => unit.accountId === userB.accountId), false);
  assert.equal(scope.unitsForDevelopmentIdentity(entitiesFixture.units, userB).some((unit) => unit.accountId === userA.accountId), false);
});

test("Missing, invalid, and ordinary Technician identities fail closed while Admin keeps all units", () => {
  assert.deepEqual(Array.from(scope.unitsForDevelopmentIdentity(entitiesFixture.units, null)), []);
  assert.deepEqual(Array.from(scope.unitsForDevelopmentIdentity(entitiesFixture.units, { id: "unknown", role: "customer" })), []);
  assert.deepEqual(Array.from(scope.unitsForDevelopmentIdentity(entitiesFixture.units, { id: "tech", role: "technician", accountId: userA.accountId })), []);
  assert.equal(scope.unitsForDevelopmentIdentity(entitiesFixture.units, { id: "admin", role: "admin" }).length, entitiesFixture.units.length);
  assert.deepEqual(Array.from(scope.recordsForDevelopmentIdentity([{ accountId: userA.accountId }, { accountId: userB.accountId }], null)), []);
});

test("direct ticket access requires the authenticated customer, matching account, and owned units", () => {
  const unitA = unitsA[0];
  const unitB = unitsB[0];
  const ticketA = { accountId: userA.accountId, customerUserId: userA.id, unitIds: [unitA.id] };
  const ticketB = { accountId: userB.accountId, customerUserId: userB.id, unitIds: [unitB.id] };
  assert.equal(scope.canDevelopmentIdentityReadTicket(userA, ticketA, entitiesFixture.units), true);
  assert.equal(scope.canDevelopmentIdentityReadTicket(userA, ticketB, entitiesFixture.units), false);
  assert.equal(scope.canDevelopmentIdentityReadTicket(userB, ticketA, entitiesFixture.units), false);
  assert.equal(scope.canDevelopmentIdentityReadTicket({ ...userA, id: "different-user" }, ticketA, entitiesFixture.units), false);
  assert.equal(scope.canDevelopmentIdentityReadTicket(userA, { ...ticketA, unitIds: [unitB.id] }, entitiesFixture.units), false);
  assert.equal(scope.canDevelopmentIdentityReadTicket({ id: "admin", role: "admin" }, ticketA, entitiesFixture.units), true);
});

test("the Development provider scopes live customer reads, direct details, account switching, and missing identities", async () => {
  const fleetFixture = JSON.parse(read("../integration/json/fixture-fleet.json"));
  const supportFixture = JSON.parse(read("../integration/json/fixture-support-tickets.json"));
  const ticketDetailsFixture = JSON.parse(read("../integration/json/fixture-support-ticket-details.json"));
  const unitA = unitsA[0];
  const unitB = unitsB[0];
  const relatedFixtures = {
    observerReports: {
      reports: [{ id: "SYN-ISOLATION-REPORT", name: "Fixture report", category: "Fleet", period: "test", generatedAt: "2026-11-20T00:00:00.000Z", unitIds: [unitA.id, unitB.id], summary: "All accounts", result: "All accounts" }],
      reportCenter: { batteryThresholdMillivolts: 8000, offlineThresholdHours: 12, batteryRanges: [], sensorColumns: [], sensorReadings: [{ unitId: unitA.id }, { unitId: unitB.id }] },
    },
    installations: {
      reports: [
        { _id: "SYN-ISOLATION-INSTALL-A", reportNumber: "A", companyId: unitA.companyId, installationDate: "2026-11-20", items: [{ unitId: unitA.id, imei: "A" }] },
        { _id: "SYN-ISOLATION-INSTALL-B", reportNumber: "B", companyId: unitB.companyId, installationDate: "2026-11-20", items: [{ unitId: unitB.id, imei: "B" }] },
        { _id: "SYN-ISOLATION-INSTALL-MIXED", reportNumber: "Mixed", companyId: unitA.companyId, installationDate: "2026-11-20", items: [{ unitId: unitA.id }, { unitId: unitB.id }] },
      ],
    },
    maintenanceReports: {
      reports: [
        { _id: "SYN-ISOLATION-MAINT-A", reportNumber: "A", companyId: unitA.companyId, maintenanceDate: "2026-11-20", items: [{ unitId: unitA.id }] },
        { _id: "SYN-ISOLATION-MAINT-B", reportNumber: "B", companyId: unitB.companyId, maintenanceDate: "2026-11-20", items: [{ unitId: unitB.id }] },
        { _id: "SYN-ISOLATION-MAINT-MIXED", reportNumber: "Mixed", companyId: unitA.companyId, maintenanceDate: "2026-11-20", items: [{ unitId: unitA.id }, { unitId: unitB.id }] },
      ],
    },
    maintenance: {
      requests: [
        { _id: "SYN-ISOLATION-REQUEST-A", title: "A only", vehicleIds: [unitA.id] },
        { _id: "SYN-ISOLATION-REQUEST-B", title: "B only", vehicleIds: [unitB.id] },
        { _id: "SYN-ISOLATION-REQUEST-MIXED", title: "Mixed", vehicleIds: [unitA.id, unitB.id] },
      ],
    },
    smsMessages: { messages: [{ id: "A", unitId: unitA.id }, { id: "B", unitId: unitB.id }] },
    smsContacts: { contacts: [{ id: "contact-A", accountId: userA.accountId }, { id: "contact-B", accountId: userB.accountId }] },
    smsUnits: { units: [unitA, unitB] },
    smsQuota: JSON.parse(read("../integration/json/fixture-sms-quota.json")),
  };
  const adminTickets = [userA, userB].map((customer, index) => {
    const unit = entitiesFixture.units.find((item) => item.accountId === customer.accountId);
    return {
      id: `SYN-ISOLATION-TICKET-${index}`,
      ticketNumber: `SYN-ISOLATION-TICKET-${index}`,
      createdAt: "2026-11-20T00:00:00.000Z",
      unitIds: [unit.id],
      accountId: customer.accountId,
      accountName: entitiesFixture.accounts.find((account) => account.id === customer.accountId).name,
      customerUserId: customer.id,
      title: `Isolated ticket ${index}`,
      description: `Fixture-only test ${index}`,
      priority: "medium",
      status: "new",
      activity: [],
      ownerId: null,
    };
  });
  const fixtureByName = {
    authUsers: authFixture,
    entities: entitiesFixture,
    fleet: fleetFixture,
    support: supportFixture,
    supportTicketDetails: ticketDetailsFixture,
    adminOnBehalfTickets: JSON.parse(read("../integration/json/fixture-admin-on-behalf-tickets.json")),
    ...relatedFixtures,
  };
  let sessionUser = { id: userA.id, role: userA.role, email: userA.email, accountId: userA.accountId };
  const fetchMock = async (url) => {
    if (url === "/api/development/session") return { status: sessionUser ? 200 : 401, ok: Boolean(sessionUser), json: async () => ({ user: sessionUser }) };
    if (url === "/api/development/support-tickets") return { ok: true, json: async () => ({ tickets: [], workflowSkips: {} }) };
    throw new Error(`Unexpected Development data request: ${url}`);
  };
  const provider = loadCommonJs(providerSource, (specifier) => {
    if (specifier === "../../../../lib/offlineDuration.js") return loadDependency("../lib/offlineDuration.js");
    if (specifier.startsWith("@/features/technical-support/")) return loadDependency(`src/${specifier.slice(2)}.ts`);
    if (specifier === "./PreviewDataProvider") {
      return { loadDevelopmentFixtures: async (...names) => Object.fromEntries(names.map((name) => [name, fixtureByName[name]])) };
    }
    if (specifier === "@/features/auth/development-session") {
      return { clearDevelopmentSessionUser() {}, readDevelopmentSessionUser() { return null; }, verifyDevelopmentSessionUser: async () => true };
    }
    if (specifier === "./customer-data-scope") return scope;
    if (specifier === "./admin-on-behalf-ticket-store") {
      return { createAdminOnBehalfTicket() { throw new Error("Ticket creation is outside this test."); }, readAdminOnBehalfTickets: () => adminTickets };
    }
    if (specifier === "./operation-report-development-store") {
      return {
        browserOperationReportStore: () => ({ list: () => [], create() { throw new Error("Operation Report writes are outside this fixture-read test."); }, remove: () => false }),
        developmentOperationReportPdfUrl: () => "blob:fixture-operation-report",
        operationReportsForDevelopmentIdentity: (records, user) => user.role === "admin" ? records : records.filter((record) => record.ownerId === user.id && record.accountId === user.accountId),
      };
    }
    throw new Error(`Unexpected provider dependency: ${specifier}`);
  }, { fetch: fetchMock });

  const dashboardA = await provider.developmentJsonProvider.loadDashboard();
  assert.ok(dashboardA.units.length > 0);
  assert.ok(dashboardA.units.every((unit) => unit.accountId === userA.accountId));
  assert.equal(dashboardA.counters.totalUnits, unitsA.length);
  assert.equal(await provider.developmentJsonProvider.loadUnit(unitsB[0].id), null);
  assert.equal((await provider.developmentJsonProvider.loadUnit(unitsA[0].id)).id, unitsA[0].id);
  const ticketsA = await provider.developmentJsonProvider.listCustomerTickets();
  assert.deepEqual(Array.from(ticketsA.data, (ticket) => ticket.id), [adminTickets[0].id]);
  assert.equal((await provider.developmentJsonProvider.loadCustomerTicketDetails(adminTickets[0].id)).state, "ready");
  assert.equal((await provider.developmentJsonProvider.loadCustomerTicketDetails(adminTickets[1].id)).state, "error");
  assert.deepEqual(Array.from((await provider.developmentJsonProvider.loadObserverReports()).flatMap((report) => report.rows.map((row) => row.unitId)), (id) => id), [unitA.id]);
  assert.deepEqual(Array.from((await provider.developmentJsonProvider.loadObserverReportCenter()).sensorReadings, (reading) => reading.unitId), [unitA.id]);
  assert.deepEqual(Array.from(await provider.developmentJsonProvider.loadInstallationReports(), (report) => report._id), ["SYN-ISOLATION-INSTALL-A"]);
  assert.deepEqual(Array.from(await provider.developmentJsonProvider.loadMaintenanceReports(), (report) => report._id), ["SYN-ISOLATION-MAINT-A"]);
  assert.deepEqual(Array.from(await provider.developmentJsonProvider.loadMaintenanceRequests(), (request) => request._id), ["SYN-ISOLATION-REQUEST-A"]);
  assert.deepEqual(Array.from(await provider.developmentJsonProvider.loadSmsMessages(), (message) => message.id), ["A"]);
  const smsA = await provider.developmentJsonProvider.loadSmsWorkspace();
  assert.deepEqual(Array.from(smsA.contacts, row => row.id), ["contact-A"]);
  assert.deepEqual(Array.from(smsA.units, row => row.id), [unitA.id]);
  assert.deepEqual(Array.from(smsA.messages, row => row.id), ["A"]);

  sessionUser = { id: userB.id, role: userB.role, email: userB.email, accountId: userB.accountId };
  const dashboardB = await provider.developmentJsonProvider.loadDashboard();
  assert.ok(dashboardB.units.every((unit) => unit.accountId === userB.accountId));
  assert.equal(dashboardB.counters.totalUnits, unitsB.length);
  const ticketsB = await provider.developmentJsonProvider.listCustomerTickets();
  assert.deepEqual(Array.from(ticketsB.data, (ticket) => ticket.id), [adminTickets[1].id]);
  assert.equal((await provider.developmentJsonProvider.loadCustomerTicketDetails(adminTickets[0].id)).state, "error");
  assert.deepEqual(Array.from((await provider.developmentJsonProvider.loadObserverReports()).flatMap((report) => report.rows.map((row) => row.unitId)), (id) => id), [unitB.id]);
  assert.deepEqual(Array.from((await provider.developmentJsonProvider.loadObserverReportCenter()).sensorReadings, (reading) => reading.unitId), [unitB.id]);
  assert.deepEqual(Array.from(await provider.developmentJsonProvider.loadInstallationReports(), (report) => report._id), ["SYN-ISOLATION-INSTALL-B"]);
  assert.deepEqual(Array.from(await provider.developmentJsonProvider.loadMaintenanceReports(), (report) => report._id), ["SYN-ISOLATION-MAINT-B"]);
  assert.deepEqual(Array.from(await provider.developmentJsonProvider.loadMaintenanceRequests(), (request) => request._id), ["SYN-ISOLATION-REQUEST-B"]);
  assert.deepEqual(Array.from(await provider.developmentJsonProvider.loadSmsMessages(), (message) => message.id), ["B"]);
  const smsB = await provider.developmentJsonProvider.loadSmsWorkspace();
  assert.deepEqual(Array.from(smsB.contacts, row => row.id), ["contact-B"]);
  assert.deepEqual(Array.from(smsB.units, row => row.id), [unitB.id]);
  assert.deepEqual(Array.from(smsB.messages, row => row.id), ["B"]);

  sessionUser = null;
  assert.equal((await provider.developmentJsonProvider.listCustomerTickets()).state, "error");
  assert.equal(await provider.developmentJsonProvider.loadUnit(unitsA[0].id), null);
  await assert.rejects(provider.developmentJsonProvider.loadDashboard(), /verified Development account/);
  await assert.rejects(provider.developmentJsonProvider.loadSmsWorkspace(), /verified Development account/);

  const admin = authFixture.users.find((user) => user.role === "admin");
  sessionUser = { id: admin.id, role: admin.role, email: admin.email };
  const adminDashboard = await provider.developmentJsonProvider.loadDashboard();
  assert.deepEqual(Array.from(adminDashboard.units, (unit) => unit.id), fleetFixture.unitIds);
  const smsAdmin = await provider.developmentJsonProvider.loadSmsWorkspace();
  assert.equal(smsAdmin.contacts.length, 2); assert.equal(smsAdmin.units.length, 2); assert.equal(smsAdmin.messages.length, 2);
});

test("Customer route allow-list blocks unscoped pages and direct Technical Support routes", () => {
  for (const route of ["/index.html", "/units.html", "/unit.html", "/observer-reports.html", "/offline-units.html", "/battery.html", "/maintenance.html"]) {
    assert.equal(scope.isDevelopmentCustomerRouteAllowed(route), true, route);
  }
  for (const route of ["/installations.html", "/operation-report.html", "/maintenance-report.html", "/technical-support.html", "/admin-users.html", "/sms.html", "/sensor-overview.html", "/wialon-reports.html", "/wialon-hosting.html", "/account.html", "/unknown"]) {
    assert.equal(scope.isDevelopmentCustomerRouteAllowed(route), false, route);
  }
  assert.match(layoutSource, /<DevelopmentCustomerAccessGate>/);
  assert.match(gateSource, /verifyDevelopmentSessionUser\(\)/);
  assert.match(gateSource, /user\.role === "customer" && !isDevelopmentCustomerRouteAllowed/);
  assert.match(gateSource, /verifiedUserId === developmentUser\?\.id/);
  assert.match(gateSource, /key=\{verifiedUserId\}/);
});

test("Provider applies the verified identity scope to dashboard, reports, units, tickets, and Admin-only workspaces", () => {
  assert.match(providerSource, /fixtureUser\.role !== sessionUser\.role/);
  assert.match(providerSource, /fixtureUser\.accountId !== sessionUser\.accountId/);
  assert.match(providerSource, /unitsForDevelopmentIdentity\(entities\.units, user\)/);
  assert.match(providerSource, /scope\.units\.find\(\(item\) => item\.id === id/);
  assert.match(providerSource, /unitIds\.has\(reading\.unitId\)/);
  assert.match(providerSource, /recordsForDevelopmentIdentity\(support\.tickets, user\)/);
  assert.match(providerSource, /canDevelopmentIdentityReadTicket\(user, ticket, entities\.units\)/);
  assert.match(providerSource, /visibleTickets\.data\.some\(\(ticket\) => ticket\.id === ticketId\)/);
  assert.match(providerSource, /if \(!user \|\| user\.role !== "admin"\)/);
  assert.match(providerSource, /A verified Development Admin session is required for Technical Support/);
  assert.match(providerSource, /A verified employee session is required/);
  assert.match(providerSource, /visibleVehicleIds\.length !== vehicleIds\.length/);
  assert.match(providerSource, /report\.items\.every\(\(item\) => unitIds\.has\(item\.unitId\)\)/);
});

test("Customer navigation hides unsupported shortcuts and shared data pages", () => {
  assert.match(sidebarSource, /customerRoutes\.has\(path\)/);
  assert.match(sidebarSource, /developmentMode && activeUser\?\.role === "customer"/);
  assert.match(sidebarSource, /!\(developmentMode && activeUser\?\.role === "customer"\) && <Link href="\/wialon-hosting\.html"/);
  const dashboard = read("../src/features/operations/OperationsWorkspace.tsx");
  assert.match(dashboard, /developmentUser\?\.role !== "customer" && <Link href="\/sms\.html"/);
});
