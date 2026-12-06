import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
import { typescriptLoader } from "./helpers/typescript-loader.mjs";
const require = createRequire(import.meta.url), { NextRequest } = require("next/server");
const { canCustomerEditTicket } = typescriptLoader()("src/features/operations/customer-ticket-edit.ts");
const customer = { id: "SYN-USER-NADA", displayName: "Nada Test Customer", role: "customer", accountId: "SYN-ACCOUNT-004", accountName: "Nada Test Customer" };
const admin = { id: "SYN-USER-ADMIN-NADA", displayName: "Support admin", role: "admin" };
async function fixture() {
  const directory = await mkdtemp(path.join(tmpdir(), "observer-customer-edit-"));
  const jsonDir = path.join(directory, "integration/json"); await mkdir(jsonDir, { recursive: true });
  const units = ["A", "B", "C"].map(letter => ({ id: `SYN-UNIT-EDIT-${letter}`, name: `Edit unit ${letter}`, accountId: customer.accountId, isOffline: true, eligible: true, offlineDurationHours: 48, lastMessageTime: new Date(Date.now() - 48 * 3600000).toISOString() }));
  units.push({ ...units[0], id: "SYN-UNIT-EDIT-FOREIGN", accountId: "SYN-ACCOUNT-002" });
  const entitiesPath = path.join(jsonDir, "fixture-entities.json"), storePath = path.join(jsonDir, "fixture-support-ticket-submissions.json");
  await writeFile(entitiesPath, JSON.stringify({ units }));
  const load = typescriptLoader(directory, { ...process.env, NODE_ENV: "development", NEXT_PUBLIC_OBSERVER_DATA_PROVIDER: "development-json" });
  const store = load("src/lib/support-ticket-json-store.ts");
  const ticket = await store.createSubmittedSupportTicket({ title: "Original fault", unitIds: [units[0].id] }, customer);
  const edit = (patch = {}) => ({ action: "edit_customer_ticket", ticketId: ticket.id, title: "Corrected fault", unitIds: [units[0].id, units[1].id], expectedEditVersion: 0, ...patch });
  return { directory, units, entitiesPath, storePath, store, load, ticket, edit, clean: () => rm(directory, { recursive: true, force: true }) };
}
test("only a mapped customer with their own New, unassigned ticket sees the edit capability", () => {
  const own = { accountId: customer.accountId, customerUserId: customer.id, ownerId: null, status: "new" };
  assert.equal(canCustomerEditTicket(own, customer), true);
  for (const patch of [{ ownerId: admin.id }, { ownerId: undefined }, { status: "working" }, { status: "onsite_request" }, { status: "resolved" }, { customerUserId: "OTHER" }, { accountId: "OTHER" }]) assert.equal(canCustomerEditTicket({ ...own, ...patch }, customer), false);
  assert.equal(canCustomerEditTicket(own, admin), false);
});
test("editing keeps ticket identity and creation metadata, persists unit/title changes, and appends an attributable before/after history", async () => {
  const f = await fixture();
  try {
    const saved = await f.store.editSubmittedCustomerTicket(f.edit({ unitIds: [f.units[1].id] }), customer);
    assert.equal(saved.id, f.ticket.id); assert.equal(saved.createdAt, f.ticket.createdAt); assert.equal(saved.status, "new"); assert.equal(saved.ownerId, null);
    assert.equal(saved.title, "Corrected fault"); assert.equal(saved.description, "Corrected fault"); assert.deepEqual(saved.unitIds, [f.units[1].id]);
    assert.equal(saved.editVersion, 1); assert.equal(saved.editHistory.length, 1);
    assert.deepEqual(saved.editHistory[0].before, { title: "Original fault", unitIds: [f.units[0].id] });
    assert.equal(saved.editHistory[0].editorId, customer.id); assert.match(saved.activity.at(-1).message, /Units added: Edit unit B.*Units removed: Edit unit A/);
    assert.equal(saved.activity.at(-1).notificationEvent, "ticket_status_changed"); assert.equal(saved.activity.at(-1).customerVisible, true);
    const reloaded = await typescriptLoader(f.directory)("src/lib/support-ticket-json-store.ts").listCustomerSupportTickets(customer);
    assert.equal(reloaded[0].editHistory[0].after.title, "Corrected fault");
  } finally { await f.clean(); }
});
test("server rejects other identities and forged fields without modifying the ticket", async () => {
  const f = await fixture();
  try {
    const before = await readFile(f.storePath, "utf8");
    for (const user of [admin, { ...customer, id: "OTHER" }, { ...customer, accountId: "OTHER" }]) await assert.rejects(f.store.editSubmittedCustomerTicket(f.edit(), user), error => error.status === 403);
    for (const patch of [{ status: "resolved" }, { ownerId: admin.id }, { accountId: "OTHER" }, { priority: "critical" }, { expectedEditVersion: -1 }, { title: " " }, { title: "x".repeat(201) }, { unitIds: [] }, { unitIds: [f.units[0].id, f.units[0].id] }, { unitIds: [f.units[3].id] }]) await assert.rejects(f.store.editSubmittedCustomerTicket(f.edit(patch), customer), error => error.status === 400);
    assert.equal(await readFile(f.storePath, "utf8"), before);
  } finally { await f.clean(); }
});
test("new units are checked against fresh eligibility while existing recovered units may remain on the ticket", async () => {
  const f = await fixture();
  try {
    f.units[0].isOffline = false; f.units[1].isOffline = false;
    await writeFile(f.entitiesPath, JSON.stringify({ units: f.units }));
    await assert.rejects(f.store.editSubmittedCustomerTicket(f.edit(), customer), error => error.status === 400);
    const saved = await f.store.editSubmittedCustomerTicket(f.edit({ unitIds: [f.units[0].id] }), customer);
    assert.equal(saved.title, "Corrected fault"); assert.equal(saved.editVersion, 1);
  } finally { await f.clean(); }
});
test("duplicate edits are prevented and an unchanged save does not add a fictitious history entry", async () => {
  const f = await fixture();
  try {
    await f.store.createSubmittedSupportTicket({ title: "Another issue", unitIds: [f.units[1].id] }, customer);
    await assert.rejects(f.store.editSubmittedCustomerTicket(f.edit({ title: "Another issue" }), customer), error => error.status === 409);
    const saved = await f.store.editSubmittedCustomerTicket(f.edit({ title: f.ticket.title, unitIds: [...f.ticket.unitIds] }), customer);
    assert.equal(saved.editVersion, undefined); assert.equal(saved.editHistory, undefined); assert.equal(saved.activity.length, 1);
  } finally { await f.clean(); }
});
test("concurrent edits cannot overwrite each other and ownership is checked in the same server write queue", async () => {
  const f = await fixture();
  try {
    const results = await Promise.allSettled([f.store.editSubmittedCustomerTicket(f.edit(), customer), f.store.editSubmittedCustomerTicket(f.edit({ title: "Stale second editor" }), customer)]);
    assert.equal(results[0].status, "fulfilled"); assert.equal(results[1].reason.status, 409);
    const [owned, edit] = await Promise.allSettled([f.store.takeSubmittedSupportTicketOwnership(f.ticket.id, admin), f.store.editSubmittedCustomerTicket(f.edit({ expectedEditVersion: 1 }), customer)]);
    assert.equal(owned.status, "fulfilled"); assert.equal(edit.reason.status, 409);
    const saved = (await f.store.listCustomerSupportTickets(customer))[0]; assert.equal(saved.status, "working"); assert.equal(saved.title, "Corrected fault"); assert.equal(saved.editHistory.length, 1);
  } finally { await f.clean(); }
});
test("an edit followed by ownership delivers the edited details to support; editing an on-behalf ticket preserves the detailed description", async () => {
  const f = await fixture();
  try {
    const [edited, owned] = await Promise.all([f.store.editSubmittedCustomerTicket(f.edit(), customer), f.store.takeSubmittedSupportTicketOwnership(f.ticket.id, admin)]);
    assert.equal(edited.title, owned.title); assert.deepEqual(edited.unitIds, owned.unitIds);
    const behalf = await f.store.createSubmittedSupportTicket({ action: "create_on_behalf", customerUserId: customer.id, accountId: customer.accountId, unitIds: [f.units[2].id], title: "Support title", description: "Detailed support description", priority: "high" }, admin);
    const saved = await f.store.editSubmittedCustomerTicket(f.edit({ ticketId: behalf.id, title: "Customer corrected title", unitIds: behalf.unitIds }), customer);
    assert.equal(saved.description, "Detailed support description"); assert.equal(saved.createdByAdminId, admin.id); assert.equal(saved.priority, "high");
  } finally { await f.clean(); }
});
test("customer edit route is authenticated, same-origin and Development-only, and rejects changes after acceptance", async () => {
  const f = await fixture(); const tokens = []; let session;
  try {
    session = f.load("src/lib/development-customer-session.ts"); const route = f.load("src/app/api/development/support-tickets/route.ts");
    const token = id => { const value = session.createDevelopmentSession(id).token; tokens.push(value); return value; };
    const customerToken = token(customer.id), adminToken = token(admin.id);
    const request = (body, value, origin = "http://127.0.0.1:3001") => new NextRequest("http://127.0.0.1:3001/api/development/support-tickets", { method: "PATCH", headers: { host: "127.0.0.1:3001", origin, cookie: `${session.developmentSessionCookieName}=${value}`, "content-type": "application/json" }, body: JSON.stringify(body) });
    assert.equal((await route.PATCH(request(f.edit(), "invalid"))).status, 401);
    assert.equal((await route.PATCH(request(f.edit(), adminToken))).status, 403);
    assert.equal((await route.PATCH(request(f.edit(), customerToken, "https://external.example"))).status, 403);
    assert.equal((await route.PATCH(request(f.edit(), customerToken))).status, 200);
    await f.store.takeSubmittedSupportTicketOwnership(f.ticket.id, admin);
    assert.equal((await route.PATCH(request(f.edit({ expectedEditVersion: 1 }), customerToken))).status, 409);
    const production = typescriptLoader(f.directory, { ...process.env, NODE_ENV: "production" })("src/app/api/development/support-tickets/route.ts");
    assert.equal((await production.PATCH(request(f.edit(), customerToken))).status, 404);
  } finally { for (const token of tokens) session?.revokeDevelopmentSession(token); await f.clean(); }
});
