"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DevelopmentSessionUser } from "@/features/auth/development-session";
import { isDevelopmentJsonMode } from "@/features/preview-data/dataMode";
import { recoveryNotifications } from "./recovery-notification-state";
import type { TicketNotification } from "./ticket-notification-state";

function readIds(key: string): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
  } catch { return []; }
}

export function useRecoveryNotifications(user: DevelopmentSessionUser | null) {
  const recipientId = isDevelopmentJsonMode() && (user?.role === "customer" || user?.role === "admin") ? user.id : null;
  const accountId = user?.accountId;
  const role = user?.role;
  const storageKey = `observer-ticket-recovery-read:${recipientId}`;
  const [notifications, setNotifications] = useState<TicketNotification[]>([]);

  const notificationRef = useRef<TicketNotification[]>([]);
  useEffect(() => { notificationRef.current = notifications; }, [notifications]);

  useEffect(() => {
    if (!recipientId || (role !== "admin" && !accountId)) return;
    let active = true;
    let loading = false;
    const load = async () => {
      if (loading || document.visibilityState === "hidden") return;
      loading = true;
      try {
        const { developmentJsonProvider } = await import("@/features/preview-data/developmentJsonProvider");
        const result = await developmentJsonProvider.listCustomerTickets();
        if (active && (result.state === "ready" || result.state === "empty")) setNotifications(recoveryNotifications(result.data, { id: recipientId, accountId, role }, readIds(storageKey)));
      } catch { /* Keep existing notices during a temporary connection failure. */ }
      finally { loading = false; }
    };
    void load();
    const refresh = () => { void load(); };
    const interval = window.setInterval(refresh, 20000);
    window.addEventListener("focus", refresh);
    window.addEventListener("observer:ticket-updated", refresh);
    window.addEventListener("storage", refresh);
    window.addEventListener("observer:development-admin-on-behalf-tickets", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("observer:ticket-updated", refresh);
      window.removeEventListener("storage", refresh);
      window.removeEventListener("observer:development-admin-on-behalf-tickets", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [accountId, recipientId, role, storageKey]);

  const markRead = useCallback((ticketId: string) => {
    if (!recipientId) return;
    const ids = notificationRef.current.filter(item => item.ticketId === ticketId && item.recipientUserId === recipientId).map(item => item.id);
    try { localStorage.setItem(storageKey, JSON.stringify([...new Set([...readIds(storageKey), ...ids])])); } catch { /* Keep this session readable when storage is unavailable. */ }
    setNotifications(current => current.some(item => item.ticketId === ticketId && item.recipientUserId === recipientId && item.unread) ? current.map(item => item.ticketId === ticketId && item.recipientUserId === recipientId ? { ...item, unread: false } : item) : current);
  }, [recipientId, storageKey]);

  return { notifications: notifications.filter(item => item.recipientUserId === recipientId), markRead };
}
