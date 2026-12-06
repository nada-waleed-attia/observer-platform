// EDIT BY NADA: Validate customer ownership and unit eligibility from server-resolved Development identity.
import type { DevelopmentAuthenticatedUser } from "@/lib/development-customer-session";
import { isEligibleTicketUnit } from "./ticket-unit-eligibility.ts";

type CustomerAccount = { id: string; name: string };
type CustomerUnit = {
  id: string;
  name: string;
  accountId: string;
  identifier?: string;
  isOffline?: boolean;
  lastMessageTime?: string;
};

type CustomerTicketDuplicateCandidate = {
  ticketNumber: string;
  accountId: string;
  status: string;
  unitIds: string[];
  title?: string;
  description?: string;
};

function normalizeIssueTitle(title: string): string {
  return title.trim().replace(/\s+/g, " ").toLowerCase();
}

export function findDuplicateOpenCustomerTicket(
  tickets: readonly CustomerTicketDuplicateCandidate[],
  accountId: string,
  unitIds: readonly string[],
  title: string,
): CustomerTicketDuplicateCandidate | undefined {
  const issueTitle = normalizeIssueTitle(title);
  return tickets.find((ticket) =>
    ticket.accountId === accountId &&
    ticket.status !== "resolved" &&
    ticket.unitIds.some((unitId) => unitIds.includes(unitId)) &&
    normalizeIssueTitle(ticket.title?.trim() || ticket.description || "") === issueTitle,
  );
}

export function resolveCustomerTicketSubmission(
  user: DevelopmentAuthenticatedUser,
  unitIds: string[],
  accounts: CustomerAccount[],
  units: CustomerUnit[],
  now = Date.now(),
): { account: CustomerAccount; units: CustomerUnit[] } {
  if (user.role !== "customer" || !user.accountId) {
    throw new Error("The signed-in Development user is not mapped to a customer account.");
  }
  const account = accounts.find((item) => item.id === user.accountId);
  if (!account || user.accountName !== account.name) {
    throw new Error("The signed-in customer's account record is unavailable.");
  }
  const selectedUnits = unitIds.map((id) => units.find((unit) =>
    unit.id === id &&
    unit.accountId === account.id &&
    isEligibleTicketUnit(unit, now),
  ));
  if (selectedUnits.some((unit) => !unit)) {
    throw new Error("One or more selected units do not belong to your account or are no longer eligible.");
  }
  return { account, units: selectedUnits as CustomerUnit[] };
}
