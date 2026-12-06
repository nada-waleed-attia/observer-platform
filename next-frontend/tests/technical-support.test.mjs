// EDIT BY NADA: Focused static safeguards for the Development-only four-tab Technical Support workflow.
import assert from "node:assert/strict";
import { mkdtemp, readFile, rename, rm, unlink, writeFile } from "node:fs/promises";
import { readFileSync as readSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";

const read = (path) => readSync(new URL(path, import.meta.url), "utf8");
const workspace = read("../src/features/technical-support/TechnicalSupportWorkspace.tsx");
const confirmation = read("../src/features/technical-support/CustomerConfirmationPanel.tsx");
const lifecycle = read("../src/features/technical-support/ticket-lifecycle.ts");
const initialChecks = read("../src/features/technical-support/initial-unit-check.ts");
const stepStatusSource = read("../src/features/technical-support/technical-support-step-status.ts");
const engineerReview = read("../src/features/technical-support/EngineerReviewWorkspace.tsx");
const provider = read("../src/features/preview-data/developmentJsonProvider.ts");
const fixtures = read("../src/features/preview-data/PreviewDataProvider.tsx");
const store = read("../src/lib/support-ticket-json-store.ts");
const adapter = read("../src/features/technical-support/technical-support-adapter.ts");
const css = read("../public/observer-assets/technical-support.css");
const authFixture = JSON.parse(read("../integration/json/fixture-auth-users.json"));
const testTechnicians = JSON.parse(read("../integration/json/technical-support-test-technicians.json"));
const testAssignments = JSON.parse(read("../integration/json/technical-support-test-assignments.json"));
const testWorkflowStore = read("../src/lib/development-test-workflow-store.ts");
const developmentRoute = read("../src/app/api/development/support-tickets/route.ts");

test("the workflow uses four direct tabs and has no rendered View Step or Skip control", () => {
  assert.match(workspace, /role="tablist" aria-label="Ticket handling workflow tabs"/);
  assert.match(workspace, /Take Ownership/);
  assert.match(workspace, /Unit Initial Check & Refresh/);
  assert.match(workspace, /Customer Confirmation/);
  assert.match(workspace, /Send to Technician/);
  assert.match(workspace, /onClick=\{\(\) => onTabChange\(step\)\}/);
  assert.doesNotMatch(workspace, />View Step/);
  assert.doesNotMatch(workspace, />Skip Step/);
  assert.match(css, /ts-workflow-tabs/);
});

test("ownership remains the mandatory server-authorized gate", () => {
  assert.match(workspace, /const ownershipComplete = ticket\.status !== "new" && Boolean\(ticket\.owner\?\.id\)/);
  assert.match(workspace, /disabled=\{busy \|\| reviewMode \|\| !ownedByCurrentUser \|\| !pendingCheckUnits\.length\}/);
  assert.match(store, /Take ownership before recording this ticket workflow/);
  assert.match(store, /ticket\.status === "new" \|\| !ticket\.ownerId/);
  assert.match(store, /ticket\.ownerId !== owner\.id/);
  assert.match(store, /ticket\.ownerId = owner\.id/);
  assert.match(store, /ticket\.ownerName = owner\.displayName/);
});

test("the unit check is an explicitly safe Development simulation", () => {
  assert.match(workspace, /Demo\/Test Mode/);
  assert.match(workspace, /"Send Message to All Units"/);
  assert.match(workspace, /const sendMessageAndRefresh = async/);
  assert.match(initialChecks, /action: "record_check_pending"[\s\S]*action: "refresh_unit_status"/);
  assert.match(workspace, /No device command or external message is sent/);
  assert.match(workspace, /Online — Recovered/);
  assert.match(workspace, /Still Offline/);
  assert.match(store, /Pending Integration; no command was sent/);
  assert.doesNotMatch(adapter, /https?:\/\//);
});

test("grouped customer confirmation supports mixed responses and one atomic save", () => {
  assert.match(workspace, /CustomerConfirmationPanel ticket=\{ticket\}/);
  assert.match(workspace, /action: "record_group_confirmation"/);
  assert.match(confirmation, /responses = units.map/);
  assert.match(confirmation, /Different responses for some units/);
  assert.match(confirmation, /ts-unit-exceptions-scroll/);
  assert.doesNotMatch(workspace, /<legend>Affected Units<\/legend>|<strong>Affected units:<\/strong>/);
});

test("Step 3 requires contact evidence and offers a scheduled no-reply follow-up", () => {
  for (const value of ["Contact Method", "Phone", "WhatsApp", "Email", "Contact Date", "Problem Description", "Intentionally stopped", "Actual problem", "Next follow-up"]) assert.ok(confirmation.includes(value));
  assert.match(confirmation, /waiting && !followUp/);
  assert.match(confirmation, /cairoInstant\(followUp\)/);
  assert.match(confirmation, /note.trim\(\).length < 3/);
});

test("revalidation preserves the mounted workspace selection and tab state", () => {
  assert.match(workspace, /const retryWorkspace = \(\) => \{ setDataRevision/);
  assert.doesNotMatch(workspace, /const retryWorkspace = \(\) => \{ setWorkspace\(\{ loading: true, result: null \}\)/);
  assert.match(workspace, /workflowTabs\[selectedTicket\.id\]/);
});

test("Engineer Review renders automatically at the bottom of Technical Support", () => {
  assert.doesNotMatch(workspace, /import EngineerReviewWorkspace from "\.\/EngineerReviewWorkspace"/);
  assert.match(workspace, /lazy\(\(\) => import\("\.\/EngineerReviewWorkspace"\)\)/);
  assert.doesNotMatch(workspace, /Review repaired units|engineerReviewOpen/);
  assert.match(workspace, /<div id="engineer-review-slot">\s*<Suspense fallback=\{<EngineerReviewLoading \/>}>\s*<EngineerReviewWorkspace refreshKey=/);
  assert.ok(workspace.indexOf('id="engineer-review-slot"') > workspace.indexOf('aria-label="Ticket details workspace"'));
  assert.match(workspace, /className="engineer-review engineer-review--loading"/);
  assert.match(css, /\.engineer-review--loading\{min-height:520px/);
  assert.match(engineerReview, /useEffect\(\(\) => \{[\s\S]*engineerReviewAdapter\.loadWorkspace\(\)/);
});

test("the ticket queue scrolls independently and ends level with the ticket details on desktop", () => {
  assert.match(css, /@media\(min-width:901px\)\{\.ts-workspace\{align-items:stretch\}/);
  assert.match(css, /\.ts-ticket-directory\{[^}]*display:flex;[^}]*min-height:0;[^}]*flex-direction:column;[^}]*align-self:stretch/);
  assert.match(css, /\.ts-ticket-directory>header\{flex:0 0 auto\}/);
  assert.match(css, /\.ts-ticket-list\{[^}]*min-height:0;flex:1 1 0;[^}]*overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain/);
  assert.doesNotMatch(css, /\.ts-ticket-list\{[^}]*[;{]height:/);
});

test("workflow actions stay local and every step has a guarded Next button", () => {
  assert.doesNotMatch(workspace, /window\.scrollTo\(/);
  assert.doesNotMatch(workspace, /location\.reload\(/);
  assert.doesNotMatch(workspace, /router\.refresh\(/);
  assert.doesNotMatch(workspace, /window\.location\.reload/);
  assert.match(workspace, /<button type="button" className="ts-workflow-next"[\s\S]*>Next<\/button>/);
  assert.match(workspace, /disabled=\{busy \|\| !canNext\}[\s\S]*onClick=\{\(\) => onTabChange\(nextStep\(\)\)\}/);
  assert.match(workspace, /const canNext =/);
  assert.match(workspace, /setDataRevision/);
});

test("old Step 3 implementation is removed and only the simplified form remains", () => {
  assert.doesNotMatch(workspace, /function CustomerResponseForm/);
  assert.doesNotMatch(workspace, /Units Awaiting Customer Confirmation/);
  assert.doesNotMatch(workspace, /Save Customer Confirmation/);
  assert.doesNotMatch(workspace, /Contact \/ Source Note/);
  assert.doesNotMatch(workspace, /Contact Time/);
  assert.doesNotMatch(workspace, /<option value="other">/);
  assert.match(confirmation, /ts-customer-confirmation-form/);
  assert.match(confirmation, /Problem Description/);
  assert.match(confirmation, /<span>Contact Date<\/span>/);
});

test("customer confirmation requires evidence and remains distinct from internal assessment", () => {
  assert.match(confirmation, /Contact Method/);
  assert.match(confirmation, /Problem Description/);
  assert.match(confirmation, />Phone</);
  assert.match(confirmation, />WhatsApp</);
  assert.match(confirmation, />Email</);
  assert.match(confirmation, />Units are intentionally stopped</);
  assert.match(confirmation, />Customer reports an actual problem</);
  assert.match(store, /Choose how the customer response was received/);
  assert.match(store, /Enter a meaningful customer contact\/source note/);
  assert.match(store, /workflow\.customerResponseRecorderId = owner\.id/);
  assert.match(store, /workflow\.customerResponseRecorderName = owner\.displayName/);
});

test("intentional stops stay ineligible for technician intervention", () => {
  assert.match(stepStatusSource, /unit\.customerResponse === "problem" \|\| Boolean\(unit\.supportEscalationAt\)/);
  assert.match(lifecycle, /item\.customerResponse !== "problem" && !item\.supportEscalationAt/);
  assert.match(workspace, /Technician notification Pending Integration/);
  assert.match(workspace, /Save Technician Request/);
});

function getStep4State() {
  const compiled = ts.transpileModule(stepStatusSource, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const vmModule = { exports: {} };
  vm.runInNewContext(compiled, { module: vmModule, exports: vmModule.exports });
  return vmModule.exports.getStep4State;
}

test("Step 4 remains not required when there are no offline units", () => {
  assert.equal(getStep4State()(true, []).status, "no_technician_required");
});

test("only intentionally stopped units do not require technician assignment", () => {
  assert.equal(getStep4State()(true, [{ customerResponse: "stopped" }]).status, "no_technician_required");
});

test("one customer-reported problem without an assignment keeps Step 4 active", () => {
  assert.equal(getStep4State()(true, [{ customerResponse: "problem" }]).status, "active");
});

test("partially assigned eligible units keep Step 4 active", () => {
  assert.equal(getStep4State()(true, [
    { customerResponse: "problem", technicianRequest: { id: "saved" } },
    { supportEscalationAt: "2026-11-23T12:00:00.000Z" },
  ]).status, "active");
});

test("Step 4 is completed only when every required unit has an assignment", () => {
  assert.equal(getStep4State()(true, [
    { customerResponse: "problem", technicianRequest: { id: "saved-1" } },
    { supportEscalationAt: "2026-11-23T12:00:00.000Z", technicianRequest: { id: "saved-2" } },
  ]).status, "completed");
});

test("an empty assignment list is never proof that Step 4 is completed", () => {
  assert.notEqual(getStep4State()(true, []).status, "completed");
});

test("Step 4 uses the three distinct user-facing status states", () => {
  assert.match(workspace, /"No Technician Required"/);
  assert.match(workspace, /step4State\.status === "active" \? "Active"/);
  assert.match(workspace, /step4State\.status === "completed" \? "Completed"/);
  assert.match(workspace, /const step4ExecutionEligible = step4State\.status === "active"/);
});

test("dedicated Development admin is isolated and Nada remains a customer", () => {
  const admin = authFixture.users.find((user) => user.email === "admin@gmail.com");
  const nada = authFixture.users.find((user) => user.email === "nada@gmail.com");
  assert.equal(admin?.role, "admin");
  assert.equal(admin?.passwordHash.includes("nada12"), false);
  assert.equal(nada?.role, "customer");
  assert.equal(nada?.accountId, "SYN-ACCOUNT-004");
});

test("new synthetic data is separate and scoped only to the dedicated Development admin", () => {
  assert.match(fixtures, /technical-support-test-customers\.json/);
  assert.match(fixtures, /technical-support-test-units\.json/);
  assert.match(fixtures, /technical-support-test-technicians\.json/);
  assert.doesNotMatch(fixtures, /technical-support-test-assignments\.json|technical-support-test-workflow\.json/);
  assert.equal(testTechnicians.scopeEmail, "admin@gmail.com");
  assert.equal(testAssignments.scopeEmail, "admin@gmail.com");
  assert.match(provider, /user\.email === "admin@gmail\.com"/);
  assert.match(provider, /technicalSupportTestTechnicians\.scopeEmail === user\.email/);
  assert.match(testWorkflowStore, /technical-support-test-assignments\.json/);
  assert.match(testWorkflowStore, /technical-support-test-workflow\.json/);
});

test("the UI keeps a tab choice per ticket and does not save while switching", () => {
  assert.match(workspace, /useState<Record<string, WorkflowViewStep>>\(\{\}\)/);
  assert.match(workspace, /\[selectedTicket\.id\]: step/);
  assert.match(workspace, /activeWorkflowTab=\{workflowTabs\[selectedTicket\.id\]\}/);
  assert.match(workspace, /onWorkflowTabChange=\{\(step\) => setWorkflowTabs/);
});

test("the dedicated test ticket uses isolated workflow and assignment stores", () => {
  assert.match(testWorkflowStore, /technical-support-test-workflow\.json/);
  assert.match(testWorkflowStore, /technical-support-test-assignments\.json/);
  assert.match(testWorkflowStore, /user\.email === scopeEmail/);
  assert.match(testWorkflowStore, /assignments\.assignments\.some/);
  assert.match(testWorkflowStore, /customerContactedAt = contactAt\.toISOString\(\)/);
  assert.match(testWorkflowStore, /recordedById: owner\.id/);
  assert.match(testWorkflowStore, /recordedByName: owner\.displayName/);
});

test("Reset Test Workflow is confirmation-gated, exact-ticket-only, and Development Admin-authorized", () => {
  assert.match(workspace, /Reset Test Workflow/);
  assert.match(workspace, /window\.confirm\("Reset this test workflow\?/);
  assert.match(workspace, /ticket\.id !== "SYN-TICKET-900"/);
  assert.match(testWorkflowStore, /baselineFixture/);
  assert.match(testWorkflowStore, /user\.role === "admin" && user\.email === scopeEmail/);
  assert.match(testWorkflowStore, /ticketId !== baselineFixture\.ticket\.id/);
  assert.match(testWorkflowStore, /assignment\.ticketId !== ticketId/);
  assert.match(testWorkflowStore, /replaceResetFiles/);
  assert.match(testWorkflowStore, /previousWorkflow/);
  assert.match(testWorkflowStore, /previousAssignments/);
  assert.match(developmentRoute, /resetDevelopmentTestWorkflow/);
  assert.match(developmentRoute, /payloadRecord\?\.action === "reset_test_workflow"/);
});

async function loadResetBehaviorModule(directory) {
  const workflowPath = path.join(directory, "workflow.json");
  const assignmentsPath = path.join(directory, "assignments.json");
  const baseline = JSON.parse(read("../integration/json/technical-support-test-workflow.baseline.json"));
  const modified = structuredClone(baseline);
  modified.ticket.status = "working";
  modified.ticket.ownerId = "SYN-USER-ADMIN-NADA";
  modified.ticket.ownerName = "Development Test Admin";
  modified.ticket.unitWorkflow = [{ unitId: "SYN-UNIT-TS-TEST-001", refreshResult: "offline" }];
  modified.extraRecord = { preserved: true };
  const assignments = {
    dataClassification: "synthetic-development-test-only",
    scopeEmail: "admin@gmail.com",
    storeMetadata: { unrelated: "keep-me" },
    assignments: [
      { id: "target", ticketId: "SYN-TICKET-900", unitId: "SYN-UNIT-TS-TEST-001" },
      { id: "other", ticketId: "SYN-TICKET-901", unitId: "SYN-UNIT-OTHER", unchanged: true },
    ],
  };
  await writeFile(workflowPath, JSON.stringify(modified));
  await writeFile(assignmentsPath, JSON.stringify(assignments));
  const source = read("../src/lib/development-test-workflow-store.ts")
    .replace(/import \{ randomUUID \} from "node:crypto";\n/, "const randomUUID = cryptoRandomUUID;\n")
    .replace(/import \{ readFile, rename, unlink, writeFile \} from "node:fs\/promises";\n/, "const readFile = fsReadFile;\nconst rename = fsRename;\nconst unlink = fsUnlink;\nconst writeFile = fsWriteFile;\n")
    .replace(/import path from "node:path";\n/, "const path = nodePath;\n")
    .replace(/import testWorkflowFixture[^;]+;\n/, "const testWorkflowFixture = baselineFixture;\n")
    .replace(/import baselineFixture[^;]+;\n/, "")
    .replace(/import testUnits[^;]+;\n/, "const testUnits = { units: [] };\n")
    .replace(/import testTechnicians[^;]+;\n/, "const testTechnicians = { technicians: [] };\n")
    .replace(/import \{ DevelopmentTicketRequestError, requireDevelopmentTicketOwner, validateDevelopmentTechnicianRequest \} from "\.\/development-ticket-request";\n/, "");
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const vmModule = { exports: {} };
  const localRequire = createRequire(import.meta.url);
  class TestError extends Error { constructor(status, message) { super(message); this.status = status; } }
  vm.runInNewContext(compiled, {
    module: vmModule,
    exports: vmModule.exports,
    require: localRequire,
    baselineFixture: baseline,
    structuredClone,
    cryptoRandomUUID: randomUUID,
    fsReadFile: readFile,
    fsRename: rename,
    fsUnlink: unlink,
    fsWriteFile: writeFile,
    nodePath: path,
    process,
    DevelopmentTicketRequestError: TestError,
    requireDevelopmentTicketOwner: () => ({ id: "SYN-USER-ADMIN-NADA", displayName: "Development Test Admin" }),
    validateDevelopmentTechnicianRequest: () => { },
  });
  return {
    baseline,
    modified,
    assignments,
    workflowPath,
    assignmentsPath,
    reset: vmModule.exports.resetDevelopmentTestWorkflowAtPaths,
    replaceResetFiles: vmModule.exports.replaceResetFiles,
  };
}

test("Authorized Development Admin succeeds reset in an isolated temp directory", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "observer-reset-test-"));
  try {
    const ctx = await loadResetBehaviorModule(directory);
    await ctx.reset("SYN-TICKET-900", { role: "admin", email: "admin@gmail.com" }, { workflowPath: ctx.workflowPath, assignmentsPath: ctx.assignmentsPath });
    assert.deepEqual(JSON.parse(await readFile(ctx.workflowPath, "utf8")), ctx.baseline);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test("Customer and wrong-email admin are rejected by reset behavior", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "observer-reset-test-"));
  try {
    const ctx = await loadResetBehaviorModule(directory);
    await assert.rejects(ctx.reset("SYN-TICKET-900", { role: "customer", email: "nada@gmail.com" }, { workflowPath: ctx.workflowPath, assignmentsPath: ctx.assignmentsPath }), { status: 403 });
    await assert.rejects(ctx.reset("SYN-TICKET-900", { role: "admin", email: "other@example.test" }, { workflowPath: ctx.workflowPath, assignmentsPath: ctx.assignmentsPath }), { status: 403 });
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test("Other ticket IDs are rejected by reset behavior", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "observer-reset-test-"));
  try {
    const ctx = await loadResetBehaviorModule(directory);
    await assert.rejects(ctx.reset("SYN-TICKET-901", { role: "admin", email: "admin@gmail.com" }, { workflowPath: ctx.workflowPath, assignmentsPath: ctx.assignmentsPath }), { status: 404 });
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test("Only the target workflow record is reset", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "observer-reset-test-"));
  try {
    const ctx = await loadResetBehaviorModule(directory);
    await ctx.reset("SYN-TICKET-900", { role: "admin", email: "admin@gmail.com" }, { workflowPath: ctx.workflowPath, assignmentsPath: ctx.assignmentsPath });
    const resetWorkflow = JSON.parse(await readFile(ctx.workflowPath, "utf8"));
    assert.deepEqual(resetWorkflow, ctx.baseline);
    assert.equal(resetWorkflow.ticket.id, "SYN-TICKET-900");
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test("Only target technician assignments are removed", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "observer-reset-test-"));
  try {
    const ctx = await loadResetBehaviorModule(directory);
    await ctx.reset("SYN-TICKET-900", { role: "admin", email: "admin@gmail.com" }, { workflowPath: ctx.workflowPath, assignmentsPath: ctx.assignmentsPath });
    const retained = JSON.parse(await readFile(ctx.assignmentsPath, "utf8"));
    assert.deepEqual(retained.assignments, [ctx.assignments.assignments[1]]);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test("Unrelated records remain unchanged after reset", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "observer-reset-test-"));
  try {
    const ctx = await loadResetBehaviorModule(directory);
    await ctx.reset("SYN-TICKET-900", { role: "admin", email: "admin@gmail.com" }, { workflowPath: ctx.workflowPath, assignmentsPath: ctx.assignmentsPath });
    const retained = JSON.parse(await readFile(ctx.assignmentsPath, "utf8"));
    assert.deepEqual(retained.storeMetadata, ctx.assignments.storeMetadata);
    assert.deepEqual(retained.assignments[0], ctx.assignments.assignments[1]);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test("Workflow write failure preserves existing workflow and assignment data", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "observer-reset-test-"));
  try {
    const ctx = await loadResetBehaviorModule(directory);
    const replacement = { dataClassification: "synthetic-development-test-only", scopeEmail: "admin@gmail.com", ticket: ctx.baseline.ticket };
    const retainedAssignments = { ...ctx.assignments, assignments: [ctx.assignments.assignments[1]] };
    let assignmentWriteCount = 0;
    const injectedWrite = async (file, value) => {
      if (file === ctx.assignmentsPath) {
        assignmentWriteCount++;
        await writeFile(file, JSON.stringify(value));
        return;
      }
      throw new Error("controlled workflow write failure");
    };
    await assert.rejects(
      ctx.replaceResetFiles(replacement, retainedAssignments, { workflowPath: ctx.workflowPath, assignmentsPath: ctx.assignmentsPath }, injectedWrite),
      /controlled workflow write failure/,
    );
    assert.equal(assignmentWriteCount, 1);
    assert.deepEqual(JSON.parse(await readFile(ctx.workflowPath, "utf8")), ctx.modified);
    assert.deepEqual(JSON.parse(await readFile(ctx.assignmentsPath, "utf8")), ctx.assignments);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test("Assignment write failure rolls back both workflow and assignment files", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "observer-reset-test-"));
  try {
    const ctx = await loadResetBehaviorModule(directory);
    const replacement = { dataClassification: "synthetic-development-test-only", scopeEmail: "admin@gmail.com", ticket: ctx.baseline.ticket };
    const retainedAssignments = { ...ctx.assignments, assignments: [ctx.assignments.assignments[1]] };
    const injectedWrite = async (file) => {
      if (file === ctx.assignmentsPath) throw new Error("controlled assignment write failure");
      await writeFile(file, JSON.stringify(replacement));
    };
    await assert.rejects(
      ctx.replaceResetFiles(replacement, retainedAssignments, { workflowPath: ctx.workflowPath, assignmentsPath: ctx.assignmentsPath }, injectedWrite),
      /controlled assignment write failure/,
    );
    assert.deepEqual(JSON.parse(await readFile(ctx.workflowPath, "utf8")), ctx.modified);
    assert.deepEqual(JSON.parse(await readFile(ctx.assignmentsPath, "utf8")), ctx.assignments);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test("Successful reset persists after rereading both isolated files", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "observer-reset-test-"));
  try {
    const ctx = await loadResetBehaviorModule(directory);
    const result = await ctx.reset("SYN-TICKET-900", { role: "admin", email: "admin@gmail.com" }, { workflowPath: ctx.workflowPath, assignmentsPath: ctx.assignmentsPath });
    const rereadWorkflow = JSON.parse(await readFile(ctx.workflowPath, "utf8"));
    const rereadAssignments = JSON.parse(await readFile(ctx.assignmentsPath, "utf8"));
    assert.equal(result.id, "SYN-TICKET-900");
    assert.deepEqual(rereadWorkflow, ctx.baseline);
    assert.deepEqual(rereadAssignments.assignments, [ctx.assignments.assignments[1]]);
  } finally { await rm(directory, { recursive: true, force: true }); }
});
