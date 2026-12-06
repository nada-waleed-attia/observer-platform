// EDIT BY NADA: Persist only Development Admin-on-behalf notification records in browser-local storage, isolated by recipient identity.
import {
  addAdminTicketNotificationPair,
  listAdminTicketNotificationsForUser,
  markAdminTicketNotificationRead,
  markAdminTicketNotificationsForTicketRead,
  type AdminTicketNotification,
  type AdminTicketNotificationInput,
} from "./admin-ticket-notification-state";

const storageKey = "observer-development-admin-ticket-notifications";
export const adminTicketNotificationEvent = "observer:development-admin-ticket-notifications";

function readAll(): AdminTicketNotification[] {
  if (typeof window === "undefined") return [];
  const stored = window.localStorage.getItem(storageKey);
  if (!stored) return [];
  const parsed: unknown = JSON.parse(stored);
  if (!Array.isArray(parsed) || !parsed.every(isAdminTicketNotification)) {
    throw new Error("Development ticket notification data has an invalid format.");
  }
  return parsed;
}

function isAdminTicketNotification(value: unknown): value is AdminTicketNotification {
  if (!value || typeof value !== "object") return false;
  const notification = value as Partial<AdminTicketNotification>;
  return typeof notification.id === "string"
    && typeof notification.ticketId === "string"
    && typeof notification.ticketNumber === "string"
    && typeof notification.ticketTitle === "string"
    && typeof notification.title === "string"
    && typeof notification.accountName === "string"
    && typeof notification.customerName === "string"
    && typeof notification.createdAt === "string"
    && typeof notification.recipientUserId === "string"
    && (notification.recipientRole === "admin" || notification.recipientRole === "customer")
    && typeof notification.unread === "boolean";
}

function writeAll(notifications: AdminTicketNotification[]) {
  window.localStorage.setItem(storageKey, JSON.stringify(notifications));
  window.dispatchEvent(new Event(adminTicketNotificationEvent));
}

export function readAdminTicketNotifications(userId: string | null): AdminTicketNotification[] {
  return listAdminTicketNotificationsForUser(readAll(), userId);
}

export function saveAdminTicketNotificationPair(input: AdminTicketNotificationInput): AdminTicketNotification[] {
  const current = readAll();
  const updated = addAdminTicketNotificationPair(current, input);
  if (updated !== current) writeAll(updated);
  return listAdminTicketNotificationsForUser(updated, input.adminUserId);
}

export function markAdminTicketNotificationAsRead(userId: string, notificationId: string): AdminTicketNotification[] {
  const current = readAll();
  const updated = markAdminTicketNotificationRead(current, userId, notificationId);
  if (updated.some((notification, index) => notification !== current[index])) writeAll(updated);
  return listAdminTicketNotificationsForUser(updated, userId);
}

export function markAdminTicketAsReadForUser(userId: string, ticketId: string): AdminTicketNotification[] {
  const current = readAll();
  const updated = markAdminTicketNotificationsForTicketRead(current, userId, ticketId);
  if (updated.some((notification, index) => notification !== current[index])) writeAll(updated);
  return listAdminTicketNotificationsForUser(updated, userId);
}
