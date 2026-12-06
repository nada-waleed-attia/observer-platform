// EDIT BY NADA: Pure, frontend-only model for an Admin-prepared customer ticket; no endpoint or persistence is defined here.
import type { CustomerTicketPriority } from "@/features/operations/support-ticket-contract";
import type { AdminTicketCreationUnit, SupportAccountReference } from "./technical-support-contract";

export type AdminPreparedTicket = {
  customer: SupportAccountReference;
  units: AdminTicketCreationUnit[];
  title: string;
  description: string;
  priority: CustomerTicketPriority;
};

export const adminTicketPriorities: CustomerTicketPriority[] = ["low", "medium", "high", "critical"];

// Exact 24 hours, online records, and records without a valid last-message timestamp are not eligible.
export function isEligibleAdminTicketUnit(unit: AdminTicketCreationUnit): boolean {
  const lastMessageTime = unit.lastMessageTime;
  return unit.isOffline === true && unit.noData !== true && unit.offlineDurationHours > 24 && typeof lastMessageTime === "string" && lastMessageTime.length > 0 && !Number.isNaN(Date.parse(lastMessageTime));
}

export function eligibleUnitsForCustomer(units: AdminTicketCreationUnit[], accountId: string): AdminTicketCreationUnit[] {
  return units.filter((unit) => unit.accountId === accountId && isEligibleAdminTicketUnit(unit));
}

export function validateAdminPreparedTicket(ticket: Omit<AdminPreparedTicket, "customer" | "units"> & { customer?: SupportAccountReference; units: AdminTicketCreationUnit[] }): string | null {
  if (!ticket.customer) return "Select a customer account.";
  if (!ticket.units.length) return "Select at least one eligible offline unit.";
  if (!ticket.title.trim()) return "Enter a ticket title.";
  if (!ticket.description.trim()) return "Enter a ticket description.";
  return null;
}
