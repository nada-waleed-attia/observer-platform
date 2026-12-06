// EDIT BY NADA: Focused behavior and boundary safeguards for the frontend-only Admin ticket preparation wizard.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";

const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");
const modelSource = read("../src/features/technical-support/admin-ticket-creation-model.ts");
const wizard = read("../src/features/technical-support/AdminCreateTicketWizard.tsx");
const workspace = read("../src/features/technical-support/TechnicalSupportWorkspace.tsx");
const customerSupport = read("../src/features/operations/CustomerSupportTickets.tsx");
const provider = read("../src/features/preview-data/developmentJsonProvider.ts");
const notificationProvider = read("../src/features/notifications/TicketNotificationProvider.tsx");
const notificationStore = read("../src/features/notifications/admin-ticket-notification-store.ts");
const globalHeader = read("../src/components/ObserverGlobalHeader.tsx");
const supportWorkspace = read("../src/features/technical-support/TechnicalSupportWorkspace.tsx");
const backendHandoff = read("../docs/admin-ticket-create-on-behalf-backend.md");
const authFixture = JSON.parse(read("../integration/json/fixture-auth-users.json"));

function model() {
  const output = ts.transpileModule(modelSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const commonJsModule = { exports: {} };
  vm.runInNewContext(output, { module: commonJsModule, exports: commonJsModule.exports });
  return commonJsModule.exports;
}

const base = { id: "unit", accountId: "customer-a", name: "Unit", offlineSince: "2026-11-20T00:00:00.000Z", lastMessageTime: "2026-11-20T00:00:00.000Z", offlineDurationHours: 25, eligible: true, isOffline: true };

test("Admin entry is present only in the existing Technical Support admin workspace", () => {
  assert.match(workspace, /const user = useDevelopmentSessionUser\(\);/);
  assert.match(workspace, /<TechnicalSupportContent user=\{user\}/);
  assert.match(workspace, /adminAccess && data\?\.adminTicketCreation/);
  assert.match(workspace, /<AdminCreateTicketWizard customers=\{data\.adminTicketCreation\.customers\}/);
  assert.doesNotMatch(wizard, /fetch\(/);
  assert.doesNotMatch(wizard, /notifyTicketCreated/);
});

test("integration gate admits only the authenticated Admin fixture role and leaves customer or missing roles out", () => {
  const admin = authFixture.users.find((user) => user.email === "admin@gmail.com");
  const customer = authFixture.users.find((user) => user.email === "nada@gmail.com");
  assert.equal(admin?.role, "admin");
  assert.notEqual(customer?.role, "admin");
  assert.match(workspace, /const adminAccess = user\?\.role === "admin";/);
  assert.doesNotMatch(workspace, /user\?\.role !== "customer"/);
});

test("the mounted Admin entry opens the actual wizard while ticket workspace and Engineer Review remain present", () => {
  assert.match(workspace, /<AdminCreateTicketWizard customers=\{data\.adminTicketCreation\.customers\} units=\{data\.adminTicketCreation\.units\}/);
  assert.match(wizard, /setOpen\(true\)/);
  assert.match(wizard, /initiallyOpen\?: boolean/);
  assert.match(wizard, /hideTrigger\?: boolean/);
  assert.match(workspace, /aria-label="Ticket details workspace"/);
  assert.match(workspace, /id="engineer-review-slot"/);
});

test("customer options display the provider-supplied customer name and email without changing account selection values", () => {
  assert.match(wizard, /value=\{item\.id\}/);
  assert.match(wizard, /item\.customerName \?\? item\.name/);
  assert.match(wizard, /item\.email \? ` — \$\{item\.email\}` : ""/);
  assert.doesNotMatch(wizard, /nada@gmail\.com/);
});

test("eligible unit filter requires known offline status strictly over 24 hours and the selected customer", () => {
  const { isEligibleAdminTicketUnit, eligibleUnitsForCustomer } = model();
  assert.equal(isEligibleAdminTicketUnit(base), true);
  assert.equal(isEligibleAdminTicketUnit({ ...base, offlineDurationHours: 24 }), false);
  assert.equal(isEligibleAdminTicketUnit({ ...base, isOffline: false }), false);
  assert.equal(isEligibleAdminTicketUnit({ ...base, noData: true }), false);
  assert.equal(isEligibleAdminTicketUnit({ ...base, lastMessageTime: undefined }), false);
  assert.equal(isEligibleAdminTicketUnit({ ...base, lastMessageTime: "" }), false);
  assert.equal(isEligibleAdminTicketUnit({ ...base, lastMessageTime: "not-a-date" }), false);
  assert.deepEqual(eligibleUnitsForCustomer([{ ...base }, { ...base, id: "other-customer", accountId: "customer-b" }], "customer-a").map((unit) => unit.id), ["unit"]);
});

test("wizard validates customer, units, title, and description before final review", () => {
  const { validateAdminPreparedTicket } = model();
  assert.equal(validateAdminPreparedTicket({ units: [], title: "", description: "", priority: "medium" }), "Select a customer account.");
  assert.equal(validateAdminPreparedTicket({ customer: { id: "customer-a", name: "Customer" }, units: [], title: "", description: "", priority: "medium" }), "Select at least one eligible offline unit.");
  assert.equal(validateAdminPreparedTicket({ customer: { id: "customer-a", name: "Customer" }, units: [base], title: "Title", description: "Description", priority: "medium" }), null);
});

test("final action explicitly creates only a Development-local simulation and never claims delivery", () => {
  assert.match(wizard, /Create a ticket for the selected customer/);
  assert.match(wizard, /External message delivery remains pending integration/);
  assert.match(wizard, /The ticket will appear in the customer workspace and the support queue\. External message delivery remains pending integration\./);
  assert.match(wizard, /Create ticket/);
  assert.doesNotMatch(wizard, /createCustomerTicket/);
});

test("success closes the wizard and shows a timed page toast only after a new stored ticket is confirmed", () => {
  assert.match(provider, /created: true/);
  assert.match(wizard, /result\.state === "ready" && result\.created === true && result\.ticketReference\?\.trim\(\) && result\.ticket\?\.id\.trim\(\) && result\.ticket\.createdAt/);
  assert.match(wizard, /onCreated\(createdTicket\);\s*close\(\)/);
  assert.match(wizard, /customerName: customer\.customerName \?\? customer\.name/);
  assert.match(wizard, /ticketReference: result\.ticketReference/);
  assert.match(wizard, /creationInProgress\.current/);
  assert.match(workspace, /<strong>Ticket created successfully!<\/strong>/);
  assert.match(workspace, /Ticket \{creationToast\.ticketReference\} was created successfully for \{creationToast\.customerName\}\./);
  assert.match(workspace, /setTimeout\(\(\) => setCreationToast\(null\), 6000\)/);
  assert.match(workspace, /onClick=\{\(\) => setCreationToast\(null\)\}/);
  assert.match(customerSupport, /onCreated=\{handleAdminTicketCreated\}/);
  assert.match(customerSupport, /notifyAdminTicketCreated\(\{ \.\.\.ticket \}\)/);
  assert.match(customerSupport, /<strong>Ticket created successfully!<\/strong>/);
  assert.match(customerSupport, /Ticket \{adminCreationToast\.ticketReference\} was created successfully for \{adminCreationToast\.customerName\}\./);
  assert.match(customerSupport, /setTimeout\(\(\) => setAdminCreationToast\(null\), 6000\)/);
  assert.match(customerSupport, /ticketReference: result\.data\?\.ticketNumber/);
});

test("duplicate and error outcomes keep wizard open and show feedback without firing success callback", () => {
  const successfulBranchEnd = wizard.indexOf("} else {", wizard.indexOf("if (result.state === \"ready\""));
  const feedbackBranchStart = wizard.indexOf("setNotice(result.message", successfulBranchEnd);
  const catchStart = wizard.indexOf("} catch (error)", feedbackBranchStart);
  assert.ok(successfulBranchEnd >= 0 && feedbackBranchStart > successfulBranchEnd && catchStart > feedbackBranchStart);
  assert.match(wizard.slice(successfulBranchEnd, catchStart), /setNotice\(result\.message/);
  assert.doesNotMatch(wizard.slice(successfulBranchEnd, catchStart), /close\(\)|onCreated/);
  assert.match(wizard, /setNotice\(error instanceof Error \? error\.message/);
});

test("only confirmed new tickets create recipient-scoped Development notifications with ticket identity", () => {
  assert.match(wizard, /result\.state === "ready" && result\.created === true && result\.ticketReference\?\.trim\(\) && result\.ticket\?\.id\.trim\(\) && result\.ticket\.createdAt/);
  assert.match(wizard, /onCreated\(createdTicket\)/);
  assert.match(wizard, /customerUserId: customer\.customerUserId/);
  assert.match(notificationProvider, /developmentAdmin \|\| !developmentUserId/);
  assert.match(notificationProvider, /saveAdminTicketNotificationPair\(\{ \.\.\.notification, adminUserId: developmentUserId \}\)/);
  assert.match(notificationStore, /observer-development-admin-ticket-notifications/);
  assert.match(notificationStore, /addAdminTicketNotificationPair/);
  assert.match(notificationProvider, /notification\.recipientUserId === developmentUserId/);
  assert.match(globalHeader, /user\?\.role === "admin" \? "\/technical-support\.html" : "\/maintenance\.html"/);
  assert.match(globalHeader, /markAdminNotificationRead\(notification\.id\)/);
  assert.match(customerSupport, /markAdminTicketRead\(requestedTicketId\)/);
  assert.match(supportWorkspace, /markAdminTicketRead\(requestedTicketId\)/);
});

test("Development provider supplies existing customer/unit references and saves shared tickets through the authenticated API", () => {
  assert.match(provider, /adminTicketCreation = user\.role === "admin"/);
  assert.match(provider, /customers: adminCustomers\.filter/);
  assert.match(provider, /isOffline: unit\.isOffline === true/);
  assert.match(provider, /lastMessageTime: unit\.lastMessageTime/);
  assert.match(provider, /action: "create_on_behalf"/);
  assert.match(backendHandoff, /backend—not the browser—must create the ticket/i);
});

test("simulated tickets are exposed to the selected customer's My Tickets and the Admin Technical Support workspace", () => {
  assert.match(provider, /const visibleSimulatedTickets = simulatedTickets\.filter\(\(ticket\) => !savedIds\.has\(ticket\.id\) && canDevelopmentIdentityReadTicket\(user, ticket, entities\.units\)\)/);
  assert.match(provider, /\.\.\.visibleSimulatedTickets\.map\(\(ticket\) => customerTicketFromFixture\(ticket, entities\)\)/);
  assert.match(provider, /\.\.\.simulatedTickets\.filter\(ticket => !savedIds\.has\(ticket\.id\)\)\.map\(\(ticket\) =>/);
  assert.match(provider, /createdByAdminName: ticket\.createdByAdminName/);
  assert.match(provider, /createdOnBehalfOfName: ticket\.createdOnBehalfOfName/);
  assert.match(provider, /createdByAdminId: ticket\.createdByAdminId/);
});
