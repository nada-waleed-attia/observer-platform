// EDIT BY NADA: Development Admin-only synthetic workflow persistence stays in dedicated JSON files.
import { randomUUID } from "node:crypto";
import { readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import testWorkflowFixture from "../../integration/json/technical-support-test-workflow.json";
import baselineFixture from "../../integration/json/technical-support-test-workflow.baseline.json";
import testUnits from "../../integration/json/technical-support-test-units.json";
import testTechnicians from "../../integration/json/technical-support-test-technicians.json";
import type { PersistedCustomerTicket } from "@/features/operations/support-ticket-contract";
import type { DevelopmentAuthenticatedUser } from "./development-customer-session";
import { DevelopmentTicketRequestError, requireDevelopmentTicketOwner, validateDevelopmentTechnicianRequest } from "./development-ticket-request";
import type { RecoveryUnitStatus } from "@/features/technical-support/ticket-recovery";

const workflowPath = path.join(process.cwd(), "integration", "json", "technical-support-test-workflow.json");
const assignmentsPath = path.join(process.cwd(), "integration", "json", "technical-support-test-assignments.json");
const scopeEmail = "admin@gmail.com";
type TestStore = { dataClassification: "synthetic-development-test-only"; scopeEmail: string; ticket: PersistedCustomerTicket };
type Assignment = { id: string; ticketId: string; unitId: string; technicianId: string; technicianName: string; visitAt: string; problemDescription: string; recordedAt: string; recordedById: string; recordedByName: string; status: "development_saved" };

function allowed(user: DevelopmentAuthenticatedUser) { return user.role === "admin" && user.email === scopeEmail; }
function asStore(value: unknown): TestStore {
  if (!value || typeof value !== "object" || !("ticket" in value)) throw new Error("The isolated Development workflow JSON is invalid.");
  return value as TestStore;
}
async function readStore(): Promise<TestStore> { return asStore(JSON.parse(await readFile(workflowPath, "utf8"))); }
async function writeJson(file: string, value: unknown) {
  const temporary = `${file}.${randomUUID()}.tmp`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, { encoding: "utf8", flag: "wx" });
  try { await rename(temporary, file); } catch (error) { await unlink(temporary).catch(() => undefined); throw error; }
}
// EDIT BY NADA: Reset writes both isolated files with rollback, leaving unrelated JSON untouched if either replacement fails.
export async function replaceResetFiles(workflowStore: TestStore, assignments: unknown, paths = { workflowPath, assignmentsPath }, write: (file: string, value: unknown) => Promise<void> = writeJson) {
  const previousWorkflow = await readFile(paths.workflowPath, "utf8"); const previousAssignments = await readFile(paths.assignmentsPath, "utf8");
  try { await write(paths.assignmentsPath, assignments); await write(paths.workflowPath, workflowStore); }
  catch (error) { await writeFile(paths.assignmentsPath, previousAssignments, "utf8").catch(() => undefined); await writeFile(paths.workflowPath, previousWorkflow, "utf8").catch(() => undefined); throw error; }
}
function requireScope(user: DevelopmentAuthenticatedUser) { if (!allowed(user)) throw new DevelopmentTicketRequestError(403, "This isolated Development test workflow is available only to the Development Admin."); }
function unit(unitId: string) { const value = testUnits.units.find((item) => item.id === unitId); if (!value) throw new DevelopmentTicketRequestError(404, "The synthetic test unit is unavailable."); return value; }
function workflow(ticket: PersistedCustomerTicket, unitId: string) { const all = ticket.unitWorkflow ??= []; let item = all.find((value) => value.unitId === unitId); if (!item) { item = { unitId }; all.push(item); } return item; }
function activity(ticket: PersistedCustomerTicket, occurredAt: string, message: string) { ticket.activity.push({ id: `${ticket.id}-ACT-${String(ticket.activity.length + 1).padStart(3, "0")}`, occurredAt, status: ticket.status, message, customerVisible: false }); }

export async function readDevelopmentTestTicket(user: DevelopmentAuthenticatedUser): Promise<PersistedCustomerTicket | null> { if (!allowed(user) && !(user.role === "admin" && user.id === "SYN-USER-WORKFLOW-REVIEW")) return null; return (await readStore()).ticket; }
export async function resetDevelopmentTestWorkflow(ticketId: unknown, user: DevelopmentAuthenticatedUser): Promise<PersistedCustomerTicket> {
  return resetDevelopmentTestWorkflowAtPaths(ticketId, user, { workflowPath, assignmentsPath });
}
// EDIT BY NADA: Tests inject temporary fixture paths and failure points; production always calls the wrapper above.
export async function resetDevelopmentTestWorkflowAtPaths(ticketId: unknown, user: DevelopmentAuthenticatedUser, paths: { workflowPath: string; assignmentsPath: string }, baseline = baselineFixture, replace = replaceResetFiles): Promise<PersistedCustomerTicket> {
  requireScope(user); if (ticketId !== baselineFixture.ticket.id) throw new DevelopmentTicketRequestError(404, "Only SYN-TICKET-900 can be reset in the Development test workflow.");
  const assignmentStore = JSON.parse(await readFile(paths.assignmentsPath, "utf8")) as { assignments: Assignment[] };
  const replacement: TestStore = { dataClassification: "synthetic-development-test-only", scopeEmail, ticket: structuredClone(baseline.ticket) as PersistedCustomerTicket };
  const retainedAssignments = { ...assignmentStore, assignments: assignmentStore.assignments.filter((assignment) => assignment.ticketId !== ticketId) };
  await replace(replacement, retainedAssignments, paths); return replacement.ticket;
}
export async function takeDevelopmentTestTicketOwnership(ticketId: unknown, user: DevelopmentAuthenticatedUser): Promise<PersistedCustomerTicket> {
  requireScope(user); if (ticketId !== testWorkflowFixture.ticket.id) throw new DevelopmentTicketRequestError(404, "The synthetic test ticket is unavailable.");
  const store = await readStore(); const ticket = store.ticket; if (ticket.status !== "new") throw new DevelopmentTicketRequestError(400, "Only New tickets can be accepted.");
  const owner = requireDevelopmentTicketOwner(user); const now = new Date().toISOString(); ticket.status = "working"; ticket.ownerId = owner.id; ticket.ownerName = owner.displayName; activity(ticket, now, "Development Admin took ownership of the isolated test ticket."); await writeJson(workflowPath, store); return ticket;
}
export async function updateDevelopmentTestRecovery(ticketId: unknown, user: DevelopmentAuthenticatedUser, mutate: (ticket: PersistedCustomerTicket, units: RecoveryUnitStatus[]) => void, independentReview?: boolean) {
  const reviewer = independentReview === true && user.role === "admin" && user.id === "SYN-USER-WORKFLOW-REVIEW";
  if (!reviewer) requireScope(user);
  const owner = requireDevelopmentTicketOwner(user);
  if (ticketId !== testWorkflowFixture.ticket.id) throw new DevelopmentTicketRequestError(404, "The isolated test ticket is unavailable.");
  const store = await readStore();
  if (!reviewer && store.ticket.ownerId !== owner.id) throw new DevelopmentTicketRequestError(403, "Only the ticket owner can update recovery status.");
  const source = JSON.parse(await readFile(path.join(process.cwd(), "integration", "json", "technical-support-test-units.json"), "utf8")) as { units: { id: string; accountId: string; connectionStatus: string; lastCommunicationAt?: string }[] };
  const units = source.units.map(unit => ({ id: unit.id, accountId: unit.accountId, ...(unit.connectionStatus === "online" ? { isOffline: false } : unit.connectionStatus === "offline" ? { isOffline: true } : {}), lastMessageTime: unit.lastCommunicationAt }));
  try { mutate(store.ticket, units); } catch (error) { throw new DevelopmentTicketRequestError(400, error instanceof Error ? error.message : "Recovery could not be confirmed."); }
  await writeJson(workflowPath, store);
  return store.ticket;
}
export async function updateDevelopmentTestWorkflow(value: Record<string, unknown>, user: DevelopmentAuthenticatedUser): Promise<PersistedCustomerTicket> {
  requireScope(user); const owner = requireDevelopmentTicketOwner(user); const ticketId = value.ticketId; const unitId = value.unitId;
  if (ticketId !== testWorkflowFixture.ticket.id || typeof unitId !== "string" || !testWorkflowFixture.ticket.unitIds.includes(unitId)) throw new DevelopmentTicketRequestError(400, "The isolated test workflow request is invalid.");
  const store = await readStore(); const ticket = store.ticket; if (ticket.ownerId !== owner.id || ticket.status === "new" || ticket.status === "resolved") throw new DevelopmentTicketRequestError(403, "Only the authenticated Development Admin owner of an open ticket can record this workflow.");
  const item = workflow(ticket, unitId); const target = unit(unitId); const now = new Date().toISOString();
  if (value.action === "record_check_pending") { if (item.checkMessageAttemptedAt) throw new DevelopmentTicketRequestError(400, "A check attempt is already recorded."); item.checkMessageAttemptedAt = now; item.checkMessageStatus = "pending_integration"; activity(ticket, now, `Demo/Test check attempt recorded for ${target.name}; no command was sent.`); }
  else if (value.action === "refresh_unit_status") { if (!item.checkMessageAttemptedAt) throw new DevelopmentTicketRequestError(400, "Record the check attempt before refreshing."); item.refreshedAt = now; item.refreshResult = "offline"; activity(ticket, now, `Demo/Test refresh kept ${target.name} offline.`); }
  else if (value.action === "record_customer_response") {
    if (item.refreshResult !== "offline" || item.customerResponse) throw new DevelopmentTicketRequestError(400, "The customer response cannot be recorded for this unit.");
    if (!["phone", "whatsapp", "email"].includes(String(value.contactMethod)) || typeof value.contactDetail !== "string" || !value.contactDetail.trim() || typeof value.contactNote !== "string" || value.contactNote.trim().length < 3 || typeof value.contactDate !== "string") throw new DevelopmentTicketRequestError(400, "Enter complete actual customer contact evidence.");
    const contactAt = new Date(`${value.contactDate}T12:00:00`); if (Number.isNaN(contactAt.getTime()) || (value.response !== "stopped" && value.response !== "problem")) throw new DevelopmentTicketRequestError(400, "Enter a valid customer response date.");
    item.customerResponse = value.response; item.customerRespondedAt = now; item.customerContactedAt = contactAt.toISOString(); item.customerContactMethod = value.contactMethod as "phone" | "whatsapp" | "email"; item.customerContactDetail = value.contactDetail.trim(); item.customerContactNote = value.contactNote.trim(); item.customerResponseRecorderId = owner.id; item.customerResponseRecorderName = owner.displayName; activity(ticket, now, `Actual customer response recorded by ${owner.displayName}.`);
  } else if (value.action === "create_technician_request") {
    if (item.customerResponse !== "problem" || item.technicianRequest) throw new DevelopmentTicketRequestError(400, "A confirmed customer problem is required before assigning a technician.");
    const request = validateDevelopmentTechnicianRequest({ technicianId: value.technicianId, visitDate: value.visitDate, visitTime: value.visitTime, problemDescription: value.problemDescription }); const tech = testTechnicians.technicians.find((value) => value.id === request.technicianId); if (!tech) throw new DevelopmentTicketRequestError(404, "The selected synthetic test technician is unavailable.");
    const visitAt = new Date(`${request.visitDate}T${request.visitTime}:00`); if (Number.isNaN(visitAt.getTime())) throw new DevelopmentTicketRequestError(400, "The visit date or time is invalid."); const assignment: Assignment = { id: `SYN-TS-ASSIGN-${randomUUID()}`, ticketId: ticket.id, unitId, technicianId: tech.id, technicianName: tech.displayName, visitAt: visitAt.toISOString(), problemDescription: request.problemDescription, recordedAt: now, recordedById: owner.id, recordedByName: owner.displayName, status: "development_saved" };
    const assignments = JSON.parse(await readFile(assignmentsPath, "utf8")) as { assignments: Assignment[] }; if (assignments.assignments.some((value) => value.ticketId === ticket.id && value.unitId === unitId)) throw new DevelopmentTicketRequestError(400, "A technician request is already recorded for this unit."); assignments.assignments.push(assignment); item.technicianRequest = { technicianId: tech.id, technicianName: tech.displayName, visitAt: assignment.visitAt, problemDescription: request.problemDescription, status: "development_saved", recordedAt: now }; ticket.status = "onsite_request"; activity(ticket, now, `Demo/Test technician request saved for ${tech.displayName}; no notification was sent.`); await writeJson(assignmentsPath, assignments);
  } else throw new DevelopmentTicketRequestError(400, "The isolated test workflow action is not supported.");
  await writeJson(workflowPath, store); return ticket;
}
