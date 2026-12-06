// EDIT BY NADA: Keep notification state transitions pure so deduplication and per-ticket reads are directly testable.
import type { CustomerSupportTicket } from "@/features/operations/support-ticket-contract";

export type TicketNotification = {
  id: string;
  ticketId: string;
  ticketNumber: string;
  title: string;
  accountName?: string;
  createdAt: string;
  recipientUserId?: string;
  unread: boolean;
};

export function addTicketCreatedNotification(
  current: TicketNotification[],
  ticket: CustomerSupportTicket,
  recipientUserId?: string,
): TicketNotification[] {
  if (current.some((notification) => notification.ticketId === ticket.id && notification.recipientUserId === recipientUserId)) return current;
  return [{
    id: `ticket-created:${ticket.id}:${recipientUserId ?? "session"}`,
    ticketId: ticket.id,
    ticketNumber: ticket.ticketNumber,
    title: ticket.title || ticket.description,
    ...(ticket.accountName ? { accountName: ticket.accountName } : {}),
    createdAt: ticket.createdAt,
    ...(recipientUserId ? { recipientUserId } : {}),
    unread: true,
  }, ...current];
}

export function markTicketNotificationRead(
  current: TicketNotification[],
  ticketId: string,
): TicketNotification[] {
  return current.map((notification) =>
    notification.ticketId === ticketId && notification.unread
      ? { ...notification, unread: false }
      : notification,
  );
}

export function countUnreadTicketNotifications(notifications: TicketNotification[]): number {
  return notifications.filter((notification) => notification.unread).length;
}

export function isTicketNotificationUnread(notifications: TicketNotification[], ticketId: string): boolean {
  return notifications.some((notification) => notification.ticketId === ticketId && notification.unread);
}
