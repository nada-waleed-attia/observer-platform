// EDIT BY NADA: Use the latest valid communication timestamp and strict offline threshold for customer ticket units.
export type TicketUnitCommunication = {
  isOffline?: boolean;
  lastMessageTime?: string;
  offlineDurationHours?: number;
};

export function getOfflineDurationHours(unit: TicketUnitCommunication, now = Date.now()): number | null {
  if (unit.isOffline !== true || typeof unit.lastMessageTime !== "string" || !unit.lastMessageTime.trim() ||
      typeof unit.offlineDurationHours !== "number" || !Number.isFinite(unit.offlineDurationHours) ||
      unit.offlineDurationHours < 0) return null;
  const lastCommunication = Date.parse(unit.lastMessageTime);
  if (!Number.isFinite(lastCommunication) || lastCommunication > now) return null;
  return unit.offlineDurationHours;
}

export function isEligibleTicketUnit(unit: TicketUnitCommunication, now = Date.now()): boolean {
  const durationHours = getOfflineDurationHours(unit, now);
  return durationHours !== null && durationHours > 24;
}
