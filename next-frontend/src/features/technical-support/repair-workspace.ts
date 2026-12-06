import type { PersistedCustomerTicket } from "@/features/operations/support-ticket-contract";
import type { EngineerReviewWorkspaceData, EngineerReviewUnit, EngineerReviewVisit } from "./engineer-review-contract";
import { ticketVisits } from "./ticket-visits";

export function repairWorkspace(tickets: PersistedCustomerTicket[], directory: { units: Array<{ id: string; name: string; identifier?: string }>; accounts: Array<{ id: string; name: string }> }): EngineerReviewWorkspaceData {
  const visits: EngineerReviewVisit[] = [], units: EngineerReviewUnit[] = [];
  for (const ticket of tickets) {
    const account = directory.accounts.find(item => item.id === ticket.accountId);
    const scheduled = ticketVisits(ticket);
    for (const item of ticket.unitWorkflow ?? []) {
      const request = item.technicianRequest;
      if (!request || !ticket.unitIds.includes(item.unitId)) continue;
      const unit = directory.units.find(entry => entry.id === item.unitId);
      if (!unit) continue;
      const savedVisit = scheduled.find(visit => visit.unitIds.includes(item.unitId));
      const visitId = savedVisit?.id ?? `${ticket.id}-VISIT-${request.technicianId}-${request.visitAt}`;
      const visit: EngineerReviewVisit = { id: visitId, ticketId: ticket.id, ticketNumber: ticket.ticketNumber, accountId: ticket.accountId, accountName: account?.name ?? ticket.accountName ?? ticket.accountId, customerName: ticket.createdOnBehalfOfName, technicianId: request.technicianId, technicianName: request.technicianName, visitDate: new Date(request.visitAt).toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" }), visitTime: new Date(request.visitAt).toLocaleTimeString("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", minute: "2-digit" }), locationLabel: savedVisit?.locationLabel ?? ticket.onsite?.locationLabel ?? "Visit location has not been recorded", mapUrl: savedVisit?.mapUrl ?? ticket.onsite?.mapUrl, ticketStatusBeforeReview: ticket.status, unitIds: [] };
      const existing = visits.find(entry => entry.id === visitId);
      if (existing) existing.unitIds.push(item.unitId); else visits.push({ ...visit, unitIds: [item.unitId] });
      const repair = item.repair;
      units.push({ ...visit, id: `${ticket.id}:${item.unitId}`, visitId, unitId: item.unitId, unitName: unit.name, unitIdentifier: unit.identifier, status: repair?.status ?? "Waiting for Technician", ownerId: ticket.ownerId, recordedById: repair?.recordedById, technicianCompletedAt: repair?.technicianCompletedAt, photoUrl: repair?.photoUrl, repairNotes: repair?.repairNotes, reviewHistory: repair?.reviewHistory ?? [] });
    }
  }
  return { visits, units };
}
