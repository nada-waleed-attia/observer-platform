"use client";
/* eslint-disable @next/next/no-img-element, @next/next/no-location-assign-relative-destination */

// EDIT BY NADA: All workspaces use this shared, authenticated shell; no local demo navigation or identity is rendered.
import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import Link from "next/link";
import ObserverIcon from "@/features/observer-reports/ObserverIcon";
import type { SessionUser } from "@/features/observer-reports/report-api";
import { isDevelopmentJsonMode } from "@/features/preview-data/dataMode";
import { endDevelopmentSession, useDevelopmentSessionUser } from "@/features/auth/development-session";

// EDIT BY NADA: Let migrated workspaces select their existing sidebar destination without duplicating the approved shell.
type Props = { user: SessionUser | null; onRetry: () => void; busy: boolean; activePath?: string; onNavigate?: (path: string) => void; showAccessRetry?: boolean; showLogout?: boolean; technicalSupportPreview?: boolean; tabletDrawerEnabled?: boolean };
const links = [
  ["/index.html", "Dashboard", "layout-dashboard"],
  ["/units.html", "Units", "truck"],
  ["/observer-reports.html", "Observer Reports", "chart-column"],
  ["/wialon-reports.html", "Wialon Reports", "file-chart-column"],
  ["/sms.html", "SMS / WhatsApp", "message-square"],
  ["/maintenance.html", "Support Tickets", "wrench"],
  ["/installations.html", "Installations", "clipboard-check"],
  ["/operation-report.html", "Operation Report", "clipboard-list"],
] as const;

export default function AllUnitsSidebar({ user, onRetry, busy, activePath = "/units.html", onNavigate, showAccessRetry = true, showLogout = true, technicalSupportPreview = false, tabletDrawerEnabled = true }: Props) {
  const [open, setOpen] = useState(false);
  const [tabletWidth, setTabletWidth] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);
  const tabletMenuRef = useRef<HTMLButtonElement>(null);
  const mobileMenuRef = useRef<HTMLButtonElement>(null);
  const wasTabletDrawerOpen = useRef(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const developmentUser = useDevelopmentSessionUser();
  const developmentMode = isDevelopmentJsonMode();
  const activeUser = developmentMode ? developmentUser : user;
  const tabletDrawerOpen = tabletDrawerEnabled && tabletWidth && open;
  const closeMenu = useCallback(() => setOpen(false), []);
  // EDIT BY NADA: Restrict the overlay drawer to the shared operational tablet range, not Technical Support Preview.
  useEffect(() => {
    if (!tabletDrawerEnabled || technicalSupportPreview) return;
    const tablet = window.matchMedia("(min-width: 721px) and (max-width: 900px)");
    const updateTabletWidth = () => {
      setTabletWidth(tablet.matches);
      setOpen(false);
    };
    updateTabletWidth();
    tablet.addEventListener("change", updateTabletWidth);
    return () => tablet.removeEventListener("change", updateTabletWidth);
  }, [tabletDrawerEnabled, technicalSupportPreview]);
  // EDIT BY NADA: Keep focus inside the modal drawer and make every background branch inert while it is open.
  useEffect(() => {
    const sidebar = sidebarRef.current;
    if (!tabletDrawerOpen || !sidebar) return;
    const inertElements: Array<[HTMLElement, boolean]> = [];
    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    let branch: HTMLElement = sidebar;
    let parent = branch.parentElement;
    while (parent && parent !== document.body) {
      for (const sibling of Array.from(parent.children)) {
        if (sibling !== branch) {
          if (!(sibling instanceof HTMLElement)) continue;
          const element = sibling;
          inertElements.push([element, element.inert]);
          element.inert = true;
        }
      }
      branch = parent;
      parent = parent.parentElement;
    }
    if (branch.parentElement === document.body) {
      for (const sibling of Array.from(document.body.children)) {
        if (sibling !== branch) {
          if (!(sibling instanceof HTMLElement)) continue;
          const element = sibling;
          inertElements.push([element, element.inert]);
          element.inert = true;
        }
      }
    }
    const focusableElements = () => Array.from(sidebar.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    )).filter(element => element.getClientRects().length > 0 && !element.closest("[inert]"));
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMenu();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = focusableElements();
      if (!focusable.length) {
        event.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !sidebar.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !sidebar.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };
    // EDIT BY NADA: Focus the persistent menu toggle; it also closes the drawer.
    const focusFrame = window.requestAnimationFrame(() => tabletMenuRef.current?.focus());
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.removeEventListener("keydown", handleKeyDown);
      for (const [element, wasInert] of inertElements) element.inert = wasInert;
      document.body.style.overflow = previousBodyOverflow;
    };
  }, [tabletDrawerOpen, closeMenu]);
  // EDIT BY NADA: Return focus to the persistent tablet trigger after an explicit drawer close.
  useEffect(() => {
    if (wasTabletDrawerOpen.current && !tabletDrawerOpen) {
      const stillTablet = window.matchMedia("(min-width: 721px) and (max-width: 900px)").matches;
      if (stillTablet) tabletMenuRef.current?.focus();
      else if (window.matchMedia("(max-width: 720px)").matches) mobileMenuRef.current?.focus();
      else sidebarRef.current?.querySelector<HTMLElement>(".sidebar-page-link.is-selected")?.focus();
    }
    wasTabletDrawerOpen.current = tabletDrawerOpen;
  }, [tabletDrawerOpen]);
  // EDIT BY NADA: Development Customers see only routes backed by account-scoped Development data.
  const customerRoutes = new Set(["/index.html", "/units.html", "/observer-reports.html", "/maintenance.html"]);
  const canAccessWialonReports = activeUser?.role === "admin" ||
    Boolean(activeUser && "permissions" in activeUser && activeUser.permissions?.wialonReports);
  const visibleLinks = links.filter(([path]) => {
    // EDIT BY NADA: Employee reports stay hidden from Customers in every data mode.
    if ((path === "/installations.html" || path === "/operation-report.html") && activeUser?.role !== "admin") return false;
    return developmentMode && activeUser?.role === "customer"
      ? customerRoutes.has(path)
      : path !== "/wialon-reports.html" || canAccessWialonReports;
  });
  // EDIT BY NADA: Keep client-side navigation and close the tablet drawer after selecting a destination.
  const go = (event: MouseEvent<HTMLAnchorElement>, path: string) => {
    if (onNavigate) { event.preventDefault(); onNavigate(path); }
    if (tabletDrawerOpen) closeMenu();
  };
  async function logout() {
    if (developmentMode) {
      try {
        await endDevelopmentSession();
        window.location.assign("/login.html");
      } catch (cause) {
        setLogoutError(cause instanceof Error ? cause.message : "Sign out failed. Please retry.");
      }
      return;
    }
    setLoggingOut(true); setLogoutError("");
    try {
      const response = await fetch("/api/logout", { method: "POST", credentials: "same-origin", redirect: "error" });
      if (!response.ok) throw new Error("Sign out failed. Please retry.");
      window.location.assign("/login.html");
    } catch (cause) { setLogoutError(cause instanceof Error ? cause.message : "Sign out failed. Please retry."); setLoggingOut(false); }
  }
  return <aside
    ref={sidebarRef}
    id="preview-sidebar"
    aria-busy={busy}
    role={tabletDrawerOpen ? "dialog" : undefined}
    aria-modal={tabletDrawerOpen ? true : undefined}
    aria-label={tabletDrawerOpen ? "Workspace navigation" : undefined}
  >
    {/* EDIT BY NADA: Keep the persistent tablet trigger in its own row above the drawer branding. */}
    <div className="tablet-sidebar-header-row">
      <button ref={tabletMenuRef} id="tablet-menu-toggle" className={`tablet-sidebar-toggle${tabletDrawerOpen ? " is-open" : " is-closed"}`} type="button" aria-expanded={tabletDrawerOpen} aria-controls="tablet-sidebar-panel" onClick={() => setOpen(value => !value)}><ObserverIcon name="menu" /><span>{tabletDrawerOpen ? "Close menu" : "Menu"}</span></button>
    </div>
    <button className="tablet-sidebar-backdrop" type="button" tabIndex={-1} aria-label="Close workspace navigation" hidden={!tabletDrawerOpen} onClick={closeMenu} />
    <div id="tablet-sidebar-panel" className={`tablet-sidebar-panel${tabletDrawerOpen ? " is-open" : ""}`} inert={tabletWidth && !tabletDrawerOpen} aria-hidden={tabletWidth && !tabletDrawerOpen ? true : undefined}>
    <header id="preview-toolbar">
      {/* EDIT BY NADA: Use the standalone mark so Observer and Platform form one balanced, readable brand row. */}
      <div className="preview-brand" aria-label="Observer Platform">
        <img src="/observer-assets/auth/login-logo.png" alt="" width={44} height={52} />
        <div className="preview-brand-copy"><strong>Observer</strong><span>Platform</span></div>
      </div>
      <button ref={mobileMenuRef} id="mobile-menu-toggle" type="button" aria-expanded={open} aria-controls="mobile-sidebar-controls" onClick={() => setOpen(value => !value)}><ObserverIcon name="menu" /><span>Menu</span></button>
      <div id="mobile-sidebar-controls" className={open ? "is-open" : undefined}>
        <p className="units-sidebar-label">WORKSPACE</p>
        <nav className="preview-nav" aria-label="Workspace">
          {visibleLinks.map(([path, label, icon]) => <Link key={path} href={path} prefetch={false} className={`sidebar-page-link${path === activePath ? " is-selected" : ""}`} aria-current={path === activePath ? "page" : undefined} onClick={event => go(event, path)}><ObserverIcon name={icon} /><span>{label}</span></Link>)}
          {activeUser?.role === "admin" && <Link href="/admin-users.html" prefetch={false} className={`sidebar-page-link${activePath === "/admin-users.html" ? " is-selected" : ""}`} aria-current={activePath === "/admin-users.html" ? "page" : undefined} onClick={event => go(event, "/admin-users.html")}><ObserverIcon name="users" /><span>Admin users</span></Link>}
          {/* EDIT BY NADA: Visibility follows the active authenticated session role in Development and production alike. */}
          {activeUser?.role === "admin" && <Link href={technicalSupportPreview ? "/technical-support.html?preview=1" : "/technical-support.html"} prefetch={false} className={`sidebar-page-link${activePath === "/technical-support.html" ? " is-selected" : ""}`} aria-current={activePath === "/technical-support.html" ? "page" : undefined} onClick={event => go(event, technicalSupportPreview ? "/technical-support.html?preview=1" : "/technical-support.html")}><ObserverIcon name="wrench" /><span>Technical Support</span></Link>}
          {!(developmentMode && activeUser?.role === "customer") && <Link href="/wialon-hosting.html" prefetch={false} className={`sidebar-page-link${activePath === "/wialon-hosting.html" ? " is-selected" : ""}`} aria-current={activePath === "/wialon-hosting.html" ? "page" : undefined} onClick={event => go(event, "/wialon-hosting.html")}><ObserverIcon name="globe" /><span>Wialon Hosting</span></Link>}
        </nav>
      </div>
      <div className="preview-sidebar-actions">
        {logoutError && <p role="alert" className="observer-session-error">{logoutError}</p>}
        {showAccessRetry && !activeUser && !busy && !developmentMode && <button type="button" className="sidebar-retry" onClick={onRetry}>Retry access</button>}
        {developmentMode ? developmentUser
          ? <button id="preview-logout" type="button" onClick={logout}><ObserverIcon name="log-out" /><span>Logout</span></button>
          : <Link id="preview-login" href="/login.html" className="sidebar-session-action"><ObserverIcon name="users" /><span>Login</span></Link>
          : showLogout && activeUser
            ? <button id="preview-logout" type="button" disabled={loggingOut} onClick={logout}><ObserverIcon name="log-out" /><span>{loggingOut ? "Signing out…" : "Logout"}</span></button>
            : showLogout
              ? <Link id="preview-login" href="/login.html" className="sidebar-session-action"><ObserverIcon name="users" /><span>Login</span></Link>
              : null}
      </div>
    </header>
    </div>
  </aside>;
}
