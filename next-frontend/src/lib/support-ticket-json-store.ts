// EDIT BY NADA: Persist only Development tickets after validating server-resolved customer ownership and unit eligibility.
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import entities from "../../integration/json/fixture-entities.json";
import support from "../../integration/json/fixture-support-tickets.json";
import authUsers from "../../integration/json/fixture-auth-users.json";
import type { CustomerTicketCreateRequest, CustomerTicketUnitWorkflow, PersistedCustomerTicket } from "@/features/operations/support-ticket-contract";
import type { DevelopmentAuthenticatedUser } from "./development-customer-session";
import { DevelopmentTicketRequestError, requireDevelopmentTicketOwner, type DevelopmentTicketOwner, validateDevelopmentTechnicianRequest } from "./development-ticket-request";
import { findDuplicateOpenCustomerTicket, resolveCustomerTicketSubmission } from "@/features/operations/customer-ticket-submission";
import type { RecoveryUnitStatus } from "@/features/technical-support/ticket-recovery";
import { applyTicketLifecycle, finishApprovedRepairs } from "@/features/technical-support/ticket-lifecycle";
import { isCurrentOnline, finishRecoveredTicket } from "@/features/technical-support/ticket-recovery";
import { ticketProgress } from "@/features/technical-support/ticket-lifecycle";
import { canHandleSupport, canReadWorkflowTicket, canRecordRepair, canReviewRepair, canManageWorkforce } from "@/features/technical-support/workforce";
import { applyTicketSimulation, ticketUnitStatuses } from "@/features/technical-support/ticket-simulation";
import { canCustomerEditTicket } from "@/features/operations/customer-ticket-edit";
import { isEligibleTicketUnit } from "@/features/operations/ticket-unit-eligibility";

type StoreData = { dataClassification: "synthetic"; tickets: PersistedCustomerTicket[] };
type WorkflowMutation =
  | { action: "record_check_pending"; ticketId: string; unitId: string }
  | { action: "refresh_unit_status"; ticketId: string; unitId: string }
  | { action: "record_customer_response"; ticketId: string; unitId: string; response: "stopped" | "problem"; contactMethod: "phone" | "whatsapp" | "email"; contactDetail: string; contactNote: string; contactDate: string }
  // EDIT BY NADA: Preserve the internal escalation source separately from customer confirmation.
  | { action: "record_support_escalation"; ticketId: string; unitId: string }
  | { action: "create_technician_request"; ticketId: string; unitId: string; technicianId: string; visitDate: string; visitTime: string; problemDescription: string };
const storePath = path.join(process.cwd(), "integration", "json", "fixture-support-ticket-submissions.json");
const emptyStore = (): StoreData => ({ dataClassification: "synthetic", tickets: [] });
let writeQueue: Promise<void> = Promise.resolve();
const ticketIdPattern = /^(?:SYN-TICKET-\d{3,}|SYN-ADMIN-TICKET-[a-f0-9-]{36})$/i;

async function currentUnits(): Promise<typeof entities.units> {
  const data: unknown = JSON.parse(await readFile(path.join(process.cwd(), "integration", "json", "fixture-entities.json"), "utf8"));
  if (!isRecord(data) || !Array.isArray(data.units)) throw new Error("Current unit status is unavailable.");
  return data.units as typeof entities.units;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validUnitWorkflow(value: unknown): value is CustomerTicketUnitWorkflow {
  if (!isRecord(value) || typeof value.unitId !== "string" ||
      (value.checkMessageAttemptedAt !== undefined && typeof value.checkMessageAttemptedAt !== "string") ||
      (value.checkMessageStatus !== undefined && value.checkMessageStatus !== "pending_integration") ||
      (value.refreshResult !== undefined && !["online", "offline", "unavailable"].includes(String(value.refreshResult))) ||
      (value.refreshedAt !== undefined && typeof value.refreshedAt !== "string") ||
      (value.lastMessageTime !== undefined && typeof value.lastMessageTime !== "string") ||
      (value.customerResponse !== undefined && !["stopped", "problem"].includes(String(value.customerResponse))) ||
       (value.customerRespondedAt !== undefined && typeof value.customerRespondedAt !== "string") ||
       (value.customerContactedAt !== undefined && typeof value.customerContactedAt !== "string") ||
       (value.customerContactMethod !== undefined && !["phone", "whatsapp", "email"].includes(String(value.customerContactMethod))) ||
       (value.customerContactNote !== undefined && typeof value.customerContactNote !== "string") ||
       (value.customerResponseRecorderId !== undefined && typeof value.customerResponseRecorderId !== "string") ||
       (value.customerResponseRecorderName !== undefined && typeof value.customerResponseRecorderName !== "string") ||
       (value.supportEscalationAt !== undefined && typeof value.supportEscalationAt !== "string") ||
       (value.supportEscalationSource !== undefined && value.supportEscalationSource !== "technical_support_assessment")) return false;
  for (const key of ["waitingForCustomerAt", "followUpAt", "waitingNote"]) if (value[key] !== undefined && typeof value[key] !== "string") return false;
  if (value.repair !== undefined) {
    const repair = value.repair;
    if (!isRecord(repair) || !["Waiting for Technician", "Pending Review", "Approved", "Needs Rework", "Resubmission Requested"].includes(String(repair.status)) || !Array.isArray(repair.reviewHistory)) return false;
    for (const key of ["technicianCompletedAt", "photoUrl", "repairNotes", "recordedById", "recordedByName"]) if (repair[key] !== undefined && typeof repair[key] !== "string") return false;
    if (!repair.reviewHistory.every(entry => isRecord(entry) && ["Approved", "Needs Rework"].includes(String(entry.decision)) && typeof entry.reviewerId === "string" && typeof entry.reviewerName === "string" && typeof entry.decidedAt === "string" && (entry.reason === undefined || typeof entry.reason === "string"))) return false;
  }
  if (value.technicianRequest === undefined) return value.repair === undefined;
  return isRecord(value.technicianRequest) && typeof value.technicianRequest.technicianId === "string" &&
    typeof value.technicianRequest.technicianName === "string" && typeof value.technicianRequest.visitAt === "string" &&
    typeof value.technicianRequest.problemDescription === "string" && typeof value.technicianRequest.recordedAt === "string" &&
    value.technicianRequest.status === "development_saved";
}

function validateTicket(value: unknown): value is PersistedCustomerTicket {
  if (!isRecord(value) || typeof value.id !== "string" || typeof value.ticketNumber !== "string" ||
      typeof value.createdAt !== "string" || !Array.isArray(value.unitIds) ||
      !value.unitIds.every((id) => typeof id === "string") || typeof value.accountId !== "string" ||
      !["new", "working", "onsite_request", "resolved"].includes(String(value.status)) ||
      !["low", "medium", "high", "critical"].includes(String(value.priority)) ||
      typeof value.title !== "string" || typeof value.description !== "string" ||
      (value.accountName !== undefined && typeof value.accountName !== "string") ||
      (value.createdByUserId !== undefined && typeof value.createdByUserId !== "string") ||
      (value.ownerName !== undefined && typeof value.ownerName !== "string") ||
      !(value.ownerId === null || typeof value.ownerId === "string") || !Array.isArray(value.activity) ||
      (value.unitWorkflow !== undefined && (!Array.isArray(value.unitWorkflow) || !value.unitWorkflow.every(validUnitWorkflow)))) return false;
  const ticketUnitIds = value.unitIds;
  if (value.editVersion !== undefined && (!Number.isInteger(value.editVersion) || Number(value.editVersion) < 0)) return false;
  if (value.editHistory !== undefined && (!Array.isArray(value.editHistory) || !value.editHistory.every(edit => isRecord(edit) && Number.isInteger(edit.version) && Number(edit.version) > 0 && typeof edit.editedAt === "string" && typeof edit.editorId === "string" && typeof edit.editorName === "string" && [edit.before, edit.after].every(snapshot => isRecord(snapshot) && typeof snapshot.title === "string" && Array.isArray(snapshot.unitIds) && snapshot.unitIds.every(id => typeof id === "string"))))) return false;
  if (value.visits !== undefined) {
    if (!Array.isArray(value.visits) || !value.visits.every(visit => {
      if (!isRecord(visit) || typeof visit.id !== "string" || typeof visit.createdAt !== "string" || !Number.isInteger(visit.revision) || Number(visit.revision) < 1 || !Array.isArray(visit.unitIds) || !visit.unitIds.length) return false;
      return visit.unitIds.every(id => ticketUnitIds.includes(id)) && isRecord(visit.technician) && typeof visit.technician.id === "string" && typeof visit.technician.displayName === "string" && typeof visit.visitAt === "string";
    })) return false;
  }
  if (value.simulation !== undefined) {
    const simulation = value.simulation;
    if (!isRecord(simulation) || simulation.enabled !== true || !Array.isArray(simulation.units) || simulation.units.length !== value.unitIds.length || !simulation.units.every(unit => isRecord(unit) && typeof unit.id === "string" && ticketUnitIds.includes(unit.id) && typeof unit.isOffline === "boolean" && typeof unit.lastMessageTime === "string") || !Array.isArray(simulation.deliveries) || !simulation.deliveries.every(delivery => isRecord(delivery) && typeof delivery.id === "string" && ["device", "technician"].includes(String(delivery.channel)) && typeof delivery.targetId === "string" && ["pending", "delayed", "failed", "delivered", "acknowledged"].includes(String(delivery.status)) && typeof delivery.attempt === "number" && typeof delivery.updatedAt === "string")) return false;
  }
  return value.activity.every((activity) => isRecord(activity) &&
    typeof activity.id === "string" && typeof activity.occurredAt === "string" &&
    ["new", "working", "onsite_request", "resolved"].includes(String(activity.status)) &&
    typeof activity.message === "string" && typeof activity.customerVisible === "boolean");
}

// EDIT BY NADA: Development workflow mutations are verified against the stored ticket, account and unit before atomically updating the central JSON queue.
function parseWorkflowMutation(value: unknown): WorkflowMutation {
  if (!isRecord(value) || typeof value.action !== "string" || typeof value.ticketId !== "string" || typeof value.unitId !== "string" ||
      !ticketIdPattern.test(value.ticketId) || !/^SYN-UNIT-[A-Z0-9-]+$/.test(value.unitId)) {
    throw new DevelopmentTicketRequestError(400, "The ticket workflow request is invalid.");
  }
  if (value.action === "record_check_pending" || value.action === "refresh_unit_status" || value.action === "record_support_escalation") return { action: value.action, ticketId: value.ticketId, unitId: value.unitId };
  if (value.action === "record_customer_response") {
    if (value.response !== "stopped" && value.response !== "problem") throw new DevelopmentTicketRequestError(400, "Choose the recorded customer response.");
    if (value.contactMethod !== "phone" && value.contactMethod !== "whatsapp" && value.contactMethod !== "email") {
      throw new DevelopmentTicketRequestError(400, "Choose how the customer response was received.");
    }
    if (typeof value.contactDetail !== "string" || !value.contactDetail.trim()) {
      throw new DevelopmentTicketRequestError(400, "Enter the selected customer contact detail.");
    }
    if (typeof value.contactNote !== "string" || value.contactNote.trim().length < 3 || value.contactNote.trim().length > 1000) {
      throw new DevelopmentTicketRequestError(400, "Enter a meaningful customer contact/source note.");
    }
    if (typeof value.contactDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value.contactDate) || Number.isNaN(new Date(`${value.contactDate}T12:00:00`).getTime())) throw new DevelopmentTicketRequestError(400, "Enter a valid customer contact date.");
    return { action: value.action, ticketId: value.ticketId, unitId: value.unitId, response: value.response, contactMethod: value.contactMethod, contactDetail: value.contactDetail.trim(), contactNote: value.contactNote.trim(), contactDate: value.contactDate };
  }
  if (value.action === "create_technician_request") {
    const request = validateDevelopmentTechnicianRequest({
      technicianId: value.technicianId,
      visitDate: value.visitDate,
      visitTime: value.visitTime,
      problemDescription: value.problemDescription,
    });
    return { action: value.action, ticketId: value.ticketId, unitId: value.unitId, ...request };
  }
  throw new DevelopmentTicketRequestError(400, "The ticket workflow action is not supported.");
}

function workflowFor(ticket: PersistedCustomerTicket, unitId: string): CustomerTicketUnitWorkflow {
  const workflows = ticket.unitWorkflow ??= [];
  let workflow = workflows.find((item) => item.unitId === unitId);
  if (!workflow) { workflow = { unitId }; workflows.push(workflow); }
  return workflow;
}

function workflowTicket(store: StoreData, ticketId: string, unitId: string): PersistedCustomerTicket {
  const ticket = store.tickets.find((item) => item.id === ticketId);
  if (!ticket) throw new DevelopmentTicketRequestError(404, "The selected ticket is not available in the Development queue.");
  if (!ticket.unitIds.includes(unitId)) throw new DevelopmentTicketRequestError(400, "The selected unit does not belong to this ticket.");
  return ticket;
}

// EDIT BY NADA: Every post-ownership workflow mutation is bound to the authenticated ticket owner on the server.
function requireWorkflowOwner(ticket: PersistedCustomerTicket, owner: DevelopmentTicketOwner): void {
  if (ticket.status === "resolved") throw new DevelopmentTicketRequestError(400, "Resolved tickets cannot be changed.");
  if (ticket.status === "new" || !ticket.ownerId) {
    throw new DevelopmentTicketRequestError(400, "Take ownership before recording this ticket workflow.");
  }
  if (ticket.ownerId !== owner.id) {
    throw new DevelopmentTicketRequestError(403, "Only the authenticated Technical Support ticket owner can record this workflow.");
  }
}

function internalActivity(ticket: PersistedCustomerTicket, occurredAt: string, message: string, actionKind: string) {
  ticket.activity.push({ id: `${ticket.id}-ACT-${String(ticket.activity.length + 1).padStart(3, "0")}`, occurredAt, status: ticket.status, message, customerVisible: false, actionKind });
}

function parseStore(source: string): StoreData {
  const parsed: unknown = JSON.parse(source);
  if (!isRecord(parsed) || parsed.dataClassification !== "synthetic" || !Array.isArray(parsed.tickets) ||
      !parsed.tickets.every(validateTicket)) {
    throw new Error("The local support-ticket JSON store is invalid.");
  }
  return { dataClassification: "synthetic", tickets: parsed.tickets };
}

async function readStore(): Promise<StoreData> {
  try {
    return parseStore(await readFile(storePath, "utf8"));
  } catch (error) {
    if (isRecord(error) && error.code === "ENOENT") return emptyStore();
    throw error;
  }
}

async function withWriteLock<T>(operation: () => Promise<T>): Promise<T> {
  let release!: () => void;
  const turn = new Promise<void>((resolve) => { release = resolve; });
  const previous = writeQueue;
  writeQueue = previous.then(() => turn);
  await previous;
  try {
    return await operation();
  } finally {
    release();
  }
}

async function writeStore(data: StoreData): Promise<void> {
  await mkdir(path.dirname(storePath), { recursive: true });
  const temporaryPath = `${storePath}.${randomUUID()}.tmp`;
  await writeFile(temporaryPath, `${JSON.stringify(data, null, 2)}\n`, { encoding: "utf8", flag: "wx" });
  try {
    await rename(temporaryPath, storePath);
  } catch (error) {
    try {
      await unlink(temporaryPath);
    } catch (cleanupError) {
      if (!isRecord(cleanupError) || cleanupError.code !== "ENOENT") throw cleanupError;
    }
    throw error;
  }
}

function normalizeRequest(value: unknown): CustomerTicketCreateRequest {
  if (!isRecord(value) || !Array.isArray(value.unitIds) ||
      !value.unitIds.length || value.unitIds.length > 25 ||
      !value.unitIds.every((id) => typeof id === "string" && /^SYN-UNIT-[A-Z0-9-]+$/.test(id)) ||
      new Set(value.unitIds).size !== value.unitIds.length ||
      typeof value.title !== "string" || !value.title.trim() || value.title.trim().length > 200 ||
      "accountId" in value || "accountName" in value || "createdByUserId" in value) {
    throw new Error("Choose eligible units and enter a title of no more than 200 characters.");
  }
  return { unitIds: value.unitIds, title: value.title.trim() };
}

export async function listSubmittedSupportTickets(): Promise<PersistedCustomerTicket[]> {
  return (await readStore()).tickets;
}

// Read current unit states on the server; client-supplied Online flags never authorize completion.
export async function updateSubmittedTicketRecovery(ticketId: unknown, user: DevelopmentAuthenticatedUser, mutate: (ticket: PersistedCustomerTicket, units: RecoveryUnitStatus[]) => void, authorize?: (ticket: PersistedCustomerTicket) => void) {
  const owner = requireDevelopmentTicketOwner(user);
  if (typeof ticketId !== "string" || !ticketIdPattern.test(ticketId)) throw new DevelopmentTicketRequestError(400, "The ticket identifier is invalid.");
  return withWriteLock(async () => {
    const store = await readStore();
    const ticket = store.tickets.find(item => item.id === ticketId);
    if (!ticket) throw new DevelopmentTicketRequestError(404, "The ticket is unavailable.");
    if (authorize) authorize(ticket);
    else if (ticket.ownerId !== owner.id || !canHandleSupport(user)) throw new DevelopmentTicketRequestError(403, "Only the ticket owner can update recovery status.");
    const units = ticketUnitStatuses(ticket, await currentUnits());
    try { mutate(ticket, units); finishApprovedRepairs(ticket, owner, ticketUnitStatuses(ticket, units)); } catch (error) { throw new DevelopmentTicketRequestError(400, error instanceof Error ? error.message : "Recovery could not be confirmed."); }
    await writeStore(store);
    return ticket;
  });
}

export async function listCustomerSupportTickets(user: DevelopmentAuthenticatedUser): Promise<PersistedCustomerTicket[]> {
  const tickets = (await readStore()).tickets;
  if (user.role === "admin") return tickets.filter(ticket => canReadWorkflowTicket(ticket, user));
  if (user.role !== "customer" || !user.accountId) {
    throw new Error("The signed-in Development user is not mapped to a customer account.");
  }
  return tickets.filter((ticket) => ticket.accountId === user.accountId && (ticket.customerUserId ?? ticket.createdByUserId) === user.id);
}

export async function createSubmittedSupportTicket(value: unknown, user: DevelopmentAuthenticatedUser): Promise<PersistedCustomerTicket> {
  if (user.role === "admin" && !canHandleSupport(user)) throw new DevelopmentTicketRequestError(403, "Only a support employee can create tickets.");
  const onBehalf = user.role === "admin" && isRecord(value) && value.action === "create_on_behalf";
  if (onBehalf && (typeof value.description !== "string" || !value.description.trim() || value.description.length > 2000 || !["low", "medium", "high", "critical"].includes(String(value.priority)))) throw new DevelopmentTicketRequestError(400, "Enter a description and valid priority.");
  const request = normalizeRequest(onBehalf ? { unitIds: value.unitIds, title: value.title } : value);
  return withWriteLock(async () => {
    const customer = onBehalf ? authUsers.users.find(item => item.id === value.customerUserId && item.role === "customer" && item.accountId === value.accountId) : undefined;
    if (onBehalf && !customer) throw new DevelopmentTicketRequestError(400, "Select a mapped customer account.");
    const customerIdentity = customer ? { ...user, id: customer.id, role: "customer", accountId: customer.accountId, accountName: entities.accounts.find(item => item.id === customer.accountId)?.name } : user;
    const units = await currentUnits();
    const { account } = resolveCustomerTicketSubmission(customerIdentity, request.unitIds, entities.accounts, units);
    const store = await readStore();
    const savedIds = new Set(store.tickets.map(item => item.id));
    const open = findDuplicateOpenCustomerTicket(
      [...store.tickets.filter(ticket => !ticket.simulation), ...support.tickets.filter(item => !savedIds.has(item.id))],
      account.id,
      request.unitIds,
      request.title,
    );
    if (open) throw new DevelopmentTicketRequestError(409, `An open ticket (${open.ticketNumber}) already covers the same issue on one or more selected units. Open that ticket to continue instead of creating a duplicate.`);
    const baselineIds = support.tickets.map((ticket) => ticket.id);
    const currentIds = store.tickets.map((ticket) => ticket.id);
    const nextNumber = [...baselineIds, ...currentIds].reduce((maximum, id) => {
      const match = /^SYN-TICKET-(\d+)$/.exec(id);
      return match ? Math.max(maximum, Number(match[1])) : maximum;
    }, 0) + 1;
    const id = `SYN-TICKET-${String(nextNumber).padStart(3, "0")}`;
    const createdAt = new Date().toISOString();
    const ticket: PersistedCustomerTicket = {
      id,
      ticketNumber: id,
      createdAt,
      unitIds: request.unitIds,
      accountId: account.id,
      status: "new",
      priority: onBehalf ? value.priority as PersistedCustomerTicket["priority"] : "medium",
      title: request.title,
      description: onBehalf ? String(value.description).trim() : request.title,
      accountName: account.name,
      createdByUserId: user.id,
      customerUserId: customerIdentity.id,
      ...(customer ? { createdByAdminId: user.id, createdByAdminName: user.displayName, createdOnBehalfOfName: customer.displayName } : {}),
      activity: [{ id: `${id}-ACT-001`, occurredAt: createdAt, status: "new", message: customer ? `${user.displayName} opened this support ticket on behalf of ${customer.displayName}.` : "Support request received.", customerVisible: true, notificationEvent: "ticket_created", actorId: user.id, actorName: user.displayName }],
      ownerId: null,
    };
    store.tickets.push(ticket);
    await writeStore(store);
    return ticket;
  });
}

export async function editSubmittedCustomerTicket(value: Record<string, unknown>, user: DevelopmentAuthenticatedUser): Promise<PersistedCustomerTicket> {
  if (user.role !== "customer" || !user.accountId) throw new DevelopmentTicketRequestError(403, "Only the customer this ticket belongs to can edit it.");
  if (typeof value.ticketId !== "string" || !ticketIdPattern.test(value.ticketId) || !Number.isInteger(value.expectedEditVersion) || Number(value.expectedEditVersion) < 0 || Object.keys(value).some(key => !["action", "ticketId", "title", "unitIds", "expectedEditVersion"].includes(key))) throw new DevelopmentTicketRequestError(400, "The ticket edit request is invalid.");
  let request: CustomerTicketCreateRequest;
  try { request = normalizeRequest({ title: value.title, unitIds: value.unitIds }); }
  catch (error) { throw new DevelopmentTicketRequestError(400, error instanceof Error ? error.message : "Choose units and enter a valid title."); }
  return withWriteLock(async () => {
    const store = await readStore(), ticket = store.tickets.find(item => item.id === value.ticketId);
    if (!ticket) throw new DevelopmentTicketRequestError(404, "This saved customer ticket is unavailable.");
    if (ticket.accountId !== user.accountId || (ticket.customerUserId ?? ticket.createdByUserId) !== user.id) throw new DevelopmentTicketRequestError(403, "This ticket is not available to your customer account.");
    if (!canCustomerEditTicket(ticket, user)) throw new DevelopmentTicketRequestError(409, "Support has already accepted this ticket or it is no longer New. Add a reply instead; its original details cannot be edited.");
    if ((ticket.editVersion ?? 0) !== value.expectedEditVersion) throw new DevelopmentTicketRequestError(409, "This ticket was edited in another session. Reload its latest details before editing again.");
    const units = await currentUnits();
    const selected = request.unitIds.map(id => units.find(unit => unit.id === id && unit.accountId === ticket.accountId));
    if (selected.some(unit => !unit)) throw new DevelopmentTicketRequestError(400, "Every selected unit must belong to your customer account.");
    if (selected.some(unit => unit && !ticket.unitIds.includes(unit.id) && !isEligibleTicketUnit(unit))) throw new DevelopmentTicketRequestError(400, "Newly added units must still be confirmed offline for more than 24 hours. Refresh available units and retry.");
    const duplicate = findDuplicateOpenCustomerTicket([...store.tickets.filter(item => item.id !== ticket.id && !item.simulation), ...support.tickets.filter(item => item.id !== ticket.id && !store.tickets.some(saved => saved.id === item.id))], ticket.accountId, request.unitIds, request.title);
    if (duplicate && !ticket.simulation) throw new DevelopmentTicketRequestError(409, `An open ticket (${duplicate.ticketNumber}) already covers this issue on a selected unit. Continue that ticket instead.`);
    const sameUnits = ticket.unitIds.length === request.unitIds.length && ticket.unitIds.every(id => request.unitIds.includes(id));
    if (ticket.title === request.title && sameUnits) return ticket;
    const before = { title: ticket.title, unitIds: [...ticket.unitIds] }, after = { title: request.title, unitIds: [...request.unitIds] };
    const added = request.unitIds.filter(id => !ticket.unitIds.includes(id)), removed = ticket.unitIds.filter(id => !request.unitIds.includes(id));
    const label = (id: string) => units.find(unit => unit.id === id)?.name ?? id;
    const changes = [ticket.title !== request.title ? `Title changed from “${ticket.title}” to “${request.title}”.` : "", added.length ? `Units added: ${added.map(label).join(", ")}.` : "", removed.length ? `Units removed: ${removed.map(label).join(", ")}.` : ""].filter(Boolean).join(" ");
    const editedAt = new Date().toISOString(), version = (ticket.editVersion ?? 0) + 1;
    (ticket.editHistory ??= []).push({ version, editedAt, editorId: user.id, editorName: user.displayName, before, after });
    if (ticket.description === ticket.title) ticket.description = request.title;
    ticket.title = request.title; ticket.unitIds = request.unitIds; ticket.editVersion = version;
    if (ticket.unitWorkflow) ticket.unitWorkflow = ticket.unitWorkflow.filter(item => ticket.unitIds.includes(item.unitId));
    if (ticket.simulation) {
      ticket.simulation.units = ticket.unitIds.map(id => ticket.simulation!.units.find(unit => unit.id === id) ?? { id, isOffline: true, lastMessageTime: new Date(Date.now() - 48 * 3600000).toISOString() });
      ticket.simulation.deliveries = ticket.simulation.deliveries.filter(item => item.channel !== "device" || ticket.unitIds.includes(item.targetId));
    }
    ticket.activity.push({ id: `${ticket.id}-EDIT-${version}`, occurredAt: editedAt, status: "new", customerVisible: true, message: `${ticket.simulation ? "SIMULATION: " : ""}Customer edited the ticket before support acceptance. ${changes}`, actionKind: "support_note", notificationEvent: "ticket_status_changed", actorId: user.id, actorName: user.displayName });
    await writeStore(store); return ticket;
  });
}

export async function updateSubmittedSupportTicketWorkflow(value: unknown, user: DevelopmentAuthenticatedUser): Promise<PersistedCustomerTicket> {
  if (!canHandleSupport(user)) throw new DevelopmentTicketRequestError(403, "This action requires a support employee.");
  const mutation = parseWorkflowMutation(value);
  const owner = requireDevelopmentTicketOwner(user);
  return withWriteLock(async () => {
    const store = await readStore();
    const ticket = workflowTicket(store, mutation.ticketId, mutation.unitId);
    const units = ticketUnitStatuses(ticket, await currentUnits());
    const unit = units.find((item) => item.id === mutation.unitId && item.accountId === ticket.accountId);
    if (!unit) throw new DevelopmentTicketRequestError(404, "The selected unit is unavailable for this account.");
    requireWorkflowOwner(ticket, owner);
    const workflow = workflowFor(ticket, mutation.unitId);
    const occurredAt = new Date().toISOString();

    if (mutation.action === "record_check_pending") {
      if (workflow.checkMessageAttemptedAt) throw new DevelopmentTicketRequestError(400, "A check-message attempt is already recorded for this unit.");
      workflow.checkMessageAttemptedAt = occurredAt;
      workflow.checkMessageStatus = "pending_integration";
      internalActivity(ticket, occurredAt, `Unit ${unit.name}: check message remains Pending Integration; no command was sent.`, "sms_prepared");
    } else if (mutation.action === "refresh_unit_status") {
      if (!workflow.checkMessageAttemptedAt) throw new DevelopmentTicketRequestError(400, "Record the check-message attempt before refreshing this unit.");
      workflow.refreshedAt = occurredAt;
      workflow.lastMessageTime = typeof unit.lastMessageTime === "string" ? unit.lastMessageTime : undefined;
      workflow.refreshResult = isCurrentOnline(unit) ? "online" : unit.isOffline === true ? "offline" : "unavailable";
      internalActivity(ticket, occurredAt, `Unit ${unit.name}: status refreshed from the Development data source (${workflow.refreshResult}).`, "remote_troubleshooting");
    } else if (mutation.action === "record_customer_response") {
      if (workflow.refreshResult !== "offline") throw new DevelopmentTicketRequestError(400, "Refresh this offline unit before recording a customer response.");
      if (workflow.customerResponse) throw new DevelopmentTicketRequestError(400, "A customer response is already recorded for this unit.");
      if (workflow.supportEscalationAt) throw new DevelopmentTicketRequestError(400, "Technical Support has already recorded an onsite assessment for this unit.");
      workflow.customerResponse = mutation.response;
      workflow.customerRespondedAt = occurredAt;
      workflow.customerContactedAt = new Date(`${mutation.contactDate}T12:00:00`).toISOString();
      workflow.customerContactMethod = mutation.contactMethod;
      workflow.customerContactDetail = mutation.contactDetail;
      workflow.customerContactNote = mutation.contactNote;
      workflow.customerResponseRecorderId = owner.id;
      workflow.customerResponseRecorderName = owner.displayName;
      internalActivity(ticket, occurredAt, `Unit ${unit.name}: customer response recorded by ${owner.displayName} via ${mutation.contactMethod}; ${mutation.response === "stopped" ? "customer confirmed it is stopped; no technician required" : "customer reported a problem; technician review required"}.`, "support_note");
    } else if (mutation.action === "record_support_escalation") {
      if (workflow.refreshResult !== "offline") throw new DevelopmentTicketRequestError(400, "Refresh this offline unit before recording a Technical Support assessment.");
      if (workflow.customerResponse) throw new DevelopmentTicketRequestError(400, "A customer response is already recorded for this unit.");
      if (workflow.supportEscalationAt) throw new DevelopmentTicketRequestError(400, "A Technical Support onsite assessment is already recorded for this unit.");
      workflow.supportEscalationAt = occurredAt;
      workflow.supportEscalationSource = "technical_support_assessment";
      internalActivity(ticket, occurredAt, `Unit ${unit.name}: Technical Support determined onsite intervention is required. No customer response was recorded.`, "support_note");
    } else {
      throw new DevelopmentTicketRequestError(400, "Use the shared technician request form to record the agreed visit, location and customer agreement for all selected units.");
    }
    await writeStore(store);
    return ticket;
  });
}

export async function takeSubmittedSupportTicketOwnership(ticketId: unknown, user: DevelopmentAuthenticatedUser): Promise<PersistedCustomerTicket> {
  if (!canHandleSupport(user)) throw new DevelopmentTicketRequestError(403, "Only a support employee can take ownership.");
  const owner = requireDevelopmentTicketOwner(user);
  if (typeof ticketId !== "string" || !ticketIdPattern.test(ticketId)) {
    throw new DevelopmentTicketRequestError(400, "The selected ticket identifier is invalid.");
  }
  return withWriteLock(async () => {
    const store = await readStore();
    let ticket = store.tickets.find((item) => item.id === ticketId);
    if (!ticket) {
      const fixture = support.tickets.find((item) => item.id === ticketId);
      if (!fixture) throw new DevelopmentTicketRequestError(404, "The selected synthetic ticket was not found.");
      const accountId = fixture.accountId;
      ticket = {
        id: fixture.id,
        ticketNumber: fixture.ticketNumber,
        createdAt: fixture.createdAt,
        unitIds: fixture.unitIds,
        accountId,
        status: fixture.status as PersistedCustomerTicket["status"],
        priority: (fixture.priority ?? "medium") as PersistedCustomerTicket["priority"],
        title: fixture.description,
        description: fixture.description,
        activity: fixture.activity.map((item) => ({
          id: item.id,
          occurredAt: item.occurredAt,
          status: (item.status ?? fixture.status) as PersistedCustomerTicket["status"],
          message: item.message,
          customerVisible: item.customerVisible,
        })),
        ownerId: fixture.ownerId,
      };
      store.tickets.push(ticket);
    }
    if (ticket.status !== "new") throw new DevelopmentTicketRequestError(400, "Only New tickets can be accepted.");
    const occurredAt = new Date().toISOString();
    ticket.status = "working";
    ticket.ownerId = owner.id;
    ticket.ownerName = owner.displayName;
    ticket.activity.push({
      id: `${ticket.id}-ACT-${String(ticket.activity.length + 1).padStart(3, "0")}`,
      occurredAt,
      status: "working",
      message: "Ticket accepted and moved to Working.",
      customerVisible: true,
      notificationEvent: "ticket_status_changed",
      actionKind: "ownership_taken",
      actorId: owner.id,
      actorName: owner.displayName,
    });
    await writeStore(store);
    return ticket;
  });
}

export async function updateSubmittedTicketLifecycle(value: Record<string, unknown>, user: DevelopmentAuthenticatedUser) {
  return updateSubmittedTicketRecovery(value.ticketId, user, (ticket, units) => applyTicketLifecycle(ticket, value, user, units, entities.technicians, new Date().toISOString(), authUsers.users), ticket => {
    const reject = () => { throw new DevelopmentTicketRequestError(403, "This workflow action is not available to your authenticated identity."); };
    if (value.action === "record_technician_completion") {
      if (!Array.isArray(value.unitIds) || !value.unitIds.length || value.unitIds.some(id => { const item = ticket.unitWorkflow?.find(entry => entry.unitId === id); return !item || !canRecordRepair(ticket, item, user); })) reject();
    } else if (value.action === "record_engineer_decision" || value.action === "request_repair_resubmission") {
      const item = ticket.unitWorkflow?.find(entry => entry.unitId === value.unitId);
      if (!item || !canReviewRepair(ticket, item, user)) reject();
    } else if (value.action === "transfer_ticket" && canManageWorkforce(user)) return;
    else if (ticket.ownerId !== user.id || !canHandleSupport(user)) reject();
  });
}

export async function updateSubmittedTicketSimulation(value: Record<string, unknown>, user: DevelopmentAuthenticatedUser) {
  return updateSubmittedTicketRecovery(value.ticketId, user, ticket => applyTicketSimulation(ticket, value, user));
}

export async function createTicketSimulation(user: DevelopmentAuthenticatedUser) {
  requireDevelopmentTicketOwner(user);
  if (!canHandleSupport(user)) throw new DevelopmentTicketRequestError(403, "Only support employees can create simulation tickets.");
  return withWriteLock(async () => {
    const store = await readStore();
    const customer = authUsers.users.find(person => person.email === "nada@gmail.com")!;
    const units = (await currentUnits()).filter(unit => unit.accountId === customer.accountId).slice(0, 8);
    if (!units.length) throw new DevelopmentTicketRequestError(400, "No synthetic training units are available.");
    const number = [...store.tickets, ...support.tickets].reduce((max, ticket) => Math.max(max, Number(/^SYN-TICKET-(\d+)$/.exec(ticket.id)?.[1] ?? 0)), 0) + 1;
    const id = `SYN-TICKET-${String(number).padStart(3, "0")}`, now = new Date().toISOString();
    const ticket: PersistedCustomerTicket = { id, ticketNumber: id, title: "Training simulation — maintenance cycle", description: "Dedicated simulation ticket. Device state and delivery outcomes here are simulated and do not modify other tickets or contact external services.", status: "new", priority: "medium", ownerId: null, accountId: customer.accountId!, accountName: entities.accounts.find(account => account.id === customer.accountId)?.name, unitIds: units.map(unit => unit.id), createdAt: now, createdByUserId: user.id, createdByAdminId: user.id, createdByAdminName: user.displayName, createdOnBehalfOfName: customer.displayName, customerUserId: customer.id, activity: [{ id: `${id}-SIM-CREATED`, status: "new", occurredAt: now, customerVisible: false, message: "SIMULATION ONLY. No external message or device command will be sent.", actorId: user.id, actorName: user.displayName }], simulation: { enabled: true, units: units.map(unit => ({ id: unit.id, isOffline: true, lastMessageTime: new Date(Date.now() - 48 * 3600000).toISOString() })), deliveries: [] } };
    store.tickets.push(ticket); await writeStore(store); return ticket;
  });
}

export async function moveSubmittedSupportTicket(ticketId: unknown, status: unknown, user: DevelopmentAuthenticatedUser) {
  if (status === "working") return takeSubmittedSupportTicketOwnership(ticketId, user);
  if (status !== "resolved") throw new DevelopmentTicketRequestError(400, "Use Ticket handling to schedule a visit. Tickets cannot be moved backwards or assigned without visit details.");
  return updateSubmittedTicketRecovery(ticketId, user, (ticket, units) => {
    if (ticketProgress(ticket).noFault) applyTicketLifecycle(ticket, { action: "close_no_fault" }, user, units, entities.technicians);
    else if (ticket.status === "onsite_request") {
      finishApprovedRepairs(ticket, user, units);
      if ((ticket as PersistedCustomerTicket).status !== "resolved") throw new Error("Complete every repair review and verify current Online communication before closing this ticket.");
    } else finishRecoveredTicket(ticket, user, units);
  });
}

export async function addTicketReply(ticketId: unknown, message: unknown, user: DevelopmentAuthenticatedUser) {
  if (typeof ticketId !== "string" || !ticketIdPattern.test(ticketId) || typeof message !== "string" || !message.trim() || message.trim().length > 2000) throw new DevelopmentTicketRequestError(400, "Enter a message of up to 2000 characters for a valid ticket.");
  return withWriteLock(async () => {
    const store = await readStore(), ticket = store.tickets.find(item => item.id === ticketId);
    if (!ticket) throw new DevelopmentTicketRequestError(404, "This shared ticket is unavailable.");
    if (user.role === "admin" ? ticket.ownerId !== user.id : user.role !== "customer" || user.accountId !== ticket.accountId || (ticket.customerUserId ?? ticket.createdByUserId) !== user.id) throw new DevelopmentTicketRequestError(403, "This ticket is not available to your account.");
    if (ticket.status === "resolved") throw new DevelopmentTicketRequestError(400, "This ticket is closed. Open a new ticket if the problem returns.");
    const now = new Date().toISOString();
    (ticket.messages ??= []).push({ senderName: user.displayName, senderRole: user.role === "admin" ? "Technical Support" : "customer", message: message.trim(), createdAt: now });
    ticket.activity.push({ id: `${ticket.id}-EVENT-${ticket.activity.length + 1}`, occurredAt: now, status: ticket.status, customerVisible: true, message: `New reply from ${user.displayName}: ${message.trim().slice(0, 160)}`, notificationEvent: "ticket_status_changed", actorId: user.id, actorName: user.displayName, actionKind: "support_note" });
    await writeStore(store); return ticket;
  });
}

// Browser records are imported once by their authenticated creator; IDs and history are retained.
export async function importLegacyAdminTicket(value: unknown, user: DevelopmentAuthenticatedUser) {
  requireDevelopmentTicketOwner(user);
  if (!canHandleSupport(user)) throw new DevelopmentTicketRequestError(403, "Only support employees can import their legacy tickets.");
  if (!validateTicket(value) || !isRecord(value) || value.createdByAdminId !== user.id || !/^SYN-ADMIN-TICKET-[a-f0-9-]{36}$/i.test(String(value.id))) throw new DevelopmentTicketRequestError(400, "This legacy ticket cannot be imported by the current user.");
  const legacy = value as PersistedCustomerTicket;
  const customer = authUsers.users.find(item => item.role === "customer" && item.id === legacy.customerUserId && item.accountId === legacy.accountId);
  const units = await currentUnits();
  if (!customer || !legacy.unitIds.length || legacy.unitIds.some(id => !units.some(unit => unit.id === id && unit.accountId === legacy.accountId)) || (legacy.ownerId && !authUsers.users.some(item => item.role === "admin" && item.id === legacy.ownerId))) throw new DevelopmentTicketRequestError(400, "Legacy ticket ownership could not be verified.");
  return withWriteLock(async () => {
    const store = await readStore(), existing = store.tickets.find(item => item.id === legacy.id);
    if (existing) {
      if (existing.accountId !== legacy.accountId || existing.createdByAdminId !== user.id) throw new DevelopmentTicketRequestError(409, "This ticket reference already belongs to another record.");
      return existing;
    }
    const ticket: PersistedCustomerTicket = { id: legacy.id, ticketNumber: legacy.ticketNumber, createdAt: legacy.createdAt, accountId: legacy.accountId, accountName: legacy.accountName, unitIds: legacy.unitIds, title: legacy.title, description: legacy.description, priority: legacy.priority, status: legacy.status, createdByUserId: user.id, customerUserId: customer.id, createdByAdminId: user.id, createdByAdminName: user.displayName, createdOnBehalfOfName: customer.displayName, ownerId: legacy.ownerId, ownerName: legacy.ownerName, unitWorkflow: legacy.unitWorkflow, activity: legacy.activity, legacyBrowserId: legacy.id, ...(legacy.status === "resolved" ? { closureReason: "legacy" as const } : {}) };
    const assigned = ticket.unitWorkflow?.find(item => item.technicianRequest)?.technicianRequest;
    if (assigned) ticket.onsite = { technician: { id: assigned.technicianId, displayName: assigned.technicianName }, visitAt: assigned.visitAt };
    store.tickets.push(ticket); await writeStore(store); return ticket;
  });
}
