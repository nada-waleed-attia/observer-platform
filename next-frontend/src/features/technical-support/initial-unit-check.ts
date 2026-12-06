import type { InternalTechnicalSupportTicket, TechnicalSupportAdapter } from "./technical-support-contract";

// Use the existing per-unit operations so ownership, scope and delivery rules remain authoritative.
export async function runInitialUnitChecks(
  ticket: InternalTechnicalSupportTicket,
  unitIds: string[],
  update: TechnicalSupportAdapter["updateUnitWorkflow"],
  onProgress: (completed: number, total: number) => void,
) {
  const requested = new Set(unitIds);
  const units = ticket.units.filter(unit => requested.has(unit.id) && !ticket.unitWorkflow?.some(item => item.unitId === unit.id && item.refreshResult && item.refreshResult !== "unavailable"));
  const completed: string[] = [];
  const failed: { unitId: string; unitName: string; message: string }[] = [];
  onProgress(0, units.length);
  for (const [index, unit] of units.entries()) {
    try {
      // A previous partial attempt may already have recorded the message. Retry only its refresh.
      if (!ticket.unitWorkflow?.some(item => item.unitId === unit.id && item.checkMessageAttemptedAt)) {
        const attempt = await update({ action: "record_check_pending", ticketId: ticket.id, unitId: unit.id });
        if (attempt.state !== "ready") throw new Error(attempt.message ?? "The check attempt was not saved.");
      }
      const refreshed = await update({ action: "refresh_unit_status", ticketId: ticket.id, unitId: unit.id });
      if (refreshed.state !== "ready") throw new Error(refreshed.message ?? "The unit could not be refreshed.");
      completed.push(unit.id);
    } catch (error) {
      failed.push({ unitId: unit.id, unitName: unit.name, message: error instanceof Error ? error.message : "The unit check could not be completed." });
    }
    onProgress(index + 1, units.length);
  }
  return { completed, failed };
}
