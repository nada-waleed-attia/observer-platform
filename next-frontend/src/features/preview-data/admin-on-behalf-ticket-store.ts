// EDIT BY NADA: Shared browser-local Development simulation for Admin-created on-behalf tickets; it never calls production or Development ticket APIs.
import type { CustomerContactMethod, CustomerTicketPriority, CustomerUnitResponse, PersistedCustomerTicket } from "@/features/operations/support-ticket-contract";
import type { UnitWorkflowRequest } from "@/features/technical-support/technical-support-contract";

export type AdminOnBehalfTicket = PersistedCustomerTicket & { customerUserId: string; createdByAdminId: string; createdByAdminName: string; createdOnBehalfOfName: string; developmentOrigin: "admin_on_behalf_mock"; duplicateKey: string };
type Fixture = { dataClassification: string; tickets: AdminOnBehalfTicket[] };
const key = "observer-development-admin-on-behalf-tickets";
const event = "observer:development-admin-on-behalf-tickets";
type Owner = { id: string; displayName: string };
type Unit = { id: string; name: string; accountId: string; isOffline?: boolean; lastMessageTime?: string };
type Technician = { id: string; displayName: string };
type AdminWorkflowRequest = Exclude<UnitWorkflowRequest, import("@/features/technical-support/ticket-simulation").SimulationRequest | import("@/features/technical-support/ticket-lifecycle").LifecycleRequest | { action: "move_ticket" | "reset_test_workflow" | "skip_workflow_step" | "refresh_recovery_status" | "finish_recovered_ticket" }>;

function read(seed: Fixture): AdminOnBehalfTicket[] {
  if (typeof window === "undefined") return seed.tickets;
  try { const value = window.localStorage.getItem(key); return value ? JSON.parse(value) as AdminOnBehalfTicket[] : seed.tickets; } catch { return seed.tickets; }
}
function write(tickets: AdminOnBehalfTicket[]) { window.localStorage.setItem(key, JSON.stringify(tickets)); window.dispatchEvent(new Event(event)); }
export function readAdminOnBehalfTickets(seed: Fixture) { return read(seed); }
export function createAdminOnBehalfTicket(seed: Fixture, input: { adminId: string; adminName: string; customerUserId: string; customerName: string; accountId: string; accountName: string; unitIds: string[]; title: string; description: string; priority: CustomerTicketPriority }): { ticket: AdminOnBehalfTicket; created: boolean } {
  const tickets = read(seed); const duplicateKey = [input.adminId, input.customerUserId, input.accountId, [...input.unitIds].sort().join(","), input.title.trim(), input.description.trim(), input.priority].join("|");
  const duplicate = tickets.find((ticket) => ticket.duplicateKey === duplicateKey); if (duplicate) return { ticket: duplicate, created: false };
  const createdAt = new Date().toISOString(); const id = `SYN-ADMIN-TICKET-${crypto.randomUUID()}`;
  const ticket: AdminOnBehalfTicket = { id, ticketNumber: id, createdAt, unitIds: input.unitIds, accountId: input.accountId, accountName: input.accountName, status: "new", priority: input.priority, title: input.title.trim(), description: input.description.trim(), createdByUserId: input.adminId, customerUserId: input.customerUserId, createdByAdminId: input.adminId, createdByAdminName: input.adminName, createdOnBehalfOfName: input.customerName, developmentOrigin: "admin_on_behalf_mock", duplicateKey, activity: [{ id: `${id}-ACT-001`, occurredAt: createdAt, status: "new", message: "Development Admin created this simulated ticket on behalf of the customer.", customerVisible: false }], ownerId: null };
  write([...tickets, ticket]); return { ticket, created: true };
}

// EDIT BY NADA: Ownership and workflow for Admin-created tickets remain in the browser-local Development simulation.
export function takeAdminOnBehalfTicketOwnership(seed: Fixture, ticketId: string, owner: Owner): AdminOnBehalfTicket {
  const tickets = read(seed);
  const ticket = tickets.find((item) => item.id === ticketId);
  if (!ticket) throw new Error("The selected simulated ticket was not found.");
  if (ticket.status !== "new") throw new Error("Only New tickets can be accepted.");
  ticket.status = "working";
  ticket.ownerId = owner.id;
  ticket.ownerName = owner.displayName;
  addActivity(ticket, owner, "Ticket accepted and moved to Working.", "ownership_taken");
  write(tickets);
  return ticket;
}

export function updateAdminOnBehalfTicketWorkflow(
  seed: Fixture,
  request: AdminWorkflowRequest,
  owner: Owner,
  units: Unit[],
  technicians: Technician[],
): AdminOnBehalfTicket {
  const tickets = read(seed);
  const ticket = tickets.find((item) => item.id === request.ticketId);
  if (!ticket) throw new Error("The selected simulated ticket was not found.");
  if (ticket.status === "new" || ticket.status === "resolved" || ticket.ownerId !== owner.id) {
    throw new Error("Only the authenticated Development Admin ticket owner can record this workflow.");
  }
  if (!ticket.unitIds.includes(request.unitId)) throw new Error("The selected unit does not belong to this ticket.");
  const unit = units.find((item) => item.id === request.unitId && item.accountId === ticket.accountId);
  if (!unit) throw new Error("The selected unit is not available for this ticket.");
  const workflows = ticket.unitWorkflow ??= [];
  let workflow = workflows.find((item) => item.unitId === request.unitId);
  if (!workflow) {
    workflow = { unitId: request.unitId };
    workflows.push(workflow);
  }
  const occurredAt = new Date().toISOString();
  let message: string;
  let actionKind = "support_note";

  if (request.action === "record_check_pending") {
    if (workflow.checkMessageAttemptedAt) throw new Error("A check-message attempt is already recorded for this unit.");
    workflow.checkMessageAttemptedAt = occurredAt;
    workflow.checkMessageStatus = "pending_integration";
    message = `Unit ${unit.name}: check message remains Pending Integration; no command was sent.`;
    actionKind = "sms_prepared";
  } else if (request.action === "refresh_unit_status") {
    if (!workflow.checkMessageAttemptedAt) throw new Error("Record the check-message attempt before refreshing this unit.");
    workflow.refreshedAt = occurredAt;
    workflow.lastMessageTime = unit.lastMessageTime;
    workflow.refreshResult = unit.isOffline === false ? "online" : unit.isOffline === true ? "offline" : "unavailable";
    message = `Unit ${unit.name}: status refreshed from the Development data source (${workflow.refreshResult}).`;
    actionKind = "remote_troubleshooting";
  } else if (request.action === "record_customer_response") {
    if (workflow.refreshResult !== "offline") throw new Error("Refresh this offline unit before recording a customer response.");
    if (workflow.customerResponse) throw new Error("A customer response is already recorded for this unit.");
    if (workflow.supportEscalationAt) throw new Error("Technical Support has already recorded an onsite assessment for this unit.");
    validateCustomerResponse(request.response, request.contactMethod, request.contactDetail, request.contactNote, request.contactDate);
    workflow.customerResponse = request.response;
    workflow.customerRespondedAt = occurredAt;
    workflow.customerContactedAt = new Date(`${request.contactDate}T12:00:00`).toISOString();
    workflow.customerContactMethod = request.contactMethod;
    workflow.customerContactDetail = request.contactDetail.trim();
    workflow.customerContactNote = request.contactNote.trim();
    workflow.customerResponseRecorderId = owner.id;
    workflow.customerResponseRecorderName = owner.displayName;
    message = `Unit ${unit.name}: customer response recorded by ${owner.displayName} via ${request.contactMethod}; ${request.response === "stopped" ? "customer confirmed it is stopped; no technician required" : "customer reported a problem; technician review required"}.`;
  } else if (request.action === "record_support_escalation") {
    if (workflow.refreshResult !== "offline") throw new Error("Refresh this offline unit before recording a Technical Support assessment.");
    if (workflow.customerResponse) throw new Error("A customer response is already recorded for this unit.");
    if (workflow.supportEscalationAt) throw new Error("A Technical Support onsite assessment is already recorded for this unit.");
    workflow.supportEscalationAt = occurredAt;
    workflow.supportEscalationSource = "technical_support_assessment";
    message = `Unit ${unit.name}: Technical Support determined onsite intervention is required. No customer response was recorded.`;
  } else {
    if (workflow.customerResponse !== "problem" && !workflow.supportEscalationAt) {
      throw new Error("A customer-reported problem or Technical Support onsite assessment is required before requesting a technician.");
    }
    if (workflow.technicianRequest) throw new Error("A technician request is already recorded for this unit.");
    const technician = technicians.find((item) => item.id === request.technicianId);
    if (!technician) throw new Error("The selected technician is unavailable.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(request.visitDate) || !/^\d{2}:\d{2}$/.test(request.visitTime) ||
        !request.problemDescription.trim() || request.problemDescription.trim().length > 2000) {
      throw new Error("Select a technician, visit date and time, and enter a problem description.");
    }
    const visitAt = new Date(`${request.visitDate}T${request.visitTime}:00`);
    if (Number.isNaN(visitAt.getTime())) throw new Error("The visit date or time is invalid.");
    workflow.technicianRequest = {
      technicianId: technician.id,
      technicianName: technician.displayName,
      visitAt: visitAt.toISOString(),
      problemDescription: request.problemDescription.trim(),
      status: "development_saved",
      recordedAt: occurredAt,
    };
    ticket.status = "onsite_request";
    message = `Unit ${unit.name}: technician request saved in Development for ${technician.displayName}. Technician delivery remains Pending Integration.`;
    actionKind = "onsite_requested";
  }

  addActivity(ticket, owner, message, actionKind, occurredAt);
  write(tickets);
  return ticket;
}

function validateCustomerResponse(
  response: CustomerUnitResponse,
  contactMethod: CustomerContactMethod,
  contactDetail: string,
  contactNote: string,
  contactDate: string,
): void {
  if (response !== "stopped" && response !== "problem") throw new Error("Choose the recorded customer response.");
  if (contactMethod !== "phone" && contactMethod !== "whatsapp" && contactMethod !== "email") {
    throw new Error("Choose how the customer response was received.");
  }
  if (!contactDetail.trim()) throw new Error("Enter the selected customer contact detail.");
  if (contactNote.trim().length < 3 || contactNote.trim().length > 1000) throw new Error("Enter a meaningful customer contact/source note.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(contactDate) || Number.isNaN(new Date(`${contactDate}T12:00:00`).getTime())) {
    throw new Error("Enter a valid customer contact date.");
  }
}

function addActivity(ticket: AdminOnBehalfTicket, owner: Owner, message: string, actionKind: string, occurredAt = new Date().toISOString()): void {
  ticket.activity.push({
    id: `${ticket.id}-ACT-${String(ticket.activity.length + 1).padStart(3, "0")}`,
    occurredAt,
    status: ticket.status,
    message,
    customerVisible: false,
    actionKind,
    actorId: owner.id,
    actorName: owner.displayName,
  });
}
export const adminOnBehalfTicketEvent = event;

export function updateAdminOnBehalfTicketRecovery(seed: Fixture, ticketId: string, owner: Owner, mutate: (ticket: AdminOnBehalfTicket) => void) {
  const tickets = read(seed);
  const ticket = tickets.find(item => item.id === ticketId);
  if (!ticket || ticket.ownerId !== owner.id) throw new Error("Only the authenticated ticket owner can update recovery status.");
  mutate(ticket);
  write(tickets);
  return ticket;
}
