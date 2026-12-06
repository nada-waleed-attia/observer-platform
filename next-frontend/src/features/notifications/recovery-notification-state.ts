import type { CustomerSupportTicket } from "@/features/operations/support-ticket-contract";
import type { TicketNotification } from "./ticket-notification-state";

export function recoveryNotifications(tickets: CustomerSupportTicket[], recipient: { id: string; accountId?: string; role?: string }, readIds: string[]): TicketNotification[] {
  const admin = recipient.role === "admin";
  if (!admin && !recipient.accountId) return [];
  return tickets.filter(ticket => admin || (ticket.accountId === recipient.accountId && (!ticket.customerUserId || ticket.customerUserId === recipient.id))).flatMap(ticket => ticket.activity.filter(item => item.customerVisible && item.notificationEvent && item.message).map(activity => {
    const id = activity.id === `${ticket.id}-RECOVERED` ? `ticket-recovered:${ticket.id}:${recipient.id}` : `ticket-event:${activity.id}:${recipient.id}`;
    return { id, ticketId: ticket.id, ticketNumber: ticket.ticketNumber, title: activity.message!, accountName: ticket.accountName, createdAt: activity.occurredAt, recipientUserId: recipient.id, unread: !readIds.includes(id) };
  })).sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt));
}
