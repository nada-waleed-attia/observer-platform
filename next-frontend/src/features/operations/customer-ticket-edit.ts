type EditableTicket = { status: string; ownerId?: string | null; accountId?: string; customerUserId?: string; createdByUserId?: string };
export function canCustomerEditTicket(ticket: EditableTicket, user: { id: string; role: string; accountId?: string } | null | undefined) {
  return Boolean(user?.role === "customer" && user.accountId && ticket.accountId === user.accountId && (ticket.customerUserId ?? ticket.createdByUserId) === user.id && ticket.status === "new" && ticket.ownerId === null);
}
