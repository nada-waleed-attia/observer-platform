// EDIT BY NADA: Protect local synthetic data isolation, view-model mapping, and Production provider selection.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const provider = read("../src/features/preview-data/PreviewDataProvider.tsx");
const dataMode = read("../src/features/preview-data/dataMode.ts");
const adapter = read("../src/features/preview-data/developmentJsonProvider.ts");
const operationsApi = read("../src/features/operations/operations-api.ts");
const reportApi = read("../src/features/maintenance-report/maintenance-report-api.ts");
const supportAdapter = read("../src/features/operations/support-ticket-adapter.ts");
const techAdapter = read("../src/features/technical-support/technical-support-adapter.ts");
const supportTicketRoute = read("../src/app/api/development/support-tickets/route.ts");
const developmentCustomerSession = read("../src/lib/development-customer-session.ts");

test("the JSON provider remains Development-only and fixture data has no visible notice", () => {
  assert.match(dataMode, /process\.env\.NODE_ENV !== "production"/);
  assert.match(dataMode, /NEXT_PUBLIC_OBSERVER_DATA_PROVIDER !== "backend"/);
  assert.match(provider, /Development JSON fixtures are disabled outside local Development mode/);
  assert.match(provider, /loadDevelopmentFixtures/);
  assert.doesNotMatch(provider, /\bfetch\s*\(/);
  const banner = read("../src/features/preview-data/DevelopmentDataBanner.tsx");
  const layout = read("../src/features/operations/OperationalLayout.tsx");
  const report = read("../src/features/maintenance-report/MaintenanceReport.tsx");
  const technicalSupport = read("../src/features/technical-support/TechnicalSupportWorkspace.tsx");
  assert.match(banner, /return null/);
  assert.doesNotMatch(layout, /DevelopmentDataBanner/);
  assert.doesNotMatch(report, /DevelopmentDataBanner/);
  assert.doesNotMatch(technicalSupport, /Synthetic fixture data|Development data is synthetic and read-only|No account session is created; actions cannot be saved or sent/);
  assert.match(technicalSupport, /Synthetic tickets use Development-only local data/);
});

test("central fixtures are synthetic and page mapping reuses source records", () => {
  const fixtureFiles = ["entities", "fleet", "support-tickets", "support-ticket-details", "support-ticket-submissions", "maintenance", "installations", "maintenance-reports", "engineer-review"];
  for (const file of fixtureFiles) {
    const data = JSON.parse(read(`../integration/json/fixture-${file}.json`));
    assert.equal(data.dataClassification, "synthetic");
  }
  const entities = JSON.parse(read("../integration/json/fixture-entities.json"));
  const review = JSON.parse(read("../integration/json/fixture-engineer-review.json"));
  const visit = review.visits.find((item) => item.id === "SYN-VISIT-001");
  assert.equal(visit.units.length, 10);
  assert.equal(visit.units.filter((unit) => unit.status === "Approved").length, 8);
  assert.equal(visit.units.filter((unit) => unit.status === "Pending Review").length, 2);
  assert.ok(visit.units.every((unit) => entities.units.some((entity) => entity.id === unit.unitId)));
  assert.match(adapter, /listCustomerTickets/);
  assert.match(supportAdapter, /loadTicketDetails/);
  assert.match(adapter, /loadCustomerTicketDetails/);
  assert.match(adapter, /loadTechnicalSupportWorkspace/);
  assert.match(adapter, /createCustomerTicket/);
  assert.match(adapter, /\/api\/development\/support-tickets/);
  assert.match(adapter, /savedTickets/);
  assert.match(adapter, /loadMaintenanceReportCompanies/);
  assert.match(adapter, /loadInstallationCompanies/);
});

test("local fixture mode keeps operations offline while support ticket submissions use JSON storage", () => {
  for (const source of [operationsApi, reportApi, supportAdapter, techAdapter]) {
    assert.match(source, /isDevelopmentJsonMode\(\)/);
  }
  assert.match(operationsApi, /unavailableFixtureMutation/);
  assert.match(reportApi, /unavailableFixtureMutation/);
  assert.match(supportAdapter, /createCustomerTicket\(request\)/);
  assert.match(techAdapter, /unavailableFixtureMutation/);
  assert.match(supportTicketRoute, /function developmentOnly/);
  assert.match(supportTicketRoute, /developmentOnly\(\)/);
  assert.match(developmentCustomerSession, /process\.env\.NODE_ENV === "development"/);
  assert.match(developmentCustomerSession, /NEXT_PUBLIC_OBSERVER_DATA_PROVIDER !== "backend"/);
  assert.match(supportTicketRoute, /createSubmittedSupportTicket/);
  assert.match(supportTicketRoute, /function hasSameOrigin/);
  assert.match(supportTicketRoute, /export async function PATCH/);
  assert.match(supportTicketRoute, /takeSubmittedSupportTicketOwnership/);
  const supportStore = read("../src/lib/support-ticket-json-store.ts");
  const ticketEligibility = read("../src/features/operations/ticket-unit-eligibility.ts");
  assert.match(supportStore, /writeStore\(store\)/);
  assert.match(supportStore, /resolveCustomerTicketSubmission\(user, request\.unitIds, entities\.accounts, entities\.units\)/);
  assert.match(ticketEligibility, /durationHours > 24/);
  assert.match(supportStore, /ticket\.status = "working"/);
  assert.match(supportStore, /actionKind: "ownership_taken"/);
  assert.match(techAdapter, /developmentJsonProvider\.takeCustomerTicketOwnership\(request\.ticketId\)/);
  assert.match(adapter, /method: "PATCH"/);
  assert.match(adapter, /internalActions: activity\.filter\(\(item\) => item\.visibility === "internal"\)/);
  assert.match(read("../src/features/technical-support/TechnicalSupportWorkspace.tsx"), /Support tickets/);
});

test("fixture proposal does not claim unapproved endpoints or implement unrequested preparation pages", () => {
  const contracts = read("../../integration/contracts/README.md");
  const mapping = JSON.parse(read("../integration/json/page-mapping.json"));
  assert.match(contracts, /has been approved/);
  assert.match(contracts, /Engineer Review is embedded in the existing Technical Support route/);
  assert.match(read("../src/features/technical-support/engineer-review-adapter.ts"), /EDIT BY NADA/);
  assert.doesNotMatch(read("../src/features/technical-support/engineer-review-adapter.ts"), /\bfetch\s*\(|\/api\/|https?:\/\//);
  assert.equal(Object.keys(mapping.pages).filter((page) => page === "Engineer Review").length, 1);
  assert.equal(mapping.status, "frontend proposal; obtain Backend and product approval before use");
});
