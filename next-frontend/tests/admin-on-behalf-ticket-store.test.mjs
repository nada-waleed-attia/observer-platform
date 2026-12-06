// EDIT BY NADA: Behavioral coverage for the browser-local Development-only Admin on-behalf ticket store.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import vm from "node:vm";

const source = readFileSync(new URL("../src/features/preview-data/admin-on-behalf-ticket-store.ts", import.meta.url), "utf8");
const seed = { dataClassification: "synthetic-development-admin-on-behalf", tickets: [] };

function createStore() {
  const values = new Map();
  const events = [];
  const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const testModule = { exports: {} };
  const context = {
    module: testModule,
    exports: testModule.exports,
    window: { localStorage: { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }, dispatchEvent: (event) => events.push(event.type) },
    Event: class { constructor(type) { this.type = type; } },
    crypto: { randomUUID: () => "unique-test-id" },
  };
  vm.runInNewContext(output, context);
  return { ...testModule.exports, values, events };
}

const input = { adminId: "admin-1", adminName: "Development Test Admin", customerUserId: "customer-1", customerName: "Nada Customer", accountId: "account-1", accountName: "Nada Account", unitIds: ["unit-2", "unit-1"], title: "Offline units", description: "Both units are offline.", priority: "high" };

test("Development-only store creates a uniquely identified ticket with distinct customer ownership and Admin provenance", () => {
  const store = createStore();
  const created = store.createAdminOnBehalfTicket(seed, input);
  assert.equal(created.created, true);
  assert.equal(created.ticket.id, "SYN-ADMIN-TICKET-unique-test-id");
  assert.equal(created.ticket.customerUserId, "customer-1");
  assert.equal(created.ticket.createdByAdminId, "admin-1");
  assert.equal(created.ticket.createdByAdminName, "Development Test Admin");
  assert.equal(created.ticket.ownerId, null);
  assert.equal(created.ticket.status, "new");
  assert.equal(created.ticket.developmentOrigin, "admin_on_behalf_mock");
  assert.equal(store.readAdminOnBehalfTickets(seed).length, 1);
  assert.deepEqual(store.events, ["observer:development-admin-on-behalf-tickets"]);
});

test("Development-only store returns the same ticket for an identical repeat submission and preserves prior simulated tickets", () => {
  const store = createStore();
  const first = store.createAdminOnBehalfTicket(seed, input);
  const repeated = store.createAdminOnBehalfTicket(seed, { ...input, unitIds: ["unit-1", "unit-2"] });
  assert.equal(repeated.created, false);
  assert.equal(repeated.ticket.id, first.ticket.id);
  assert.equal(store.readAdminOnBehalfTickets(seed).length, 1);
});

test("Admin-created Development tickets support the complete synthetic ownership and unit workflow locally", () => {
  const store = createStore();
  const ticketInput = { ...input, unitIds: ["unit-1"] };
  const created = store.createAdminOnBehalfTicket(seed, ticketInput);
  const owner = { id: "admin-1", displayName: "Development Test Admin" };
  const units = [{ id: "unit-1", name: "Synthetic Unit", accountId: "account-1", isOffline: true, lastMessageTime: "2026-11-27T10:00:00.000Z" }];
  const technicians = [{ id: "tech-1", displayName: "Synthetic Technician" }];

  const owned = store.takeAdminOnBehalfTicketOwnership(seed, created.ticket.id, owner);
  assert.equal(owned.status, "working");
  assert.equal(owned.ownerId, owner.id);
  assert.equal(owned.activity.at(-1).actionKind, "ownership_taken");

  store.updateAdminOnBehalfTicketWorkflow(seed, { action: "record_check_pending", ticketId: owned.id, unitId: "unit-1" }, owner, units, technicians);
  store.updateAdminOnBehalfTicketWorkflow(seed, { action: "refresh_unit_status", ticketId: owned.id, unitId: "unit-1" }, owner, units, technicians);
  store.updateAdminOnBehalfTicketWorkflow(seed, {
    action: "record_customer_response",
    ticketId: owned.id,
    unitId: "unit-1",
    response: "problem",
    contactMethod: "phone",
    contactDetail: "01000000000",
    contactNote: "Customer reported the unit is still offline.",
    contactDate: "2026-11-28",
  }, owner, units, technicians);
  store.updateAdminOnBehalfTicketWorkflow(seed, {
    action: "create_technician_request",
    ticketId: owned.id,
    unitId: "unit-1",
    technicianId: "tech-1",
    visitDate: "2026-12-01",
    visitTime: "10:30",
    problemDescription: "Inspect the tracking unit.",
  }, owner, units, technicians);

  const saved = store.readAdminOnBehalfTickets(seed)[0];
  assert.equal(saved.status, "onsite_request");
  assert.equal(saved.ownerId, owner.id);
  assert.equal(saved.unitWorkflow[0].refreshResult, "offline");
  assert.equal(saved.unitWorkflow[0].customerResponse, "problem");
  assert.equal(saved.unitWorkflow[0].technicianRequest.technicianId, "tech-1");
  assert.equal(saved.activity.at(-1).actionKind, "onsite_requested");
  assert.equal(store.events.length, 6);
});

test("Admin-created Development ticket workflow rejects another owner", () => {
  const store = createStore();
  const created = store.createAdminOnBehalfTicket(seed, { ...input, unitIds: ["unit-1"] });
  store.takeAdminOnBehalfTicketOwnership(seed, created.ticket.id, { id: "admin-1", displayName: "Development Test Admin" });
  assert.throws(() => store.updateAdminOnBehalfTicketWorkflow(
    seed,
    { action: "record_check_pending", ticketId: created.ticket.id, unitId: "unit-1" },
    { id: "other-admin", displayName: "Other Admin" },
    [{ id: "unit-1", name: "Synthetic Unit", accountId: "account-1", isOffline: true }],
    [],
  ), /Only the authenticated Development Admin ticket owner/);
});
