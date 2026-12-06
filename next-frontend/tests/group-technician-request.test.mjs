import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/features/technical-support/group-technician-request.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const compiledModule = { exports: {} };
new Function("module", "exports", compiled)(compiledModule, compiledModule.exports);
const { saveGroupTechnicianRequest } = compiledModule.exports;
const details = { technicianId: "TECH-1", visitDate: "2026-12-01", visitTime: "10:30", problemDescription: "Check tracking wiring", locationLabel: "Customer depot", agreementNote: "Confirmed with customer" };
const ready = { state: "ready", data: null };
const ticket = (workflow) => ({
  id: "TICKET-1", units: [{ id: "UNIT-A", name: "Vehicle A", identifier: "DEVICE-A" }, { id: "UNIT-B", name: "Vehicle B", identifier: "DEVICE-B" }],
  unitWorkflow: workflow ?? [{ unitId: "UNIT-A", refreshResult: "offline", customerResponse: "problem" }, { unitId: "UNIT-B", refreshResult: "offline", customerResponse: "problem" }],
});

test("one shared request assigns all pending units to the same technician and visit, preserving each unit identity", async () => {
  const calls = [], progress = [];
  const result = await saveGroupTechnicianRequest(ticket(), details, async request => { calls.push(request); return ready; }, (...value) => progress.push(value));
  assert.deepEqual(result, { completed: ["UNIT-A", "UNIT-B"], failed: [] });
  assert.deepEqual(progress, [[0, 2], [2, 2]]);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].action, "assign_technician_group");
  assert.deepEqual(calls[0].unitIds, ["UNIT-A", "UNIT-B"]);
  assert.equal(calls[0].problemDescription, details.problemDescription);
  assert.equal(calls[0].locationLabel, details.locationLabel);
  assert.equal(calls[0].agreementNote, details.agreementNote);
});

test("existing assignments are preserved and retries target only unsaved units", async () => {
  const calls = [];
  const saved = { technicianId: "OTHER-TECH", visitAt: "2026-11-30T11:00:00Z" };
  const record = ticket([{ unitId: "UNIT-A", refreshResult: "offline", customerResponse: "problem", technicianRequest: saved }, { unitId: "UNIT-B", refreshResult: "offline", customerResponse: "problem" }]);
  const result = await saveGroupTechnicianRequest(record, details, async request => { calls.push(request); return ready; }, () => {});
  assert.deepEqual(calls.flatMap(request => request.unitIds), ["UNIT-B"]);
  assert.deepEqual(result.completed, ["UNIT-B"]);
  assert.deepEqual(record.unitWorkflow[0].technicianRequest, saved);
});

test("online, intentionally stopped, unconfirmed and unrelated units do not receive requests", async () => {
  const calls = [];
  for (const workflow of [
    [{ unitId: "UNIT-A", refreshResult: "online", customerResponse: "problem" }],
    [{ unitId: "UNIT-A", refreshResult: "offline", customerResponse: "stopped" }],
    [{ unitId: "UNIT-A", refreshResult: "offline" }],
    [{ unitId: "OTHER-ACCOUNT-UNIT", refreshResult: "offline", customerResponse: "problem" }],
  ]) {
    const result = await saveGroupTechnicianRequest(ticket(workflow), details, async request => { calls.push(request); return ready; }, () => {});
    assert.deepEqual(result.completed, []);
  }
  assert.deepEqual(calls, []);
});

test("a recorded Technical Support assessment remains eligible for the grouped request", async () => {
  const calls = [];
  const result = await saveGroupTechnicianRequest(ticket([{ unitId: "UNIT-A", refreshResult: "offline", supportEscalationAt: "2026-11-30T10:00:00Z" }]), details, async request => { calls.push(request); return ready; }, () => {});
  assert.deepEqual(result.completed, ["UNIT-A"]);
  assert.equal(calls.length, 1);
});

test("a group API failure reports failure without claiming partial success", async () => {
  const calls = [], progress = [];
  await assert.rejects(saveGroupTechnicianRequest(ticket(), details, async request => {
    calls.push(request);
    return { state: "error", data: null, message: "Owner permission rejected" };
  }, (...value) => progress.push(value)), /Owner permission rejected/);
  assert.equal(calls.length, 1);
  assert.deepEqual(progress, [[0, 2]]);
});

test("incomplete and oversized common details are rejected before creating any assignments", async () => {
  const calls = [];
  const update = async request => { calls.push(request); return ready; };
  await assert.rejects(saveGroupTechnicianRequest(ticket(), { ...details, technicianId: "" }, update, () => {}), /Select a technician/);
  await assert.rejects(saveGroupTechnicianRequest(ticket(), { ...details, problemDescription: "x".repeat(2000) }, update, () => {}), /description is too long/);
  assert.deepEqual(calls, []);
});
