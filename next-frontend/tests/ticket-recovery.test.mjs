import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";

const root = fileURLToPath(new URL("..", import.meta.url));
const nativeRequire = createRequire(import.meta.url);
function loader(cwd = root) {
  const cache = new Map();
  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    if (file.endsWith(".json")) return JSON.parse(readFileSync(file, "utf8"));
    const testModule = { exports: {} }; cache.set(file, testModule);
    const compiled = ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
    const localRequire = id => {
      if (!id.startsWith(".") && !id.startsWith("@/")) return nativeRequire(id);
      const target = id.startsWith("@/") ? path.join(root, "src", id.slice(2)) : path.resolve(path.dirname(file), id);
      const resolved = [target, target + ".ts", target + ".tsx", target + ".json"].find(existsSync);
      if (!resolved) throw Error("Unresolved test import: " + id);
      return load(resolved);
    };
    new Function("module", "exports", "require", "process", compiled)(testModule, testModule.exports, localRequire, { ...process, cwd: () => cwd });
    return testModule.exports;
  }
  return relative => load(path.join(root, relative));
}
const load = loader();
const { canFinishRecoveredTicket, refreshTicketRecovery, finishRecoveredTicket, recoveryStatusMessage } = load("src/features/technical-support/ticket-recovery.ts");
const { recoveryNotifications } = load("src/features/notifications/recovery-notification-state.ts");
const owner = { id: "ADMIN", displayName: "Support Admin", role: "admin" };
const units = () => ["UNIT-A", "UNIT-B"].map(id => ({ id, accountId: "ACCOUNT", isOffline: false, lastMessageTime: new Date().toISOString() }));
const ticket = () => ({
  id: "SYN-TICKET-990", ticketNumber: "RECOVERY-990", accountId: "ACCOUNT", createdByUserId: "CUSTOMER", createdAt: "2026-11-30T10:00:00Z", title: "Offline units", description: "Two units offline", priority: "medium", status: "working", ownerId: owner.id, unitIds: ["UNIT-A", "UNIT-B"], activity: [],
  unitWorkflow: ["UNIT-A", "UNIT-B"].map(unitId => ({ unitId, checkMessageAttemptedAt: "2026-11-30T10:00:00Z", refreshedAt: "2026-11-30T10:00:00Z", refreshResult: "offline" })),
});

test("all units must recover; Finish records one customer update and needs no technician request", () => {
  const record = ticket();
  assert.equal(canFinishRecoveredTicket(record), false);
  refreshTicketRecovery(record, owner, units());
  assert.equal(canFinishRecoveredTicket(record), true);
  finishRecoveredTicket(record, owner, units());
  finishRecoveredTicket(record, owner, units());
  assert.equal(record.status, "resolved");
  assert.equal(canFinishRecoveredTicket(record), false);
  const updates = record.activity.filter(item => item.customerVisible);
  assert.equal(updates.length, 1);
  assert.equal(updates[0].notificationEvent, "ticket_resolved");
  assert.match(updates[0].message, /All 2 units are back online/);
  assert.ok(record.unitWorkflow.every(item => !item.technicianRequest));
});

test("refresh feedback distinguishes confirmed faults, unknown communication, and actual recovery without changing device states", () => {
  const record = ticket();
  record.unitWorkflow.forEach(item => { item.customerResponse = "problem"; });
  assert.match(recoveryStatusMessage(record), /0 \/ 2 units Online; 2 still Offline; 0 not verified.*Select Next/);
  assert.doesNotMatch(recoveryStatusMessage(record), /stale/);
  record.simulation = { enabled: true, units: [], deliveries: [] };
  assert.match(recoveryStatusMessage(record), /Refresh reads the saved scenario; it does not change Offline units to Online/);
  assert.ok(record.unitWorkflow.every(item => item.refreshResult === "offline"));
  record.unitWorkflow[1].refreshResult = "unavailable";
  assert.match(recoveryStatusMessage(record), /1 still Offline; 1 not verified.*missing or stale/);
  delete record.simulation;
  refreshTicketRecovery(record, owner, units());
  assert.match(recoveryStatusMessage(record), /2 \/ 2 units Online; 0 still Offline; 0 not verified.*Select Finish/);
  assert.doesNotMatch(recoveryStatusMessage(record), /missing or stale|Select Next/);
});

test("offline, unknown, no-data, missing and other-account units never allow completion", () => {
  for (const invalid of [{ isOffline: true }, { isOffline: undefined }, { noData: true }, { accountId: "OTHER" }, null]) {
    const record = ticket();
    const current = units();
    if (invalid) Object.assign(current[1], invalid); else current.pop();
    refreshTicketRecovery(record, owner, current);
    assert.equal(canFinishRecoveredTicket(record), false);
    assert.throws(() => finishRecoveredTicket(record, owner, current), /every ticket unit/);
    assert.equal(record.status, "working");
    assert.ok(record.activity.every(item => !item.customerVisible));
  }
});

test("Finish rereads current status and rejects stale Online results", () => {
  const record = ticket();
  refreshTicketRecovery(record, owner, units());
  const current = units(); current[1].isOffline = true;
  assert.equal(canFinishRecoveredTicket(record), true);
  assert.throws(() => finishRecoveredTicket(record, owner, current), /Refresh unit status/);
  assert.equal(record.status, "working");
});

test("ownership, initial checks, nonempty unit selection and no technician assignment are required", () => {
  const record = ticket();
  assert.throws(() => refreshTicketRecovery(record, { id: "OTHER" }, units()), /owner/);
  record.unitWorkflow[0].checkMessageAttemptedAt = undefined;
  assert.throws(() => refreshTicketRecovery(record, owner, units()), /Step 2/);
  assert.equal(canFinishRecoveredTicket({ ...record, unitIds: [] }), false);
  for (const status of ["new", "onsite_request", "resolved"]) assert.equal(canFinishRecoveredTicket({ ...record, status }), false);
  const ready = ticket(); refreshTicketRecovery(ready, owner, units());
  ready.unitWorkflow[0].technicianRequest = { technicianId: "TECH" };
  assert.equal(canFinishRecoveredTicket(ready), false);
  assert.throws(() => finishRecoveredTicket(ready, { id: "OTHER" }, units()), /owner/);
});

test("customer notifications use the saved visible completion event, stay scoped, and preserve read state", () => {
  const record = ticket(); refreshTicketRecovery(record, owner, units()); finishRecoveredTicket(record, owner, units());
  const user = { id: "CUSTOMER", accountId: "ACCOUNT" };
  const notices = recoveryNotifications([record], user, []);
  assert.equal(notices.length, 1); assert.equal(notices[0].unread, true);
  assert.equal(recoveryNotifications([record], user, [notices[0].id])[0].unread, false);
  assert.deepEqual(recoveryNotifications([record], { id: "OTHER", accountId: "OTHER" }, []), []);
  assert.deepEqual(recoveryNotifications([record], { id: "UNMAPPED" }, []), []);
  assert.equal(recoveryNotifications([{ ...record, status: "working" }], user, []).length, 1);
  record.activity.at(-1).customerVisible = false;
  assert.deepEqual(recoveryNotifications([record], user, []), []);
});

test("server store reads fresh unit data, persists completion once, and prevents unauthorized or stale closure", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "observer-recovery-"));
  try {
    const jsonDir = path.join(directory, "integration", "json"); await mkdir(jsonDir, { recursive: true });
    const storePath = path.join(jsonDir, "fixture-support-ticket-submissions.json");
    const entitiesPath = path.join(jsonDir, "fixture-entities.json");
    await writeFile(storePath, JSON.stringify({ dataClassification: "synthetic", tickets: [ticket()] }));
    await writeFile(entitiesPath, JSON.stringify({ units: units() }));
    const { updateSubmittedTicketRecovery, listCustomerSupportTickets } = loader(directory)("src/lib/support-ticket-json-store.ts");
    const refresh = (record, current) => refreshTicketRecovery(record, owner, current);
    const finish = (record, current) => finishRecoveredTicket(record, owner, current);
    await assert.rejects(updateSubmittedTicketRecovery("SYN-TICKET-990", { ...owner, role: "customer" }, refresh), error => error.status === 403);
    await assert.rejects(updateSubmittedTicketRecovery("SYN-TICKET-990", { ...owner, id: "OTHER" }, refresh), error => error.status === 403);
    await updateSubmittedTicketRecovery("SYN-TICKET-990", owner, refresh);
    const offline = units(); offline[1].isOffline = true;
    await writeFile(entitiesPath, JSON.stringify({ units: offline }));
    const before = await readFile(storePath, "utf8");
    await assert.rejects(updateSubmittedTicketRecovery("SYN-TICKET-990", owner, finish), error => error.status === 400);
    assert.equal(await readFile(storePath, "utf8"), before);
    await writeFile(entitiesPath, JSON.stringify({ units: units() }));
    await Promise.all([updateSubmittedTicketRecovery("SYN-TICKET-990", owner, finish), updateSubmittedTicketRecovery("SYN-TICKET-990", owner, finish)]);
    const saved = JSON.parse(await readFile(storePath, "utf8")).tickets[0];
    assert.equal(saved.status, "resolved");
    assert.equal(saved.activity.filter(item => item.notificationEvent === "ticket_resolved").length, 1);
    assert.equal((await listCustomerSupportTickets({ id: "CUSTOMER", role: "customer", accountId: "ACCOUNT" }))[0].status, "resolved");
    assert.deepEqual(await listCustomerSupportTickets({ id: "OTHER", role: "customer", accountId: "OTHER" }), []);
  } finally { await rm(directory, { recursive: true, force: true }); }
});
