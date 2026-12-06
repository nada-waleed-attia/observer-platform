"use client";
/* eslint-disable @next/next/no-location-assign-relative-destination */

// EDIT BY NADA: One shared site header reads the existing authenticated user and local JSON test identity without inventing account or notification data.
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import ObserverIcon from "@/features/observer-reports/ObserverIcon";
import { isDevelopmentJsonMode } from "@/features/preview-data/dataMode";
import { readReportSession, ReportApiError, type SessionUser } from "@/features/observer-reports/report-api";
import { endDevelopmentSession, useDevelopmentSessionUser } from "@/features/auth/development-session";
import { employeeRoles } from "@/features/auth/employee-roles";
import { useTicketNotifications } from "@/features/notifications/TicketNotificationProvider";

export default function ObserverGlobalHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const developmentMode = isDevelopmentJsonMode();
  const developmentUser = useDevelopmentSessionUser();
  const [authenticatedUser, setAuthenticatedUser] = useState<SessionUser | null>(null);
  const [sessionError, setSessionError] = useState("");
  const [accountOpen, setAccountOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);
  const notificationsRef = useRef<HTMLDivElement>(null);
  const { notifications, adminNotifications, unreadCount, markTicketRead, markAdminNotificationRead } = useTicketNotifications();

  useEffect(() => {
    if (developmentMode) return;
    let active = true;
    void readReportSession().then(
      ({ user }) => { if (active) setAuthenticatedUser(user); },
      cause => {
        if (!active) return;
        setAuthenticatedUser(null);
        if (!(cause instanceof ReportApiError && cause.status === 401)) {
          setSessionError("Account information is unavailable.");
        }
      },
    );
    return () => { active = false; };
  }, [developmentMode]);

  const user = developmentMode ? developmentUser : authenticatedUser;
  useEffect(() => {
    if (!accountOpen && !notificationsOpen) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      if (!accountRef.current?.contains(event.target)) setAccountOpen(false);
      if (!notificationsRef.current?.contains(event.target)) setNotificationsOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setAccountOpen(false); setNotificationsOpen(false); }
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [accountOpen, notificationsOpen]);

  const identity = user
    ? {
      role: employeeRoles.find(role => role.value === user.employeeRole)?.label ?? (user.role === "admin" ? "Admin" : user.role),
      name: user.displayName || user.username || user.email || "Account",
      identifier: user.email || user.username,
    }
    : null;

  async function logout() {
    setLoggingOut(true); setLogoutError("");
    try {
      if (developmentMode) await endDevelopmentSession();
      else {
        const response = await fetch("/api/logout", { method: "POST", credentials: "same-origin", redirect: "error" });
        if (!response.ok) throw new Error("Sign out failed. Please retry.");
      }
      window.location.assign("/login.html");
    } catch (cause) {
      setLogoutError(cause instanceof Error ? cause.message : "Sign out failed. Please retry.");
      setLoggingOut(false);
    }
  }

  // EDIT BY NADA: Technical Support is currently restricted by the existing administrator role; notification clicks retain shared client state via Next navigation.
  const canReceiveTicketNotifications = developmentMode ? Boolean(user?.id) : user?.role === "admin";
  const notificationItems = [
    ...notifications.map((notification) => ({
      id: notification.id,
      ticketId: notification.ticketId,
      ticketNumber: notification.ticketNumber,
      title: notification.title,
      detail: notification.accountName ? `Account · ${notification.accountName}` : "",
      unread: notification.unread,
      kind: "ticket" as const,
    })),
    ...adminNotifications.map((notification) => ({
      id: notification.id,
      ticketId: notification.ticketId,
      ticketNumber: notification.ticketNumber,
      title: notification.title,
      detail: `${notification.ticketTitle} · ${notification.recipientRole === "admin" ? `Customer · ${notification.customerName}` : `Account · ${notification.accountName}`}`,
      unread: notification.unread,
      kind: "admin-ticket" as const,
    })),
  ];
  const openTicketNotification = (notification: (typeof notificationItems)[number]) => {
    setNotificationsOpen(false);
    if (notification.kind === "admin-ticket") markAdminNotificationRead(notification.id);
    else markTicketRead(notification.ticketId);
    const destination = user?.role === "admin" ? "/technical-support.html" : "/maintenance.html";
    router.push(`${destination}?ticket=${encodeURIComponent(notification.ticketId)}`);
  };

  if (pathname === "/login.html" || pathname === "/employee-login.html") return null;

  return <header className="observer-global-header" aria-label="Observer Fleet global header">
    <div className="observer-global-header__brand">
      <Image src="/observer-assets/observe-logo.png" alt="Observer Fleet" width={76} height={76} priority />
    </div>
    <div className="observer-global-header__items">
      {identity ? <div className="observer-global-header__account" ref={accountRef}>
        <button
          type="button"
          className="observer-global-header__admin"
          aria-label={`My account: ${identity.name}`}
          aria-expanded={accountOpen}
          aria-controls="observer-account-menu"
          onClick={() => setAccountOpen(open => !open)}
        >
          <ObserverIcon name="users" />
          <span><strong>{identity.name}</strong><small>{identity.role}</small></span>
          <span className="observer-global-header__account-chevron" aria-hidden="true">⌄</span>
        </button>
        {accountOpen ? <section className="observer-global-header__account-menu" id="observer-account-menu" aria-label="Account details">
          <p>ACCOUNT</p>
          <strong>{identity.name}</strong>
          {identity.identifier ? <span>{identity.identifier}</span> : null}
          <small>{identity.role}</small>
          <div className="observer-global-header__account-actions">
            <Link href="/account.html" prefetch={false} onClick={() => setAccountOpen(false)}>Account profile</Link>
            <button type="button" onClick={() => void logout()} disabled={loggingOut}>{loggingOut ? "Signing out…" : "Logout"}</button>
          </div>
          {logoutError ? <p className="observer-global-header__account-error" role="alert">{logoutError}</p> : null}
        </section> : null}
      </div> : sessionError ? <span className="observer-global-header__admin" role="status">{sessionError}</span> : null}
      <div className="observer-global-header__notifications-wrap" ref={notificationsRef}>
        <button type="button" className="observer-global-header__notifications" aria-label={canReceiveTicketNotifications ? `${unreadCount} unread ticket notification${unreadCount === 1 ? "" : "s"}` : "Notifications"} aria-expanded={notificationsOpen} aria-controls="observer-notification-menu" onClick={() => canReceiveTicketNotifications && setNotificationsOpen((open) => !open)} disabled={!canReceiveTicketNotifications}>
          <ObserverIcon name="bell" />
          {canReceiveTicketNotifications && unreadCount ? <span className="observer-global-header__notification-badge">{unreadCount}</span> : null}
        </button>
        {canReceiveTicketNotifications && notificationsOpen ? <section className="observer-global-header__notification-menu" id="observer-notification-menu" aria-label="Ticket notifications"><header><p>NOTIFICATIONS</p><strong>{unreadCount ? `${unreadCount} unread` : "Up to date"}</strong></header>{notificationItems.length ? <div>{notificationItems.map((notification) => <button type="button" key={notification.id} className={notification.unread ? "is-unread" : undefined} onClick={() => openTicketNotification(notification)}><span><strong>{notification.ticketNumber}</strong>{notification.unread ? <em>NEW</em> : null}</span><small>{notification.title}</small>{notification.detail ? <small>{notification.detail}</small> : null}</button>)}</div> : <p className="observer-global-header__notification-empty">New support tickets will appear here.</p>}</section> : null}
      </div>
    </div>
  </header>;
}
