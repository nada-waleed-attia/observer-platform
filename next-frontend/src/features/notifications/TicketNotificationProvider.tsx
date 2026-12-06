"use client";
// EDIT BY NADA: Keep existing ticket-created events in memory and persist Development Admin-on-behalf notices by authenticated recipient.
import { createContext, useCallback, useContext, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import type { CustomerSupportTicket } from "@/features/operations/support-ticket-contract";
import { useDevelopmentSessionUser } from "@/features/auth/development-session";
import { isDevelopmentJsonMode } from "@/features/preview-data/dataMode";
import {
  addTicketCreatedNotification,
  countUnreadTicketNotifications,
  isTicketNotificationUnread,
  markTicketNotificationRead,
  type TicketNotification,
} from "./ticket-notification-state";
import {
  adminTicketNotificationEvent,
  markAdminTicketAsReadForUser,
  markAdminTicketNotificationAsRead,
  readAdminTicketNotifications,
  saveAdminTicketNotificationPair,
} from "./admin-ticket-notification-store";
import type { AdminTicketNotification, AdminTicketNotificationInput } from "./admin-ticket-notification-state";
import { useRecoveryNotifications } from "./useRecoveryNotifications";

export type { TicketNotification } from "./ticket-notification-state";
type TicketNotificationContextValue = { notifications: TicketNotification[]; adminNotifications: AdminTicketNotification[]; unreadCount: number; notifyTicketCreated: (ticket: CustomerSupportTicket, recipientUserId?: string) => void; notifyAdminTicketCreated: (notification: Omit<AdminTicketNotificationInput, "adminUserId">) => void; markTicketRead: (ticketId: string) => void; markAdminNotificationRead: (notificationId: string) => void; markAdminTicketRead: (ticketId: string) => void; isTicketUnread: (ticketId: string) => boolean };
const TicketNotificationContext = createContext<TicketNotificationContextValue | null>(null);

export function TicketNotificationProvider({ children }: { children: ReactNode }) {
  const developmentUser = useDevelopmentSessionUser();
  const developmentUserId = developmentUser?.id ?? null;
  const { notifications: recoveryNotices, markRead: markRecoveryRead } = useRecoveryNotifications(developmentUser);
  const developmentAdmin = isDevelopmentJsonMode() && developmentUser?.role === "admin";
  const [notifications, setNotifications] = useState<TicketNotification[]>([]);
  const subscribeAdminNotifications = useCallback((onStoreChange: () => void) => {
    window.addEventListener(adminTicketNotificationEvent, onStoreChange);
    window.addEventListener("storage", onStoreChange);
    return () => {
      window.removeEventListener(adminTicketNotificationEvent, onStoreChange);
      window.removeEventListener("storage", onStoreChange);
    };
  }, []);
  const getAdminNotificationSnapshot = useCallback(
    () => isDevelopmentJsonMode() ? JSON.stringify(readAdminTicketNotifications(developmentUserId)) : "[]",
    [developmentUserId],
  );
  const adminNotificationSnapshot = useSyncExternalStore(subscribeAdminNotifications, getAdminNotificationSnapshot, () => "[]");
  const adminNotifications = useMemo(() => JSON.parse(adminNotificationSnapshot) as AdminTicketNotification[], [adminNotificationSnapshot]);
  const notifyTicketCreatedForUser = useCallback((ticket: CustomerSupportTicket, recipientUserId?: string) => {
    setNotifications((current) => addTicketCreatedNotification(current, ticket, recipientUserId));
  }, []);
  const notifyAdminTicketCreated = useCallback((notification: Omit<AdminTicketNotificationInput, "adminUserId">) => {
    if (!developmentAdmin || !developmentUserId) {
      throw new Error("Admin-created ticket notifications are available only to the authenticated Development Admin.");
    }
    if (notification.ticketId.startsWith("SYN-TICKET-")) { window.dispatchEvent(new Event("observer:ticket-updated")); return; }
    saveAdminTicketNotificationPair({ ...notification, adminUserId: developmentUserId });
  }, [developmentAdmin, developmentUserId]);
  const markTicketRead = useCallback((ticketId: string) => {
    markRecoveryRead(ticketId);
    setNotifications((current) => markTicketNotificationRead(current, ticketId));
    if (developmentUserId) markAdminTicketAsReadForUser(developmentUserId, ticketId);
  }, [developmentUserId, markRecoveryRead]);
  const markAdminNotificationRead = useCallback((notificationId: string) => {
    if (developmentUserId) markAdminTicketNotificationAsRead(developmentUserId, notificationId);
  }, [developmentUserId]);
  const markAdminTicketRead = useCallback((ticketId: string) => {
    markRecoveryRead(ticketId);
    if (developmentUserId) markAdminTicketAsReadForUser(developmentUserId, ticketId);
  }, [developmentUserId, markRecoveryRead]);
  const visibleNotifications = useMemo(() => isDevelopmentJsonMode()
    ? [...recoveryNotices, ...notifications.filter((notification) => notification.recipientUserId === developmentUserId && !recoveryNotices.some(notice => notice.ticketId === notification.ticketId))]
    : notifications, [developmentUserId, notifications, recoveryNotices]);
  const visibleAdminNotifications = adminNotifications.filter((notification) => notification.recipientUserId === developmentUserId && !recoveryNotices.some(notice => notice.ticketId === notification.ticketId));
  const value = useMemo(() => ({
    notifications: visibleNotifications,
    adminNotifications: visibleAdminNotifications,
    unreadCount: countUnreadTicketNotifications(visibleNotifications) + visibleAdminNotifications.filter((notification) => notification.unread).length,
    notifyTicketCreated: notifyTicketCreatedForUser,
    notifyAdminTicketCreated,
    markTicketRead,
    markAdminNotificationRead,
    markAdminTicketRead,
    isTicketUnread: (ticketId: string) => isTicketNotificationUnread(visibleNotifications, ticketId) || visibleAdminNotifications.some((notification) => notification.ticketId === ticketId && notification.unread),
  }), [markAdminNotificationRead, markAdminTicketRead, markTicketRead, notifyAdminTicketCreated, notifyTicketCreatedForUser, visibleAdminNotifications, visibleNotifications]);
  return <TicketNotificationContext.Provider value={value}>{children}</TicketNotificationContext.Provider>;
}

export function useTicketNotifications(): TicketNotificationContextValue {
  const value = useContext(TicketNotificationContext);
  if (!value) throw new Error("Ticket notifications require TicketNotificationProvider.");
  return value;
}
