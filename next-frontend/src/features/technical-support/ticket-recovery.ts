import type { PersistedCustomerTicket } from "@/features/operations/support-ticket-contract";

export type RecoveryUnitStatus = { id: string; accountId: string; isOffline?: boolean; noData?: boolean; lastMessageTime?: string };
type RecoveryTicket = Pick<PersistedCustomerTicket, "id" | "ticketNumber" | "status" | "unitIds" | "accountId" | "ownerId" | "unitWorkflow" | "activity" | "simulation">;
type Owner = { id: string; displayName: string };
export function isCurrentOnline(unit: RecoveryUnitStatus | undefined, now = Date.now()) {
  const time = Date.parse(unit?.lastMessageTime ?? "");
  return unit?.isOffline === false && !unit.noData && Number.isFinite(time) && time <= now + 60_000 && now - time <= 30 * 60_000;
}

export function canFinishRecoveredTicket(ticket: Pick<RecoveryTicket, "status" | "unitIds" | "ownerId" | "unitWorkflow">) {
  return ticket.status === "working" && Boolean(ticket.ownerId) && ticket.unitIds.length > 0 && ticket.unitIds.every(unitId => {
    const item = ticket.unitWorkflow?.find(workflow => workflow.unitId === unitId);
    return Boolean(item?.checkMessageAttemptedAt && item.refreshedAt && item.refreshResult === "online" && !item.technicianRequest);
  });
}

export function recoveryStatusMessage(ticket: Pick<RecoveryTicket, "status" | "unitIds" | "ownerId" | "unitWorkflow" | "simulation">) {
  const workflows = ticket.unitIds.map(id => ticket.unitWorkflow?.find(item => item.unitId === id));
  const online = workflows.filter(item => item?.refreshResult === "online").length;
  const offline = workflows.filter(item => item?.refreshResult === "offline").length;
  const unknown = workflows.length - online - offline;
  const counts = `${online} / ${workflows.length} units Online; ${offline} still Offline; ${unknown} not verified.`;
  let next: string;
  if (canFinishRecoveredTicket(ticket)) next = "All units are confirmed Online. Select Finish to notify the customer and close this ticket.";
  else if (unknown) next = "Finish is unavailable: some units have missing or stale communication. Refresh after a fresh device reading.";
  else if (offline) {
    const confirmedFault = workflows.some(item => item?.refreshResult === "offline" && (item.customerResponse === "problem" || item.supportEscalationAt) && !item.technicianRequest);
    next = confirmedFault ? "Finish is unavailable while units remain Offline. Select Next to choose a technician and agree the visit." : "Finish is unavailable while units remain Offline. Record customer responses or continue the existing technician follow-up.";
  } else next = "Continue the assigned technician visits and repair review before closing this ticket.";
  return `${counts} ${next}${ticket.simulation ? " Simulation ticket: Refresh reads the saved scenario; it does not change Offline units to Online." : ""}`;
}

function requireOwner(ticket: RecoveryTicket, owner: Owner) {
  if (!ticket.ownerId || ticket.ownerId !== owner.id) throw new Error("Only the ticket owner can finish or refresh this ticket.");
}

export function refreshTicketRecovery(ticket: RecoveryTicket, owner: Owner, units: RecoveryUnitStatus[], now = new Date().toISOString()) {
  requireOwner(ticket, owner);
  if ((ticket.status !== "working" && ticket.status !== "onsite_request") || !ticket.unitIds.length || ticket.unitIds.some(id => !ticket.unitWorkflow?.find(item => item.unitId === id)?.checkMessageAttemptedAt)) {
    throw new Error("Complete Step 2 before refreshing recovery status. Assigned or resolved tickets cannot be changed here.");
  }
  for (const id of ticket.unitIds) {
    const current = units.find(unit => unit.id === id && unit.accountId === ticket.accountId);
    const item = ticket.unitWorkflow!.find(workflow => workflow.unitId === id)!;
    item.refreshResult = isCurrentOnline(current, Date.parse(now)) ? "online" : current?.isOffline === true ? "offline" : "unavailable";
    item.refreshedAt = now;
    item.lastMessageTime = current?.lastMessageTime;
  }
  ticket.activity.push({ id: `${ticket.id}-ACT-${ticket.activity.length + 1}`, occurredAt: now, status: ticket.status, message: "Unit recovery status checked against the current data source.", customerVisible: false, actionKind: "remote_troubleshooting", actorId: owner.id, actorName: owner.displayName });
}

export function finishRecoveredTicket(ticket: RecoveryTicket, owner: Owner, units: RecoveryUnitStatus[], now = new Date().toISOString()) {
  requireOwner(ticket, owner);
  const eventId = `${ticket.id}-RECOVERED`;
  if (ticket.status === "resolved" && ticket.activity.some(item => item.id === eventId)) return;
  if (!canFinishRecoveredTicket(ticket) || !ticket.unitIds.every(id => {
    const current = units.find(unit => unit.id === id && unit.accountId === ticket.accountId);
    return isCurrentOnline(current, Date.parse(now));
  })) throw new Error("Finish is available only after every ticket unit is confirmed Online. Refresh unit status and retry.");
  ticket.status = "resolved";
  (ticket as PersistedCustomerTicket).closureReason = "remote_recovered";
  ticket.activity.push({ id: eventId, occurredAt: now, status: "resolved", message: `${ticket.simulation ? "SIMULATION: " : ""}All ${ticket.unitIds.length} units are back online. Your support ticket ${ticket.ticketNumber} has been completed.`, customerVisible: true, actionKind: "status_changed", notificationEvent: "ticket_resolved", actorId: owner.id, actorName: owner.displayName });
}
