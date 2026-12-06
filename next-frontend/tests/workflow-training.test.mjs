import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, mkdir, copyFile, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { typescriptLoader } from "./helpers/typescript-loader.mjs";
const load = typescriptLoader();
const { applyTicketLifecycle, ticketProgress } = load("src/features/technical-support/ticket-lifecycle.ts");
const { applyTicketSimulation, ticketUnitStatuses } = load("src/features/technical-support/ticket-simulation.ts");
const { canReadWorkflowTicket } = load("src/features/technical-support/workforce.ts");
const { repairWorkspace } = load("src/features/technical-support/repair-workspace.ts");
const { cairoDateTime } = load("src/features/technical-support/cairo-time.ts");
const now = "2026-12-01T12:00:00.000Z";
const owner = { id: "SYN-USER-ADMIN-NADA", displayName: "Support owner", role: "admin" };
const backup = { id: "SYN-USER-WORKFLOW-SUPPORT", displayName: "Demo Support", role: "admin" };
const tech = { id: "SYN-USER-WORKFLOW-TECH", displayName: "Demo Technician", role: "admin" };
const reviewer = { id: "SYN-USER-WORKFLOW-REVIEW", displayName: "Demo Reviewer", role: "admin" };
const technicians = [{ id: "SYN-TECH-001", displayName: "Technician One" }, { id: "SYN-TECH-002", displayName: "Technician Two" }];
const source = () => ["A", "B", "C"].map(id => ({ id, accountId: "ACCOUNT", isOffline: true, lastMessageTime: "2026-11-28T12:00:00Z" }));
const ticket = () => ({ id: "SYN-TICKET-990", ticketNumber: "TEST-990", accountId: "ACCOUNT", unitIds: ["A", "B", "C"], status: "working", priority: "medium", title: "Test", description: "Training test", createdAt: now, ownerId: owner.id, ownerName: owner.displayName, activity: [], unitWorkflow: ["A", "B", "C"].map(unitId => ({ unitId, checkMessageAttemptedAt: now, refreshedAt: now, refreshResult: "offline" })) });
const confirmation = responses => ({ action: "record_group_confirmation", responses: responses.map((response, index) => ({ unitId: ["A", "B", "C"][index], response })), contactMethod: "phone", contactDetail: "01000000000", contactNote: "Customer confirmed the current condition", contactDate: "2026-12-01", followUpAt: "2026-12-02T10:00:00Z" });
const visit = (unitIds = ["A"]) => ({ action: "assign_technician_group", unitIds, technicianId: technicians[0].id, visitDate: "2026-12-02", visitTime: "10:30", problemDescription: "Disconnected wiring", locationLabel: "Depot one", agreementNote: "Customer agreed to visit" });
const apply = (record, input, actor = owner) => applyTicketLifecycle(record, input, actor, source(), technicians, now, [owner, backup, tech, reviewer]);
const report = unitIds => ({ action: "record_technician_completion", unitIds, repairNotes: "Replaced damaged wiring", photoUrl: "https://example.test/actual-photo.png" });
const decision = unitId => ({ action: "record_engineer_decision", unitId, decision: "Approved" });

test("confirmed units proceed while no-reply units remain under follow-up, then receive an independent visit", () => {
  const record = ticket(); apply(record, confirmation(["problem", "no_reply", "stopped"]));
  assert.equal(ticketProgress(record).waiting, true); assert.equal(ticketProgress(record).assignable, 1);
  apply(record, visit());
  assert.equal(record.visits.length, 1); assert.equal(record.unitWorkflow[1].technicianRequest, undefined);
  apply(record, { ...confirmation([]), responses: [{ unitId: "B", response: "problem" }] });
  apply(record, { ...visit(["B"]), technicianId: technicians[1].id, visitDate: "2026-12-03", locationLabel: "Depot two" });
  assert.equal(record.visits.length, 2); assert.notEqual(record.unitWorkflow[0].technicianRequest.visitId, record.unitWorkflow[1].technicianRequest.visitId);
  const workspace = repairWorkspace([record], { units: ["A", "B", "C"].map(id => ({ id, name: id })), accounts: [{ id: "ACCOUNT", name: "Customer" }] });
  assert.equal(workspace.visits.length, 2); assert.equal(workspace.units[0].locationLabel, "Depot one"); assert.equal(workspace.units[1].locationLabel, "Depot two");
  apply(record, report(["A"]), tech); apply(record, decision("A"), reviewer);
  assert.equal(record.status, "onsite_request", "unrepaired units prevent ticket closure");
});

test("rescheduling updates the selected visit and its unit assignments, preserves identity and rejects stale edits", () => {
  const record = ticket(); apply(record, confirmation(["problem", "problem", "stopped"])); apply(record, visit()); apply(record, visit(["B"]));
  const original = record.visits[0], unrelated = structuredClone(record.visits[1]);
  const request = { ...visit(), action: "reschedule_visit", visitId: original.id, expectedRevision: 1, technicianId: technicians[1].id, visitDate: "2026-12-04", locationLabel: "New depot", reason: "Customer requested a later visit" };
  apply(record, request);
  assert.equal(record.visits[0].id, original.id); assert.equal(record.visits[0].revision, 2);
  assert.equal(record.unitWorkflow[0].technicianRequest.technicianId, technicians[1].id);
  assert.deepEqual(record.visits[1], unrelated);
  assert.match(record.activity.at(-1).message, /Customer requested a later visit/);
  const before = structuredClone(record); assert.throws(() => apply(record, request), /changed/); assert.deepEqual(record, before);
});

test("responsibility transfers require a valid support employee and invalidate the old owner's write access", () => {
  const record = ticket();
  assert.throws(() => apply(record, { action: "transfer_ticket", employeeId: tech.id, expectedOwnerId: owner.id, reason: "Shift ended" }), /support employee/);
  apply(record, { action: "transfer_ticket", employeeId: backup.id, expectedOwnerId: owner.id, reason: "Shift ended" });
  assert.equal(record.ownerId, backup.id); assert.match(record.activity.at(-1).message, /Shift ended/);
  assert.throws(() => apply(record, confirmation(["problem", "stopped", "stopped"])), /owner/);
  apply(record, confirmation(["problem", "stopped", "stopped"]), backup);
  assert.throws(() => apply(record, { action: "transfer_ticket", employeeId: owner.id, expectedOwnerId: owner.id, reason: "Stale transfer" }, backup), /changed/);
});

test("assigned technician submits evidence; an independent reviewer approves and cannot approve their own evidence", () => {
  const record = ticket(); apply(record, confirmation(["problem", "problem", "stopped"])); apply(record, visit()); apply(record, { ...visit(["B"]), technicianId: technicians[1].id });
  assert.throws(() => apply(record, report(["B"]), tech), /assigned technician/);
  assert.throws(() => apply(record, report(["A"]), reviewer), /assigned technician/);
  apply(record, report(["A"]), tech);
  for (const actor of [owner, tech, backup]) assert.throws(() => apply(record, decision("A"), actor), /independent reviewer/);
  apply(record, decision("A"), reviewer);
  assert.equal(record.unitWorkflow[0].repair.reviewHistory[0].reviewerId, reviewer.id);
  assert.equal(canReadWorkflowTicket(ticket(), tech), false); assert.equal(canReadWorkflowTicket(record, tech), true);
});

test("simulation isolates source data, handles failed and delayed sends and requires delivery before recovery", () => {
  const record = ticket(), units = source(), unchanged = structuredClone(units);
  assert.throws(() => applyTicketSimulation(record, { action: "simulate_connectivity", unitIds: ["A"], online: true }, owner, now), /dedicated simulation/);
  record.simulation = { enabled: true, units: units.map(({ id, isOffline, lastMessageTime }) => ({ id, isOffline, lastMessageTime })), deliveries: [] };
  const delivery = result => ({ action: "simulate_delivery", channel: "device", targetIds: ["A"], result });
  applyTicketSimulation(record, delivery("failed"), owner, now);
  assert.throws(() => applyTicketSimulation(record, { action: "simulate_connectivity", unitIds: ["A"], online: true }, owner, now), /delivered/);
  applyTicketSimulation(record, delivery("delayed"), owner, now); applyTicketSimulation(record, delivery("delivered"), owner, now);
  applyTicketSimulation(record, { action: "simulate_connectivity", unitIds: ["A"], online: true }, owner, now);
  assert.equal(record.simulation.deliveries[0].attempt, 3);
  assert.equal(ticketUnitStatuses(record, units)[0].isOffline, false); assert.deepEqual(units, unchanged);
  assert.ok(record.activity.every(event => !event.customerVisible && event.message.startsWith("SIMULATION ONLY")));
});

test("a simulated technician must receive and acknowledge the current visit before reporting; changes reset acknowledgment", () => {
  const record = ticket(); record.simulation = { enabled: true, units: source(), deliveries: [] };
  apply(record, confirmation(["problem", "stopped", "stopped"])); apply(record, visit());
  assert.throws(() => apply(record, report(["A"]), tech), /acknowledged/);
  const targetIds = [record.visits[0].id], delivery = result => ({ action: "simulate_delivery", channel: "technician", targetIds, result });
  assert.throws(() => applyTicketSimulation(record, delivery("acknowledged"), owner, now), /successful delivery/);
  applyTicketSimulation(record, delivery("delivered"), owner, now); applyTicketSimulation(record, delivery("acknowledged"), owner, now);
  apply(record, { ...visit(), action: "reschedule_visit", visitId: record.visits[0].id, expectedRevision: 1, reason: "Customer changed the date", visitDate: "2026-12-03" });
  assert.throws(() => apply(record, report(["A"]), tech), /acknowledged/);
  applyTicketSimulation(record, delivery("delivered"), owner, now); applyTicketSimulation(record, delivery("acknowledged"), owner, now);
  apply(record, report(["A"]), tech); assert.equal(record.unitWorkflow[0].repair.status, "Pending Review");
});

test("server persists training scenarios and independent reports, while denying role spoofing and preserving fixture data", async () => {
  const temp = await mkdtemp(path.join(tmpdir(), "observer-workflow-training-"));
  try {
    const jsonDir = path.join(temp, "integration/json"); await mkdir(jsonDir, { recursive: true });
    const entitiesPath = path.join(jsonDir, "fixture-entities.json"); await copyFile(new URL("../integration/json/fixture-entities.json", import.meta.url), entitiesPath);
    const before = await readFile(entitiesPath, "utf8"); const server = typescriptLoader(temp)("src/lib/support-ticket-json-store.ts");
    await assert.rejects(server.createTicketSimulation(reviewer), error => error.status === 403);
    const record = await server.createTicketSimulation(owner); assert.equal(record.simulation.enabled, true);
    await server.takeSubmittedSupportTicketOwnership(record.id, owner);
    await assert.rejects(server.takeSubmittedSupportTicketOwnership(record.id, tech), error => error.status === 403);
    for (const unitId of record.unitIds) { await server.updateSubmittedSupportTicketWorkflow({ action: "record_check_pending", ticketId: record.id, unitId }, owner); await server.updateSubmittedSupportTicketWorkflow({ action: "refresh_unit_status", ticketId: record.id, unitId }, owner); }
    const today = cairoDateTime(new Date().toISOString()).slice(0, 10), future = cairoDateTime(new Date(Date.now() + 86400000).toISOString());
    await server.updateSubmittedTicketLifecycle({ ...confirmation([]), ticketId: record.id, contactDate: today, responses: record.unitIds.map(unitId => ({ unitId, response: "problem" })) }, owner);
    const assigned = await server.updateSubmittedTicketLifecycle({ ...visit(record.unitIds), ticketId: record.id, visitDate: future.slice(0, 10), visitTime: future.slice(11) }, owner);
    await assert.rejects(server.updateSubmittedTicketLifecycle({ ...report(record.unitIds), ticketId: record.id }, tech), error => error.status === 400);
    const visitId = assigned.visits[0].id;
    for (const result of ["delivered", "acknowledged"]) await server.updateSubmittedTicketSimulation({ action: "simulate_delivery", ticketId: record.id, channel: "technician", targetIds: [visitId], result }, owner);
    await server.updateSubmittedTicketLifecycle({ ...report(record.unitIds), ticketId: record.id }, tech);
    await assert.rejects(server.updateSubmittedTicketLifecycle({ ...decision(record.unitIds[0]), ticketId: record.id }, owner), error => error.status === 403);
    await server.updateSubmittedTicketSimulation({ action: "simulate_delivery", ticketId: record.id, channel: "device", targetIds: record.unitIds, result: "delivered" }, owner);
    await server.updateSubmittedTicketSimulation({ action: "simulate_connectivity", ticketId: record.id, unitIds: record.unitIds, online: true }, owner);
    let saved;
    for (const unitId of record.unitIds) saved = await server.updateSubmittedTicketLifecycle({ ...decision(unitId), ticketId: record.id }, reviewer);
    assert.equal(saved.status, "resolved"); assert.equal(saved.closureReason, "onsite_repaired");
    assert.equal(await readFile(entitiesPath, "utf8"), before);
    const reloaded = await typescriptLoader(temp)("src/lib/support-ticket-json-store.ts").listCustomerSupportTickets(reviewer);
    assert.equal(reloaded.find(ticket => ticket.id === record.id).unitWorkflow[0].repair.reviewHistory[0].reviewerId, reviewer.id);
    assert.equal((await server.listCustomerSupportTickets(tech)).filter(ticket => ticket.id === record.id).length, 1);
  } finally { await rm(temp, { recursive: true, force: true }); }
});
