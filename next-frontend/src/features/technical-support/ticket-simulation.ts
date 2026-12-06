import type { PersistedCustomerTicket, SimulationDelivery } from "@/features/operations/support-ticket-contract";
import type { RecoveryUnitStatus } from "./ticket-recovery";
import { canHandleSupport } from "./workforce";
export type SimulationRequest = { action: "simulate_delivery"; ticketId: string; channel: "device" | "technician"; targetIds: string[]; result: SimulationDelivery["status"] } | { action: "simulate_connectivity"; ticketId: string; unitIds: string[]; online: boolean };
export function ticketUnitStatuses<T extends RecoveryUnitStatus>(ticket: Pick<PersistedCustomerTicket, "accountId" | "simulation">, source: T[]) {
  if (!ticket.simulation?.enabled) return source;
  return source.map(unit => { const state = ticket.simulation?.units.find(item => item.id === unit.id); return state && unit.accountId === ticket.accountId ? { ...unit, ...state, noData: false } : unit; });
}
export function applyTicketSimulation(ticket: PersistedCustomerTicket, input: Record<string, unknown>, actor: { id: string; displayName: string; role?: string }, now = new Date().toISOString()) {
  if (!ticket.simulation?.enabled) throw new Error("Simulation controls are available only on a dedicated simulation ticket.");
  if (!canHandleSupport(actor) || ticket.ownerId !== actor.id || ticket.status === "new" || ticket.status === "resolved") throw new Error("Only the support owner of an open simulation ticket can run a scenario.");
  const ids = input.action === "simulate_delivery" ? input.targetIds : input.unitIds;
  if (!Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length || ids.some(id => typeof id !== "string")) throw new Error("Select unique simulation targets.");
  if (input.action === "simulate_delivery") {
    if ((input.channel !== "device" && input.channel !== "technician") || !["pending", "delayed", "failed", "delivered", "acknowledged"].includes(String(input.result))) throw new Error("Choose a valid simulated delivery outcome.");
    if (input.channel === "device" && input.result === "acknowledged") throw new Error("Device messages use delivered, not technician acknowledgment.");
    for (const id of ids) {
      if (input.channel === "device" ? !ticket.unitIds.includes(id) || !ticket.unitWorkflow?.find(item => item.unitId === id)?.checkMessageAttemptedAt : !ticket.visits?.some(visit => visit.id === id)) throw new Error("Record a check attempt or save the visit before simulating delivery.");
    }
    for (const id of ids) {
      const previous = ticket.simulation.deliveries.find(item => item.targetId === id && item.channel === input.channel);
      if (input.result === "acknowledged" && previous?.status !== "delivered") throw new Error("Simulate successful delivery before technician acknowledgment.");
    }
    for (const id of ids) {
      const previous = ticket.simulation.deliveries.find(item => item.targetId === id && item.channel === input.channel);
      const entry: SimulationDelivery = { id: `${ticket.id}-SIM-${input.channel}-${id}`, channel: input.channel as "device" | "technician", targetId: id, status: input.result as SimulationDelivery["status"], attempt: (previous?.attempt ?? 0) + (input.result === "acknowledged" ? 0 : 1), updatedAt: now };
      ticket.simulation.deliveries = [...ticket.simulation.deliveries.filter(item => item.id !== entry.id), entry];
    }
  } else if (input.action === "simulate_connectivity") {
    if (typeof input.online !== "boolean" || ids.some(id => !ticket.unitIds.includes(id))) throw new Error("Select units belonging to this simulation ticket.");
    if (input.online && ids.some(id => !ticket.simulation!.deliveries.some(delivery => delivery.channel === "device" && delivery.targetId === id && delivery.status === "delivered"))) throw new Error("Simulate delivered device messages before simulating recovery.");
    for (const unit of ticket.simulation.units.filter(item => ids.includes(item.id))) { unit.isOffline = !input.online; unit.lastMessageTime = input.online ? now : new Date(Date.parse(now) - 48 * 3600000).toISOString(); }
  } else throw new Error("Unknown simulation action.");
  ticket.activity.push({ id: `${ticket.id}-SIM-EVENT-${ticket.activity.length + 1}`, status: ticket.status, occurredAt: now, customerVisible: false, actorId: actor.id, actorName: actor.displayName, message: `SIMULATION ONLY: ${input.action}, ${ids.length} targets, ${String(input.result ?? (input.online ? "Online" : "Offline"))}. No external request was sent.` });
}
