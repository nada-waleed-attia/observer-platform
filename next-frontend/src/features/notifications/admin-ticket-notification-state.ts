// EDIT BY NADA: Keep recipient isolation, deduplication, and read transitions for Admin-created ticket notifications pure and testable.
export type AdminTicketNotificationRole = "admin" | "customer";

export type AdminTicketNotification = {
  id: string;
  ticketId: string;
  ticketNumber: string;
  ticketTitle: string;
  title: string;
  accountName: string;
  customerName: string;
  createdAt: string;
  recipientUserId: string;
  recipientRole: AdminTicketNotificationRole;
  unread: boolean;
};

export type AdminTicketNotificationInput = {
  adminUserId: string;
  customerUserId: string;
  ticketId: string;
  ticketNumber: string;
  ticketTitle: string;
  accountName: string;
  customerName: string;
  createdAt: string;
};

export function addAdminTicketNotificationPair(
  current: AdminTicketNotification[],
  input: AdminTicketNotificationInput,
): AdminTicketNotification[] {
  if (!input.adminUserId || !input.customerUserId || input.adminUserId === input.customerUserId) {
    throw new Error("Distinct Admin and customer recipients are required for ticket notifications.");
  }
  if (!input.ticketId || !input.ticketNumber || !input.createdAt) {
    throw new Error("A valid ticket identity and creation time are required for notifications.");
  }
  const recipients = [
    {
      userId: input.adminUserId,
      role: "admin" as const,
      title: `New ticket created for ${input.customerName}.`,
    },
    {
      userId: input.customerUserId,
      role: "customer" as const,
      title: "A new support ticket has been created for your account.",
    },
  ];
  const additions = recipients
    .filter(({ userId }) => !current.some((notification) => notification.ticketId === input.ticketId && notification.recipientUserId === userId))
    .map(({ userId, role, title }) => ({
      id: `admin-ticket-created:${input.ticketId}:${userId}`,
      ticketId: input.ticketId,
      ticketNumber: input.ticketNumber,
      ticketTitle: input.ticketTitle,
      title,
      accountName: input.accountName,
      customerName: input.customerName,
      createdAt: input.createdAt,
      recipientUserId: userId,
      recipientRole: role,
      unread: true,
    }));
  return additions.length ? [...additions, ...current] : current;
}

export function listAdminTicketNotificationsForUser(
  notifications: AdminTicketNotification[],
  userId: string | null,
): AdminTicketNotification[] {
  return userId ? notifications.filter((notification) => notification.recipientUserId === userId) : [];
}

export function markAdminTicketNotificationRead(
  notifications: AdminTicketNotification[],
  userId: string,
  notificationId: string,
): AdminTicketNotification[] {
  return notifications.map((notification) =>
    notification.recipientUserId === userId && notification.id === notificationId && notification.unread
      ? { ...notification, unread: false }
      : notification,
  );
}

export function markAdminTicketNotificationsForTicketRead(
  notifications: AdminTicketNotification[],
  userId: string,
  ticketId: string,
): AdminTicketNotification[] {
  return notifications.map((notification) =>
    notification.recipientUserId === userId && notification.ticketId === ticketId && notification.unread
      ? { ...notification, unread: false }
      : notification,
  );
}

export function countUnreadAdminTicketNotifications(notifications: AdminTicketNotification[]): number {
  return notifications.filter((notification) => notification.unread).length;
}
