import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/features/technical-support/initial-unit-check.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const compiledModule = { exports: {} };
new Function("module", "exports", compiled)(compiledModule, compiledModule.exports);
const { runInitialUnitChecks } = compiledModule.exports;
const ready = { state: "ready", data: null };
const ticket = (unitWorkflow = []) => ({ id: "TICKET-A", units: [{ id: "UNIT-A", name: "Vehicle A" }, { id: "UNIT-B", name: "Vehicle B" }], unitWorkflow });

test("one bulk operation checks and refreshes every ticket unit, reporting progress", async () => {
  const calls = [], progress = [];
  const result = await runInitialUnitChecks(ticket(), ["UNIT-A", "UNIT-B"], async request => { calls.push(request); return ready; }, (...value) => progress.push(value));
  assert.deepEqual(calls.map(({ action, unitId }) => [action, unitId]), [["record_check_pending", "UNIT-A"], ["refresh_unit_status", "UNIT-A"], ["record_check_pending", "UNIT-B"], ["refresh_unit_status", "UNIT-B"]]);
  assert.ok(calls.every(request => request.ticketId === "TICKET-A"));
  assert.deepEqual(result, { completed: ["UNIT-A", "UNIT-B"], failed: [] });
  assert.deepEqual(progress, [[0, 2], [1, 2], [2, 2]]);
});

test("completed, duplicate and unrelated units never produce another message attempt", async () => {
  const calls = [];
  const result = await runInitialUnitChecks(ticket([{ unitId: "UNIT-A", refreshResult: "online" }]), ["UNIT-A", "UNIT-B", "UNIT-B", "OTHER-ACCOUNT-UNIT"], async request => { calls.push(request); return ready; }, () => {});
  assert.deepEqual(calls.map(request => request.unitId), ["UNIT-B", "UNIT-B"]);
  assert.deepEqual(result.completed, ["UNIT-B"]);
});

test("one failed message attempt does not refresh that unit or stop the remaining units", async () => {
  const calls = [];
  const result = await runInitialUnitChecks(ticket(), ["UNIT-A", "UNIT-B"], async request => {
    calls.push(request);
    return request.unitId === "UNIT-A" ? { state: "error", data: null, message: "Ownership rejected" } : ready;
  }, () => {});
  assert.deepEqual(calls.map(({ action, unitId }) => [action, unitId]), [["record_check_pending", "UNIT-A"], ["record_check_pending", "UNIT-B"], ["refresh_unit_status", "UNIT-B"]]);
  assert.deepEqual(result.completed, ["UNIT-B"]);
  assert.deepEqual(result.failed, [{ unitId: "UNIT-A", unitName: "Vehicle A", message: "Ownership rejected" }]);
});

test("retrying after a partial save refreshes the pending unit without recording another message", async () => {
  const calls = [];
  const result = await runInitialUnitChecks(ticket([{ unitId: "UNIT-A", checkMessageAttemptedAt: "2026-11-30T08:00:00Z" }, { unitId: "UNIT-B", refreshResult: "offline" }]), ["UNIT-A", "UNIT-B"], async request => { calls.push(request); return ready; }, () => {});
  assert.deepEqual(calls, [{ action: "refresh_unit_status", ticketId: "TICKET-A", unitId: "UNIT-A" }]);
  assert.deepEqual(result, { completed: ["UNIT-A"], failed: [] });
});

test("network and unavailable-integration failures are reported per unit without successful delivery claims", async () => {
  const result = await runInitialUnitChecks(ticket(), ["UNIT-A", "UNIT-B"], async request => {
    if (request.unitId === "UNIT-A") throw new Error("Connection lost");
    return { state: "integration_unavailable", data: null, message: "Integration unavailable" };
  }, () => {});
  assert.deepEqual(result.completed, []);
  assert.deepEqual(result.failed.map(item => item.message), ["Connection lost", "Integration unavailable"]);
});
