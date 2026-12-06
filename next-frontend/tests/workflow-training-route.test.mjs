import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, mkdir, copyFile, readFile, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
import { typescriptLoader } from "./helpers/typescript-loader.mjs";
const require = createRequire(import.meta.url), { NextRequest } = require("next/server");

test("training API uses the authenticated identity, denies role spoofing and disables all scenarios outside Development", async () => {
  const temp = await mkdtemp(path.join(tmpdir(), "observer-training-route-")); const tokens = []; let sessions;
  try {
    const jsonDir = path.join(temp, "integration/json"); await mkdir(jsonDir, { recursive: true });
    for (const filename of ["fixture-entities.json", "technical-support-test-workflow.json", "development-workflow-skips.json"]) {
      await copyFile(new URL(`../integration/json/${filename}`, import.meta.url), path.join(jsonDir, filename)).catch(error => { if (error.code !== "ENOENT") throw error; });
    }
    const load = typescriptLoader(temp, { ...process.env, NODE_ENV: "development", NEXT_PUBLIC_OBSERVER_DATA_PROVIDER: "development-json" });
    sessions = load("src/lib/development-customer-session.ts"); const route = load("src/app/api/development/support-tickets/route.ts");
    const token = id => { const value = sessions.createDevelopmentSession(id, "admin").token; tokens.push(value); return value; };
    const owner = token("SYN-USER-ADMIN-NADA"), technician = token("SYN-USER-WORKFLOW-TECH"), customer = token("SYN-USER-NADA");
    const request = (body, session, origin = "http://127.0.0.1:3001") => new NextRequest("http://127.0.0.1:3001/api/development/support-tickets", { method: "POST", headers: { cookie: `${sessions.developmentSessionCookieName}=${session}`, origin, host: "127.0.0.1:3001", "content-type": "application/json" }, body: JSON.stringify(body) });
    const create = { action: "create_simulation_ticket", actorId: "SYN-USER-ADMIN-NADA", role: "admin", employeeRole: "admin" };
    assert.equal((await route.POST(request(create, customer))).status, 403);
    assert.equal((await route.POST(request(create, technician))).status, 403);
    assert.equal((await route.POST(request(create, owner, "https://outside.example"))).status, 403);
    const response = await route.POST(request(create, owner)); assert.equal(response.status, 201);
    const { ticket } = await response.json(); assert.equal(ticket.simulation.enabled, true); assert.equal(ticket.createdByAdminId, "SYN-USER-ADMIN-NADA");
    const patch = request({ ticketId: ticket.id }, technician); Object.defineProperty(patch, "method", { value: "PATCH" });
    assert.equal((await route.PATCH(patch)).status, 403);
    const production = typescriptLoader(temp, { ...process.env, NODE_ENV: "production", NEXT_PUBLIC_OBSERVER_DATA_PROVIDER: "development-json" })("src/app/api/development/support-tickets/route.ts");
    assert.equal((await production.POST(request(create, owner))).status, 404);
    // The older isolated ticket also remains reviewable by the independent reviewer.
    const workflowPath = path.join(jsonDir, "technical-support-test-workflow.json"), fixture = JSON.parse(await readFile(workflowPath, "utf8"));
    fixture.ticket.status = "onsite_request"; fixture.ticket.ownerId = "SYN-USER-ADMIN-NADA"; fixture.ticket.activity = [];
    const unitId = fixture.ticket.unitIds[0], now = new Date().toISOString();
    fixture.ticket.unitWorkflow = [{ unitId, checkMessageAttemptedAt: now, refreshedAt: now, refreshResult: "offline", technicianRequest: { technicianId: "SYN-TS-TECH-001", technicianName: "Test technician", visitAt: now, problemDescription: "Repair", status: "development_saved", recordedAt: now }, repair: { status: "Pending Review", recordedById: "SYN-USER-ADMIN-NADA", repairNotes: "Repaired wiring", photoUrl: "https://example.test/evidence.png", reviewHistory: [] } }];
    await writeFile(workflowPath, JSON.stringify(fixture));
    await copyFile(new URL("../integration/json/technical-support-test-units.json", import.meta.url), path.join(jsonDir, "technical-support-test-units.json"));
    const reviewer = token("SYN-USER-WORKFLOW-REVIEW");
    assert.equal((await route.POST(request({ action: "import_legacy_admin_ticket", ticket: { ...ticket, id: "SYN-ADMIN-TICKET-00000000-0000-4000-8000-000000000001", createdByAdminId: "SYN-USER-WORKFLOW-REVIEW" } }, reviewer))).status, 403);
    const reviewRequest = request({ action: "record_engineer_decision", ticketId: "SYN-TICKET-900", unitId, decision: "Approved" }, reviewer); Object.defineProperty(reviewRequest, "method", { value: "PATCH" });
    const reviewResponse = await route.PATCH(reviewRequest); assert.equal(reviewResponse.status, 200);
    assert.equal((await reviewResponse.json()).ticket.unitWorkflow[0].repair.reviewHistory[0].reviewerId, "SYN-USER-WORKFLOW-REVIEW");
  } finally { for (const token of tokens) sessions?.revokeDevelopmentSession(token); await rm(temp, { recursive: true, force: true }); }
});
