import type { InternalTechnicalSupportTicket, TechnicalSupportAdapter } from "./technical-support-contract";

export type TechnicianRequestDetails = {
  technicianId: string;
  visitDate: string;
  visitTime: string;
  problemDescription: string;
  locationLabel: string;
  agreementNote: string;
  mapUrl?: string;
};

export function pendingTechnicianUnits(ticket: InternalTechnicalSupportTicket) {
  return ticket.units.filter(unit => {
    const workflow = ticket.unitWorkflow?.find(item => item.unitId === unit.id);
    return workflow?.refreshResult === "offline" &&
      (workflow.customerResponse === "problem" || Boolean(workflow.supportEscalationAt)) && !workflow.technicianRequest;
  });
}

export function unitProblemDescription(unit: InternalTechnicalSupportTicket["units"][number], description: string) {
  return `Affected unit: ${unit.name} (${unit.identifier ?? unit.id})\n${description.trim()}`;
}

// Keep the existing per-unit API and audit records while submitting one shared form.
export async function saveGroupTechnicianRequest(
  ticket: InternalTechnicalSupportTicket,
  details: TechnicianRequestDetails,
  update: TechnicalSupportAdapter["updateUnitWorkflow"],
  onProgress: (completed: number, total: number) => void,
) {
  const units = pendingTechnicianUnits(ticket);
  if (!details.technicianId || !details.visitDate || !details.visitTime || !details.problemDescription.trim()) {
    throw new Error("Select a technician, visit date and time, and enter a problem description.");
  }
  if (units.some(unit => unitProblemDescription(unit, details.problemDescription).length > 2000)) {
    throw new Error("The problem description is too long. Shorten it and retry.");
  }
  onProgress(0, units.length);
  if (!units.length) return { completed: [], failed: [] as { unitId: string; unitName: string; message: string }[] };
  const result = await update({ action: "assign_technician_group", ticketId: ticket.id, unitIds: units.map(unit => unit.id), ...details });
  if (result.state !== "ready") throw new Error(result.message ?? "The technician assignments could not be saved. No assignments from this request were saved.");
  onProgress(units.length, units.length);
  return { completed: units.map(unit => unit.id), failed: [] as { unitId: string; unitName: string; message: string }[] };
}
