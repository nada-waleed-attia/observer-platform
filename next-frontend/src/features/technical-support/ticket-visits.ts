import type { CustomerTicketUnitWorkflow, TicketVisit, OnsiteAssignment } from "@/features/operations/support-ticket-contract";
export function ticketVisits(ticket: { id: string; visits?: TicketVisit[]; onsite?: OnsiteAssignment; unitIds: string[]; unitWorkflow?: CustomerTicketUnitWorkflow[] }): TicketVisit[] {
  if (ticket.visits) return ticket.visits;
  const visits: TicketVisit[] = [];
  for (const item of ticket.unitWorkflow ?? []) {
    const request = item.technicianRequest;
    if (!request || !ticket.unitIds.includes(item.unitId)) continue;
    const id = request.visitId ?? `${ticket.id}-LEGACY-${request.technicianId}-${request.visitAt}`;
    const existing = visits.find(visit => visit.id === id);
    if (existing) existing.unitIds.push(item.unitId);
    else visits.push({ ...ticket.onsite, id, unitIds: [item.unitId], revision: 1, createdAt: request.recordedAt, technician: { id: request.technicianId, displayName: request.technicianName }, visitAt: request.visitAt });
  }
  return visits;
}
