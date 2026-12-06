import { cairoInstant, cairoDateTime } from "./cairo-time";
import type { PersistedCustomerTicket } from "@/features/operations/support-ticket-contract";
import { isCurrentOnline, type RecoveryUnitStatus } from "./ticket-recovery";
import { ticketVisits } from "./ticket-visits";
import { canHandleSupport, canManageWorkforce, canRecordRepair, canReviewRepair } from "./workforce";

export type ConfirmationResponse = "problem" | "stopped" | "no_reply";
export type GroupConfirmation = { unitId: string; response: ConfirmationResponse };
export type LifecycleRequest =
  | { action: "transfer_ticket"; ticketId: string; employeeId: string; reason: string; expectedOwnerId: string }
  | { action: "reschedule_visit"; ticketId: string; visitId: string; expectedRevision: number; technicianId: string; visitDate: string; visitTime: string; locationLabel: string; mapUrl?: string; agreementNote: string; reason: string }
  | { action: "record_group_confirmation"; ticketId: string; responses: GroupConfirmation[]; contactMethod: "phone" | "whatsapp" | "email"; contactDetail: string; contactNote: string; contactDate: string; followUpAt?: string }
  | { action: "close_no_fault"; ticketId: string }
  | { action: "assign_technician_group"; ticketId: string; unitIds: string[]; technicianId: string; visitDate: string; visitTime: string; problemDescription: string; locationLabel: string; mapUrl?: string; agreementNote: string }
  | { action: "record_technician_completion"; ticketId: string; unitIds: string[]; repairNotes: string; photoUrl: string }
  | { action: "record_engineer_decision"; ticketId: string; unitId: string; decision: "Approved" | "Needs Rework"; reason?: string }
  | { action: "request_repair_resubmission"; ticketId: string; unitId: string; reason: string };

export function ticketProgress(ticket: Pick<PersistedCustomerTicket, "status" | "unitIds" | "unitWorkflow">) {
  const workflows = ticket.unitIds.map(id => ticket.unitWorkflow?.find(item => item.unitId === id));
  const checksComplete = ticket.unitIds.length > 0 && workflows.every(item => item?.checkMessageAttemptedAt && item.refreshedAt && (item.refreshResult === "online" || item.refreshResult === "offline"));
  const offline = workflows.filter(item => item?.refreshResult === "offline");
  const waiting = offline.some(item => item?.waitingForCustomerAt && !item.customerResponse && !item.supportEscalationAt);
  const confirmationsComplete = checksComplete && offline.every(item => item?.customerResponse || item?.supportEscalationAt);
  const assignable = workflows.filter(item => item?.refreshResult === "offline" && (item.customerResponse === "problem" || item.supportEscalationAt) && !item.technicianRequest).length;
  const noFault = ticket.status === "working" && confirmationsComplete && offline.length > 0 && offline.every(item => item?.customerResponse === "stopped" && !item.technicianRequest) && workflows.every(item => !item?.technicianRequest);
  return { checksComplete, waiting, confirmationsComplete, assignable, noFault, unavailable: workflows.some(item => item?.refreshResult === "unavailable"), followUpAt: offline.flatMap(item => item?.followUpAt ? [item.followUpAt] : []).sort()[0] };
}

function required(value: unknown, label: string, max = 2000): string {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) throw new Error(`Enter ${label} (up to ${max} characters).`);
  return value.trim();
}
function addActivity(ticket: PersistedCustomerTicket, actor: { id: string; displayName: string }, message: string, now: string, visible = true) {
  if (ticket.simulation) message = `SIMULATION: ${message}`;
  ticket.activity.push({ id: `${ticket.id}-EVENT-${ticket.activity.length + 1}`, occurredAt: now, status: ticket.status, message, customerVisible: visible, actorId: actor.id, actorName: actor.displayName, actionKind: "status_changed", ...(visible ? { notificationEvent: "ticket_status_changed" as const } : {}) });
}
function close(ticket: PersistedCustomerTicket, actor: { id: string; displayName: string }, reason: "intentional_stop" | "onsite_repaired", now: string) {
  ticket.status = "resolved";
  ticket.closureReason = reason;
  addActivity(ticket, actor, reason === "intentional_stop" ? "Ticket closed: the customer confirmed the remaining units are intentionally stopped. No repair was required." : "Onsite maintenance completed. Every required repair was approved and the repaired units have current Online communication.", now);
  ticket.activity.at(-1)!.notificationEvent = "ticket_resolved";
}

export function finishApprovedRepairs(ticket: PersistedCustomerTicket, actor: { id: string; displayName: string }, units: RecoveryUnitStatus[], now = new Date().toISOString()) {
  if (ticket.status !== "onsite_request") return;
  const assigned = ticket.unitWorkflow?.filter(item => ticket.unitIds.includes(item.unitId) && item.technicianRequest) ?? [];
  if (!assigned.length || assigned.some(item => item.repair?.status !== "Approved")) return;
  const handled = ticket.unitIds.every(id => {
    const item = ticket.unitWorkflow?.find(workflow => workflow.unitId === id);
    return (!item?.technicianRequest && item?.customerResponse === "stopped") || isCurrentOnline(units.find(unit => unit.id === id && unit.accountId === ticket.accountId), Date.parse(now));
  });
  if (!handled) return;
  for (const item of assigned) { item.refreshResult = "online"; item.refreshedAt = now; }
  close(ticket, actor, "onsite_repaired", now);
}

export function applyTicketLifecycle(ticket: PersistedCustomerTicket, input: Record<string, unknown>, actor: { id: string; displayName: string; role?: string }, units: RecoveryUnitStatus[], technicians: Array<{ id: string; displayName: string }>, now = new Date().toISOString(), employees: Array<{ id: string; displayName: string; role?: string }> = []) {
  if (ticket.status === "resolved") throw new Error("Resolved tickets cannot be changed.");
  const independent = ["record_technician_completion", "record_engineer_decision", "request_repair_resubmission"].includes(String(input.action));
  const managerTransfer = input.action === "transfer_ticket" && canManageWorkforce(actor);
  if (!ticket.ownerId || ticket.status === "new" || (!independent && !managerTransfer && (ticket.ownerId !== actor.id || !canHandleSupport(actor)))) throw new Error("Only the authenticated ticket owner can record this workflow.");
  const progress = ticketProgress(ticket);
  const workflowFor = (id: unknown) => {
    if (typeof id !== "string" || !ticket.unitIds.includes(id)) throw new Error("Select units belonging to this ticket.");
    const item = ticket.unitWorkflow?.find(workflow => workflow.unitId === id);
    if (!item) throw new Error("Complete the initial unit checks first.");
    return item;
  };
  const selected = () => {
    if (!Array.isArray(input.unitIds) || !input.unitIds.length || new Set(input.unitIds).size !== input.unitIds.length) throw new Error("Select at least one unit, without duplicates.");
    return input.unitIds.map(workflowFor);
  };
  if (input.action === "transfer_ticket") {
    if (ticket.ownerId !== input.expectedOwnerId) throw new Error("Ticket ownership changed. Reload before transferring it.");
    const reason = required(input.reason, "a transfer reason", 1000);
    const employee = employees.find(person => person.id === input.employeeId && person.role === "admin" && canHandleSupport(person));
    if (!employee || employee.id === ticket.ownerId) throw new Error("Select a different support employee.");
    const previous = ticket.ownerName ?? ticket.ownerId;
    ticket.ownerId = employee.id; ticket.ownerName = employee.displayName;
    addActivity(ticket, actor, `Ticket transferred from ${previous} to ${employee.displayName}. Reason: ${reason}`, now, false);
  } else if (input.action === "record_group_confirmation") {
    if (!progress.checksComplete) throw new Error("Verify every unit status before recording customer responses. Retry unavailable checks first.");
    const note = required(input.contactNote, "a customer contact note", 1000);
    const detail = required(input.contactDetail, "the contact number or email", 200);
    if (!["phone", "whatsapp", "email"].includes(String(input.contactMethod))) throw new Error("Choose how the customer was contacted.");
    const date = required(input.contactDate, "a contact date", 10);
    const contactedAt = new Date(cairoInstant(`${date}T12:00`));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(contactedAt.getTime()) || date > cairoDateTime(now).slice(0, 10)) throw new Error("Choose a valid contact date that is not in the future.");
    if (!Array.isArray(input.responses) || !input.responses.length || new Set(input.responses.map(item => item?.unitId)).size !== input.responses.length) throw new Error("Record one response per selected unit.");
    const responses = input.responses.map(entry => {
      if (!entry || typeof entry !== "object" || !["problem", "stopped", "no_reply"].includes(entry.response)) throw new Error("Choose a valid customer response for every selected unit.");
      const item = workflowFor(entry.unitId);
      if (item.refreshResult !== "offline" || item.technicianRequest) throw new Error("Customer confirmation applies to offline units without a saved technician request.");
      return { item, response: entry.response as ConfirmationResponse };
    });
    const followUp = responses.some(entry => entry.response === "no_reply") ? new Date(required(input.followUpAt, "the next follow-up date and time", 40)) : null;
    if (followUp && (!Number.isFinite(followUp.getTime()) || followUp.getTime() <= Date.parse(now))) throw new Error("Choose a follow-up time in the future.");
    for (const { item, response } of responses) {
      item.customerContactMethod = input.contactMethod as "phone" | "whatsapp" | "email";
      item.customerContactDetail = detail; item.customerContactNote = note; item.customerContactedAt = contactedAt.toISOString();
      item.customerResponseRecorderId = actor.id; item.customerResponseRecorderName = actor.displayName;
      delete item.supportEscalationAt; delete item.supportEscalationSource;
      if (response === "no_reply") {
        delete item.customerResponse; delete item.customerRespondedAt;
        item.waitingForCustomerAt = now; item.followUpAt = followUp!.toISOString(); item.waitingNote = note;
      } else {
        item.customerResponse = response; item.customerRespondedAt = now;
        delete item.waitingForCustomerAt; delete item.followUpAt; delete item.waitingNote;
      }
    }
    addActivity(ticket, actor, followUp ? `Customer contact attempted. Follow-up scheduled for ${followUp.toISOString()}.` : `Customer confirmation recorded for ${responses.length} units.`, now);
  } else if (input.action === "close_no_fault") {
    if (!progress.noFault) throw new Error("Close without a repair only after all remaining offline units are confirmed intentionally stopped.");
    for (const id of ticket.unitIds) {
      const item = workflowFor(id);
      if (item.customerResponse !== "stopped" && !isCurrentOnline(units.find(unit => unit.id === id && unit.accountId === ticket.accountId), Date.parse(now))) throw new Error("Refresh the Online units before closing this ticket.");
    }
    close(ticket, actor, "intentional_stop", now);
  } else if (input.action === "assign_technician_group") {
    if (!progress.checksComplete) throw new Error("Complete status checks before assigning confirmed units. Waiting units can be followed up separately.");
    const items = selected();
    if (items.some(item => item.refreshResult !== "offline" || (item.customerResponse !== "problem" && !item.supportEscalationAt) || item.technicianRequest)) throw new Error("Only unassigned offline units with a confirmed problem can be assigned.");
    if (items.some(item => units.find(unit => unit.id === item.unitId && unit.accountId === ticket.accountId)?.isOffline !== true)) throw new Error("Unit communication has changed. Refresh unit status before scheduling this visit.");
    const technician = technicians.find(item => item.id === input.technicianId);
    if (!technician) throw new Error("Select an available technician.");
    const description = required(input.problemDescription, "the confirmed problem");
    const locationLabel = required(input.locationLabel, "the agreed visit location", 300);
    const agreementNote = required(input.agreementNote, "the customer visit agreement", 1000);
    const visitDate = required(input.visitDate, "a visit date", 10), visitTime = required(input.visitTime, "a visit time", 5);
    const visit = new Date(cairoInstant(`${visitDate}T${visitTime}`));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(visitDate) || !/^\d{2}:\d{2}$/.test(visitTime) || !Number.isFinite(visit.getTime()) || visit.getTime() <= Date.parse(now)) throw new Error("Choose a valid future visit date and time (Cairo time).");
    const mapUrl = typeof input.mapUrl === "string" ? input.mapUrl.trim() : "";
    if (mapUrl && !/^https:\/\//i.test(mapUrl)) throw new Error("Use an HTTPS map link.");
    const visits = ticketVisits(ticket);
    const visitId = `${ticket.id}-VISIT-${visits.length + 1}`;
    for (const item of items) {
      item.technicianRequest = { technicianId: technician.id, technicianName: technician.displayName, visitAt: visit.toISOString(), problemDescription: description, status: "development_saved", recordedAt: now, visitId };
      item.repair = { status: "Waiting for Technician", reviewHistory: [] };
    }
    ticket.onsite = { technician: { id: technician.id, displayName: technician.displayName }, visitAt: visit.toISOString(), locationLabel, mapUrl, agreementNote };
    ticket.visits = [...visits, { ...ticket.onsite, id: visitId, unitIds: items.map(item => item.unitId), revision: 1, createdAt: now }];
    ticket.status = "onsite_request";
    addActivity(ticket, actor, `Onsite visit scheduled with ${technician.displayName} for ${visit.toISOString()} at ${locationLabel}. Technician delivery is pending integration.`, now);
    ticket.activity.at(-1)!.notificationEvent = "ticket_onsite_assigned";
  } else if (input.action === "reschedule_visit") {
    const visits = ticketVisits(ticket), visit = visits.find(entry => entry.id === input.visitId);
    if (!visit || visit.revision !== input.expectedRevision) throw new Error("Visit details changed. Reload before editing this visit.");
    const items = visit.unitIds.map(workflowFor);
    if (items.some(item => item.repair?.status === "Approved" || item.repair?.status === "Pending Review")) throw new Error("A visit with completed or pending-review reports cannot be changed. Finish the review first.");
    const technician = technicians.find(person => person.id === input.technicianId);
    if (!technician) throw new Error("Select an available technician.");
    const reason = required(input.reason, "a visit change reason", 1000);
    const visitAt = cairoInstant(`${required(input.visitDate, "a date", 10)}T${required(input.visitTime, "a time", 5)}`);
    if (Date.parse(visitAt) <= Date.parse(now)) throw new Error("Choose a future visit time.");
    const locationLabel = required(input.locationLabel, "the agreed location", 300), agreementNote = required(input.agreementNote, "the updated customer agreement", 1000);
    const mapUrl = typeof input.mapUrl === "string" ? input.mapUrl.trim() : "";
    if (mapUrl && !/^https:\/\//i.test(mapUrl)) throw new Error("Use an HTTPS map link.");
    const previous = `${visit.technician?.displayName}, ${visit.visitAt}, ${visit.locationLabel}`;
    Object.assign(visit, { technician: { id: technician.id, displayName: technician.displayName }, visitAt, locationLabel, agreementNote, mapUrl, revision: visit.revision + 1 });
    ticket.visits = visits; ticket.onsite = { ...visit };
    for (const item of items) Object.assign(item.technicianRequest!, { technicianId: technician.id, technicianName: technician.displayName, visitAt, visitId: visit.id });
    addActivity(ticket, actor, `Visit changed from ${previous} to ${technician.displayName}, ${visitAt}, ${locationLabel}. Reason: ${reason}`, now);
    if (ticket.simulation) ticket.simulation.deliveries = ticket.simulation.deliveries.filter(delivery => delivery.channel !== "technician" || delivery.targetId !== visit.id);
  } else if (input.action === "record_technician_completion") {
    const items = selected();
    if (items.some(item => !canRecordRepair(ticket, item, actor))) throw new Error("Only the assigned technician or the support owner recording on their behalf can submit this report.");
    if (ticket.simulation && items.some(item => !ticket.simulation!.deliveries.some(delivery => delivery.channel === "technician" && delivery.targetId === item.technicianRequest?.visitId && delivery.status === "acknowledged"))) throw new Error("The simulated technician has not acknowledged this visit. Record delivery and acknowledgment in the simulation panel first.");
    if (ticket.status !== "onsite_request" || items.some(item => !item.technicianRequest || item.repair?.status === "Approved" || item.repair?.status === "Pending Review")) throw new Error("Select assigned units that are waiting for a technician report or rework.");
    const notes = required(input.repairNotes, "the actual repair notes", 2000);
    const photo = required(input.photoUrl, "a repair photo", 3_000_000);
    if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(photo) && !/^https:\/\//i.test(photo) && !/^\/uploads\/[A-Za-z0-9/_.-]+$/.test(photo) && !photo.startsWith(`/api/development/support-tickets/photo?ticketId=${encodeURIComponent(ticket.id)}&file=`)) throw new Error("Attach a PNG, JPEG or WebP repair photo, or use a valid HTTPS photo link.");
    for (const item of items) item.repair = { status: "Pending Review", reviewHistory: item.repair?.reviewHistory ?? [], technicianCompletedAt: now, photoUrl: photo, repairNotes: notes, recordedById: actor.id, recordedByName: actor.displayName };
    addActivity(ticket, actor, `Technician repair evidence recorded for ${items.length} units. Awaiting Engineer Review.`, now);
  } else if (input.action === "record_engineer_decision" || input.action === "request_repair_resubmission") {
    const item = workflowFor(input.unitId), repair = item.repair;
    if (ticket.status !== "onsite_request" || !repair || repair.status !== "Pending Review" || !repair.photoUrl || !repair.repairNotes) throw new Error("A completed technician report is required before Engineer Review.");
    if (!canReviewRepair(ticket, item, actor)) throw new Error("An independent reviewer must review this report. The ticket owner and report recorder cannot approve it.");
    if (input.action === "request_repair_resubmission") {
      const reason = required(input.reason, "a resubmission reason", 1000);
      repair.status = "Resubmission Requested";
      repair.reviewHistory.push({ decision: "Needs Rework", reviewerId: actor.id, reviewerName: actor.displayName, decidedAt: now, reason: `Evidence resubmission: ${reason}` });
      addActivity(ticket, actor, `Repair evidence must be resubmitted for unit ${item.unitId}: ${reason}`, now);
    } else {
      if (input.decision !== "Approved" && input.decision !== "Needs Rework") throw new Error("Choose Approved or Needs Rework.");
      const reason = input.decision === "Needs Rework" ? required(input.reason, "the rework reason", 1000) : undefined;
      repair.status = input.decision;
      repair.reviewHistory.push({ decision: input.decision, reviewerId: actor.id, reviewerName: actor.displayName, decidedAt: now, ...(reason ? { reason } : {}) });
      addActivity(ticket, actor, `Engineer Review for unit ${item.unitId}: ${input.decision}${reason ? ` — ${reason}` : ""}.`, now);
      finishApprovedRepairs(ticket, actor, units, now);
    }
  } else throw new Error("This ticket action is not supported.");
}
