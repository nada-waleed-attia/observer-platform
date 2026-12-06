import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { typescriptLoader } from "./helpers/typescript-loader.mjs";

const load = typescriptLoader();
const { applyTicketLifecycle, ticketProgress, finishApprovedRepairs } = load("src/features/technical-support/ticket-lifecycle.ts");
const { refreshTicketRecovery, finishRecoveredTicket } = load("src/features/technical-support/ticket-recovery.ts");
const { repairWorkspace } = load("src/features/technical-support/repair-workspace.ts");
const { cairoInstant, cairoDateTime } = load("src/features/technical-support/cairo-time.ts");
const actor = { id: "SYN-USER-ADMIN-NADA", displayName: "Support employee", role: "admin" };
const reviewer = { id: "SYN-USER-WORKFLOW-REVIEW", displayName: "Demo Reviewer", role: "admin" };
const now = "2026-12-01T12:00:00.000Z";
const directory = [{ id: "TECH", displayName: "Technician" }];
const statuses = () => ["A", "B"].map(id => ({ id, accountId: "ACCOUNT", isOffline: true, lastMessageTime: "2026-11-28T10:00:00Z" }));
const ticket = () => ({ id: "SYN-TICKET-990", ticketNumber: "TEST-990", accountId: "ACCOUNT", createdAt: now, createdByUserId: "CUSTOMER", title: "Offline", description: "Offline devices", priority: "medium", status: "working", ownerId: actor.id, ownerName: actor.displayName, unitIds: ["A", "B"], activity: [], unitWorkflow: ["A", "B"].map(unitId => ({ unitId, checkMessageAttemptedAt: now, refreshedAt: now, refreshResult: "offline" })) });
const confirmation = (responses = ["problem", "problem"]) => ({ action: "record_group_confirmation", responses: ["A", "B"].map((unitId, index) => ({ unitId, response: responses[index] })), contactMethod: "phone", contactDetail: "01000000000", contactNote: "Customer confirmed current condition", contactDate: "2026-12-01" });
const assignment = () => ({ action: "assign_technician_group", unitIds: ["A", "B"], technicianId: "TECH", visitDate: "2026-12-02", visitTime: "10:30", problemDescription: "Inspect device wiring", locationLabel: "Customer depot", agreementNote: "Customer confirmed access at the agreed time" });
const apply = (record, request, units = statuses()) => applyTicketLifecycle(record, request, ["record_engineer_decision", "request_repair_resubmission"].includes(request.action) ? reviewer : actor, units, directory, now);
const online = () => statuses().map(unit => ({ ...unit, isOffline: false, lastMessageTime: now }));

test("unknown checks and missing ownership block confirmations and assignments", () => {
  const record = ticket(); record.unitWorkflow[1].refreshResult = "unavailable";
  assert.equal(ticketProgress(record).checksComplete, false);
  assert.throws(() => apply(record, confirmation()), /unavailable/);
  assert.throws(() => apply(record, assignment()), /Complete status checks/);
  assert.throws(() => applyTicketLifecycle(ticket(), confirmation(), { ...actor, id: "OTHER" }, statuses(), directory, now), /owner/);
});

test("no reply records a future follow-up and can be replaced by an actual mixed response", () => {
  const record = ticket();
  assert.throws(() => apply(record, confirmation(["no_reply", "problem"])), /follow-up/);
  assert.deepEqual(record, ticket());
  apply(record, { ...confirmation(["no_reply", "problem"]), followUpAt: "2026-12-02T08:00:00Z" });
  assert.equal(ticketProgress(record).waiting, true);
  assert.throws(() => apply(record, assignment()), /confirmed problem/);
  apply(record, confirmation(["stopped", "problem"]));
  assert.equal(ticketProgress(record).waiting, false);
  assert.equal(record.unitWorkflow[0].followUpAt, undefined);
  assert.equal(record.unitWorkflow[0].customerResponseRecorderId, actor.id);
  assert.throws(() => apply(record, assignment()), /confirmed problem/);
  apply(record, { ...assignment(), unitIds: ["B"] });
  assert.equal(record.unitWorkflow[0].technicianRequest, undefined);
  assert.equal(record.unitWorkflow[1].technicianRequest.technicianId, "TECH");
});

test("intentionally stopped units close with the correct reason, without claiming recovery", () => {
  const record = ticket(); apply(record, confirmation(["stopped", "stopped"]));
  assert.equal(ticketProgress(record).noFault, true);
  apply(record, { action: "close_no_fault" });
  assert.equal(record.status, "resolved"); assert.equal(record.closureReason, "intentional_stop");
  assert.match(record.activity.at(-1).message, /intentionally stopped/);
  assert.equal(record.activity.at(-1).notificationEvent, "ticket_resolved");
  assert.throws(() => apply(record, { action: "close_no_fault" }), /Resolved/);
});

test("group assignment validates all units, visit details and current communication before mutating", () => {
  for (const patch of [{ unitIds: ["A", "OTHER"] }, { unitIds: ["A", "A"] }, { technicianId: "UNKNOWN" }, { visitDate: "2026-11-29" }, { visitDate: "2026-02-30" }, { locationLabel: "" }, { agreementNote: "" }, { mapUrl: "javascript:bad" }]) {
    const record = ticket(); apply(record, confirmation()); const before = structuredClone(record);
    assert.throws(() => apply(record, { ...assignment(), ...patch }));
    assert.deepEqual(record, before);
  }
  const record = ticket(); apply(record, confirmation());
  assert.throws(() => apply(record, assignment(), online()), /communication has changed/);
  apply(record, assignment());
  assert.equal(record.status, "onsite_request");
  assert.equal(record.onsite.visitAt, "2026-12-02T08:30:00.000Z");
  assert.ok(record.unitWorkflow.every(item => item.repair.status === "Waiting for Technician"));
  assert.equal(record.activity.at(-1).notificationEvent, "ticket_onsite_assigned");
});

test("technician evidence and Engineer Review use the same persisted assignment and real reviewer identity", () => {
  const record = ticket(); apply(record, confirmation()); apply(record, assignment());
  const review = unitId => ({ action: "record_engineer_decision", unitId, decision: "Approved" });
  assert.throws(() => apply(record, review("A")), /completed technician report/);
  assert.throws(() => apply(record, { action: "record_technician_completion", unitIds: ["A"], repairNotes: "Replaced fuse", photoUrl: "" }), /repair photo/);
  apply(record, { action: "record_technician_completion", unitIds: ["A", "B"], repairNotes: "Replaced fuse", photoUrl: "https://example.test/actual-evidence.png" });
  const workspace = repairWorkspace([record], { units: [{ id: "A", name: "Vehicle A" }, { id: "B", name: "Vehicle B" }], accounts: [{ id: "ACCOUNT", name: "Customer" }] });
  assert.equal(workspace.visits.length, 1); assert.equal(workspace.units.length, 2);
  assert.ok(workspace.units.every(unit => unit.status === "Pending Review" && unit.ticketId === record.id));
  apply(record, { action: "request_repair_resubmission", unitId: "A", reason: "Show the repaired wiring" });
  assert.equal(record.unitWorkflow[0].repair.status, "Resubmission Requested");
  apply(record, { action: "record_technician_completion", unitIds: ["A"], repairNotes: "Clear evidence of replacement", photoUrl: "https://example.test/new-evidence.png" });
  apply(record, { ...review("A"), decision: "Needs Rework", reason: "Loose terminal" });
  assert.equal(record.unitWorkflow[0].repair.status, "Needs Rework");
  apply(record, { action: "record_technician_completion", unitIds: ["A"], repairNotes: "Tightened terminal", photoUrl: "https://example.test/final-evidence.png" });
  apply(record, review("A"), online()); assert.equal(record.status, "onsite_request");
  apply(record, review("B")); assert.equal(record.status, "onsite_request", "approval alone cannot prove recovery");
  assert.equal(record.unitWorkflow[0].repair.reviewHistory.at(-1).reviewerId, reviewer.id);
  finishApprovedRepairs(record, actor, online(), now);
  assert.equal(record.status, "resolved"); assert.equal(record.closureReason, "onsite_repaired");
});

test("remote recovery requires recent communication, including a fresh reread on Finish", () => {
  const record = ticket(); refreshTicketRecovery(record, actor, online(), now);
  const stale = online(); stale[1].lastMessageTime = "2026-11-30T10:00:00Z";
  assert.throws(() => finishRecoveredTicket(record, actor, stale, now), /Refresh unit status/);
  finishRecoveredTicket(record, actor, online(), now);
  assert.equal(record.closureReason, "remote_recovered");
});

test("Cairo scheduling respects summer and winter offsets and rejects nonexistent dates", () => {
  assert.equal(cairoInstant("2026-12-02T10:30"), "2026-12-02T08:30:00.000Z");
  assert.equal(cairoInstant("2026-07-02T10:30"), "2026-07-02T07:30:00.000Z");
  assert.equal(cairoDateTime("2026-11-30T23:30:00Z"), "2026-12-01T01:30");
  assert.throws(() => cairoInstant("2026-02-30T10:30"));
});

test("shared server persistence scopes both creation paths, prevents open duplicates and preserves replies", async () => {
  const directoryPath = await mkdtemp(path.join(tmpdir(), "observer-shared-tickets-"));
  try {
    const jsonDir = path.join(directoryPath, "integration/json"); await mkdir(jsonDir, { recursive: true });
    const accountId = "SYN-ACCOUNT-004", customer = { id: "SYN-USER-CUSTOMER-NADA", role: "customer", accountId, accountName: "Nada Test Customer", displayName: "Nada Test Customer" };
    // Resolve the real synthetic customer ID without relying on a browser session or mutating application data.
    const fixtures = JSON.parse(await readFile(new URL("../integration/json/fixture-auth-users.json", import.meta.url), "utf8"));
    Object.assign(customer, fixtures.users.find(user => user.role === "customer" && user.accountId === accountId));
    const units = ["SYN-UNIT-SHARED-A", "SYN-UNIT-SHARED-B"].map(id => ({ id, accountId, name: id, isOffline: true, offlineDurationHours: 72, eligible: true, lastMessageTime: new Date(Date.now() - 72 * 3600000).toISOString() }));
    await writeFile(path.join(jsonDir, "fixture-entities.json"), JSON.stringify({ units }));
    const store = typescriptLoader(directoryPath)("src/lib/support-ticket-json-store.ts");
    const first = await store.createSubmittedSupportTicket({ action: "create_on_behalf", customerUserId: customer.id, accountId, unitIds: [units[0].id], title: "Shared fault", description: "Tracking disconnected", priority: "high" }, actor);
    assert.equal(first.createdByAdminId, actor.id); assert.equal(first.ownerId, null);
    assert.equal((await store.listCustomerSupportTickets(customer))[0].id, first.id);
    assert.deepEqual(await store.listCustomerSupportTickets({ ...customer, id: "OTHER" }), []);
    await assert.rejects(store.createSubmittedSupportTicket({ unitIds: [units[0].id], title: "Shared fault" }, customer), error => error.status === 409);
    const second = await store.createSubmittedSupportTicket({ unitIds: [units[1].id], title: "Customer fault" }, customer);
    assert.equal(second.createdByAdminId, undefined);
    await store.takeSubmittedSupportTicketOwnership(first.id, actor);
    await store.addTicketReply(first.id, "The depot will be open", customer);
    await assert.rejects(store.addTicketReply(first.id, "Forged", { ...customer, id: "OTHER" }), error => error.status === 403);
    await assert.rejects(store.updateSubmittedTicketLifecycle({ ticketId: first.id, ...confirmation() }, { ...actor, id: "OTHER" }), error => error.status === 403);
    await assert.rejects(store.moveSubmittedSupportTicket(first.id, "onsite_request", actor), error => error.status === 400);
    const reloaded = await typescriptLoader(directoryPath)("src/lib/support-ticket-json-store.ts").listCustomerSupportTickets(customer);
    assert.equal(reloaded.find(item => item.id === first.id).messages[0].message, "The depot will be open");
    assert.equal(reloaded.find(item => item.id === first.id).createdByAdminId, actor.id);
    assert.equal(reloaded.length, 2);
    const unitId = units[0].id;
    await store.updateSubmittedSupportTicketWorkflow({ action: "record_check_pending", ticketId: first.id, unitId }, actor);
    await store.updateSubmittedSupportTicketWorkflow({ action: "refresh_unit_status", ticketId: first.id, unitId }, actor);
    const today = cairoDateTime(new Date().toISOString()).slice(0, 10), future = cairoDateTime(new Date(Date.now() + 86400000).toISOString());
    await store.updateSubmittedTicketLifecycle({ ticketId: first.id, ...confirmation(), responses: [{ unitId, response: "problem" }], contactDate: today }, actor);
    const tech = JSON.parse(await readFile(new URL("../integration/json/fixture-entities.json", import.meta.url), "utf8")).technicians[0];
    await store.updateSubmittedTicketLifecycle({ ...assignment(), ticketId: first.id, unitIds: [unitId], technicianId: tech.id, visitDate: future.slice(0, 10), visitTime: future.slice(11) }, actor);
    await store.updateSubmittedTicketLifecycle({ action: "record_technician_completion", ticketId: first.id, unitIds: [unitId], repairNotes: "Technician repaired wiring", photoUrl: "https://example.test/actual-repair.png" }, actor);
    const before = await readFile(path.join(jsonDir, "fixture-support-ticket-submissions.json"), "utf8");
    await assert.rejects(store.updateSubmittedTicketLifecycle({ action: "record_engineer_decision", ticketId: first.id, unitId, decision: "Needs Rework", reason: "" }, reviewer), error => error.status === 400);
    assert.equal(await readFile(path.join(jsonDir, "fixture-support-ticket-submissions.json"), "utf8"), before);
    units[0].isOffline = false; units[0].lastMessageTime = new Date().toISOString();
    await writeFile(path.join(jsonDir, "fixture-entities.json"), JSON.stringify({ units }));
    const closed = await store.updateSubmittedTicketLifecycle({ action: "record_engineer_decision", ticketId: first.id, unitId, decision: "Approved" }, reviewer);
    assert.equal(closed.status, "resolved"); assert.equal(closed.closureReason, "onsite_repaired");
    assert.equal(closed.unitWorkflow[0].repair.reviewHistory.at(-1).reviewerId, reviewer.id);
    await assert.rejects(store.addTicketReply(first.id, "Late reply", customer), error => error.status === 400);
    // Import preserves existing browser record identity/history and is idempotent.
    const legacy = { ...closed, id: "SYN-ADMIN-TICKET-00000000-0000-4000-8000-000000000001", ticketNumber: "LEGACY-001" };
    await assert.rejects(store.importLegacyAdminTicket(legacy, { ...actor, id: "OTHER" }), error => error.status === 400);
    const imported = await store.importLegacyAdminTicket(legacy, actor);
    assert.equal(imported.id, legacy.id); assert.equal(imported.closureReason, "legacy");
    assert.deepEqual(imported.activity, legacy.activity);
    await store.importLegacyAdminTicket(legacy, actor);
    const final = await store.listCustomerSupportTickets(customer);
    assert.equal(final.filter(item => item.id === legacy.id).length, 1);
    assert.equal(final.find(item => item.id === first.id).status, "resolved");
  } finally { await rm(directoryPath, { recursive: true, force: true }); }
});
