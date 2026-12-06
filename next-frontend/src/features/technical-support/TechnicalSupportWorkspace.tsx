"use client";
/* eslint-disable @next/next/no-css-tags */
// EDIT BY NADA: Internal Technical Support UI uses the established admin session role and typed endpoint-free adapter only.
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import OperationalLayout from "@/features/operations/OperationalLayout";
import ObserverIcon from "@/features/observer-reports/ObserverIcon";
import { ReportSessionProvider, useReportSession } from "@/features/observer-reports/ReportSession";
import type { SessionUser } from "@/features/observer-reports/report-api";
import { technicalSupportAdapter } from "./technical-support-adapter";
import { getStep4State } from "./technical-support-step-status";
import { runInitialUnitChecks } from "./initial-unit-check";
import { pendingTechnicianUnits, saveGroupTechnicianRequest, unitProblemDescription, type TechnicianRequestDetails } from "./group-technician-request";
import { canFinishRecoveredTicket, recoveryStatusMessage } from "./ticket-recovery";
import { ticketProgress } from "./ticket-lifecycle";
import CustomerConfirmationPanel, { type ConfirmationDetails } from "./CustomerConfirmationPanel";
import TicketRepairPanel from "./TicketRepairPanel";
import TicketManagementPanel from "./TicketManagementPanel";
import { TrainingTools, TicketSimulationPanel } from "./TrainingTools";
import TicketVisitsSummary from "./TicketVisitsSummary";
import { ticketVisits } from "./ticket-visits";
import type {
  InternalTechnicalSupportTicket,
  RemoteTroubleshootingResult,
  SupportWorkspaceData,
  TechnicalSupportStatus,
} from "./technical-support-contract";
import type { TechnicianReference, TicketDataResult } from "@/features/operations/support-ticket-contract";
import { useTicketNotifications } from "@/features/notifications/TicketNotificationProvider";
import AdminCreateTicketWizard from "./AdminCreateTicketWizard";
import { useRouter } from "next/navigation";
import { readDevelopmentSessionUser, useDevelopmentSessionUser, verifyDevelopmentSessionUser } from "@/features/auth/development-session";

const EngineerReviewWorkspace = lazy(() => import("./EngineerReviewWorkspace"));

type WorkspaceResource = { loading: boolean; result: TicketDataResult<SupportWorkspaceData> | null };
type ActionView = "note" | "sms" | "troubleshooting" | "onsite";
type WorkflowViewStep = "ownership" | "initial_check" | "customer_confirmation" | "send_to_technician";
// EDIT BY NADA: Each ticket retains its selected workflow tab without changing saved workflow state.

const statusLabels: Record<TechnicalSupportStatus, string> = {
  new: "New",
  working: "Working",
  onsite_request: "Onsite Request",
  resolved: "Resolved",
};

const formatDate = (value?: string) => {
  if (!value) return "Not provided";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
};

export default function TechnicalSupportWorkspace({ previewMode = false, requestedTicketId = null }: { previewMode?: boolean; requestedTicketId?: string | null }) {
  if (previewMode) return <TechnicalSupportPreview requestedTicketId={requestedTicketId} />;
  return <ReportSessionProvider><TechnicalSupportSessionContent requestedTicketId={requestedTicketId} /></ReportSessionProvider>;
}

function TechnicalSupportSessionContent({ requestedTicketId }: { requestedTicketId: string | null }) {
  const { user, loading: sessionLoading, error: sessionError, retry } = useReportSession();
  const router = useRouter();
  useEffect(() => {
    if (!sessionLoading && user && user.role !== "admin") router.replace("/maintenance.html");
  }, [router, sessionLoading, user]);
  if (sessionLoading || (user && user.role !== "admin")) return null;
  return <TechnicalSupportContent user={user} sessionLoading={sessionLoading} sessionError={sessionError} retry={retry} previewMode={false} requestedTicketId={requestedTicketId} />;
}

function TechnicalSupportPreview({ requestedTicketId }: { requestedTicketId: string | null }) {
  const router = useRouter();
  const user = useDevelopmentSessionUser();
  const [verifiedRole, setVerifiedRole] = useState<"admin" | "customer" | "unavailable">("unavailable");
  useEffect(() => {
    let active = true;
    void verifyDevelopmentSessionUser().then((valid) => {
      if (!active) return;
      const verifiedUser = valid ? readDevelopmentSessionUser() : null;
      if (verifiedUser?.role === "admin") {
        setVerifiedRole("admin");
      } else if (verifiedUser?.role === "customer") {
        setVerifiedRole("customer");
        router.replace("/maintenance.html");
      } else {
        router.replace("/login.html");
      }
    }).catch(() => {
      if (active) router.replace("/login.html");
    });
    return () => { active = false; };
  }, [router]);
  if (verifiedRole !== "admin" || user?.role !== "admin") return null;
  return <TechnicalSupportContent user={user} sessionLoading={false} sessionError="" retry={() => {}} previewMode requestedTicketId={requestedTicketId} />;
}

function TechnicalSupportContent({ user, sessionLoading, sessionError, retry, previewMode, requestedTicketId }: { user: SessionUser | null; sessionLoading: boolean; sessionError: string; retry: () => void; previewMode: boolean; requestedTicketId: string | null }) {
  const trainingRouter = useRouter();
  const adminAccess = user?.role === "admin";
  const [workspace, setWorkspace] = useState<WorkspaceResource>({ loading: true, result: null });
  const [dataRevision, setDataRevision] = useState(0);
  useEffect(() => {
    if (!adminAccess) return;
    const refresh = () => { if (document.visibilityState !== "hidden") setDataRevision(value => value + 1); };
    const timer = window.setInterval(refresh, 20000);
    window.addEventListener("focus", refresh);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, [adminAccess]);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(requestedTicketId);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"all" | TechnicalSupportStatus>("all");
  const [accountId, setAccountId] = useState("all");
  const [openFilter, setOpenFilter] = useState<"status" | "account" | null>(null);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [creationToast, setCreationToast] = useState<{ customerName: string; ticketReference: string } | null>(null);
  // EDIT BY NADA: Tabs are isolated per ticket; opening a tab never invokes an action.
  const [workflowTabs, setWorkflowTabs] = useState<Record<string, WorkflowViewStep>>({});
  // EDIT BY NADA: Opening a ticket from its notification clears only that ticket's unread marker.
  const { markTicketRead, markAdminTicketRead, notifyAdminTicketCreated, isTicketUnread } = useTicketNotifications();
  useEffect(() => {
    if (!creationToast) return;
    const timeout = window.setTimeout(() => setCreationToast(null), 6000);
    return () => window.clearTimeout(timeout);
  }, [creationToast]);

  useEffect(() => {
    if (!adminAccess && !previewMode) return;
    let active = true;
    void technicalSupportAdapter.loadWorkspace().then(
      (result) => { if (active) { setWorkspace({ loading: false, result }); setSelectedTicketId((current) => result.data.tickets.some((ticket) => ticket.id === current) ? current : requestedTicketId ?? result.data.tickets[0]?.id ?? null); } },
      (cause: unknown) => { if (active) setWorkspace({ loading: false, result: { state: "error", data: { tickets: [], accounts: [], technicians: [] }, message: cause instanceof Error ? cause.message : "Technical Support information could not be loaded." } }); },
    );
    return () => { active = false; };
  }, [adminAccess, dataRevision, previewMode, requestedTicketId]);

  const data = workspace.result?.data;
  const tickets = useMemo(() => (data?.tickets ?? []).filter((ticket) => {
    const query = search.trim().toLowerCase();
    const searchable = [ticket.ticketNumber, ticket.account.name, ticket.account.customerName, ticket.description, ...ticket.units.map((unit) => `${unit.name} ${unit.identifier ?? ""}`)].filter(Boolean).join(" ").toLowerCase();
    const created = new Date(ticket.createdAt).getTime();
    const from = dateFrom ? new Date(`${dateFrom}T00:00:00`).getTime() : Number.NEGATIVE_INFINITY;
    const to = dateTo ? new Date(`${dateTo}T23:59:59.999`).getTime() : Number.POSITIVE_INFINITY;
    return (!query || searchable.includes(query)) && (status === "all" || ticket.status === status) && (accountId === "all" || ticket.account.id === accountId) && created >= from && created <= to;
  }), [accountId, data?.tickets, dateFrom, dateTo, search, status]);

  const selectedTicket = tickets.find((ticket) => ticket.id === selectedTicketId) ?? (requestedTicketId ? null : tickets[0] ?? null);
  useEffect(() => {
    if (requestedTicketId && selectedTicket?.id === requestedTicketId) {
      markTicketRead(requestedTicketId);
      markAdminTicketRead(requestedTicketId);
    }
  }, [markAdminTicketRead, markTicketRead, requestedTicketId, selectedTicket?.id]);
  const handleAdminTicketCreated = (ticket: { ticketId: string; ticketReference: string; ticketNumber: string; ticketTitle: string; createdAt: string; accountName: string; customerName: string; customerUserId: string }) => {
    notifyAdminTicketCreated({ ...ticket });
    setCreationToast({ customerName: ticket.customerName, ticketReference: ticket.ticketReference });
  };
  const resetFilters = () => { setSearch(""); setStatus("all"); setAccountId("all"); setDateFrom(""); setDateTo(""); };
  // EDIT BY NADA: Revalidation must not clear the resource, because clearing it unmounted the workbench and reset the page visually.
  const retryWorkspace = () => { setDataRevision((revision) => revision + 1); };
  useEffect(() => {
    if (!previewMode) return;
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") {
        setDataRevision((revision) => revision + 1);
      }
    };
    window.addEventListener("focus", refreshWhenVisible);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      window.removeEventListener("focus", refreshWhenVisible);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [previewMode]);
  const busy = !previewMode && (sessionLoading || Boolean(adminAccess && workspace.loading));
  const accessMessage = sessionError || (user ? "The internal Technical Support workspace currently follows the existing administrator role." : "A confirmed administrator session is required for this internal workspace.");
  const integrationState = workspace.loading ? "loading" : workspace.result?.state ?? "error";
  const integrationLabel = integrationState === "loading" ? "Checking integration" : integrationState === "ready" ? "Integration ready" : integrationState === "empty" ? "Connected · no tickets" : integrationState === "error" ? "Integration error" : "Integration unavailable";

  const content = <>
    {creationToast ? <aside className="ts-admin-create-toast" role="status" aria-live="polite"><span className="ts-admin-create-toast__indicator" aria-hidden="true">✓</span><div><strong>Ticket created successfully!</strong><span>Ticket {creationToast.ticketReference} was created successfully for {creationToast.customerName}.</span></div><button type="button" aria-label="Dismiss success notification" onClick={() => setCreationToast(null)}>×</button></aside> : null}
    {!previewMode && !sessionLoading && !adminAccess ? <section className="ts-feedback" role="alert"><ObserverIcon name="wifi-off" /><div><strong>Technical Support access is unavailable.</strong><span>{accessMessage}</span></div><button type="button" onClick={retry}>Retry access</button></section> : null}
    {(adminAccess || previewMode) ? <>
      <section className="ts-intro" aria-labelledby="ts-dashboard-title">
        <div><p>INTERNAL OPERATIONS</p><h2 id="ts-dashboard-title">Tickets dashboard</h2><span>{previewMode ? "Synthetic tickets use Development-only local data. No external messages are sent." : "Work with approved customer records through the internal Technical Support workflow."}</span></div>
        {workspace.result?.source !== "development-json" ? <span className={`ts-integration-state ts-integration-state--${integrationState}`}><ObserverIcon name={workspace.loading ? "activity" : integrationState === "ready" ? "clipboard-check" : integrationState === "empty" ? "clipboard-list" : "wifi-off"} />{integrationLabel}</span> : null}
      </section>
      {process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_OBSERVER_TRAINING_WORKSPACE === "true" && adminAccess && workspace.result?.source === "development-json" ? <TrainingTools onCreated={id => { retryWorkspace(); trainingRouter.push(`/technical-support.html?ticket=${encodeURIComponent(id)}`); }} /> : null}
      {adminAccess && data?.adminTicketCreation ? <AdminCreateTicketWizard customers={data.adminTicketCreation.customers} units={data.adminTicketCreation.units} onCreate={async (request) => { const result = await technicalSupportAdapter.createAdminOnBehalfTicket(request); if (result.state === "ready") retryWorkspace(); return { ...result, ticketReference: result.data?.ticketNumber, ticket: result.data ? { id: result.data.id, title: result.data.title, createdAt: result.data.createdAt, accountName: result.data.account.name } : undefined }; }} onCreated={handleAdminTicketCreated} /> : null}

      <section className="ts-filters" aria-label="Technical Support ticket filters">
        <label className="ts-search"><span>Search tickets</span><div><ObserverIcon name="eye" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Ticket, account, unit or problem…" /></div></label>
        <FilterDropdown
          id="status"
          label="Status"
          value={status}
          options={[{ value: "all", label: "All statuses" }, ...Object.entries(statusLabels).map(([value, label]) => ({ value, label }))]}
          open={openFilter === "status"}
          onToggle={() => setOpenFilter((current) => current === "status" ? null : "status")}
          onClose={() => setOpenFilter(null)}
          onChange={(value) => setStatus(value as "all" | TechnicalSupportStatus)}
        />
        <FilterDropdown
          id="account"
          label="Account"
          value={accountId}
          options={[{ value: "all", label: "All accounts" }, ...(data?.accounts ?? []).map((account) => ({ value: account.id, label: account.name }))]}
          open={openFilter === "account"}
          onToggle={() => setOpenFilter((current) => current === "account" ? null : "account")}
          onClose={() => setOpenFilter(null)}
          onChange={setAccountId}
        />
        <label><span>From</span><input type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} /></label>
        <label><span>To</span><input type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} /></label>
        <button type="button" onClick={resetFilters}><ObserverIcon name="arrow-left" />Reset</button>
      </section>

      <section className="ts-workspace">
        <section className="ts-ticket-directory" aria-labelledby="ts-ticket-list-title">
          <header><div><p>QUEUE</p><h2 id="ts-ticket-list-title">Support tickets</h2></div><span>{workspace.loading ? "Loading…" : workspace.result?.state === "ready" || workspace.result?.state === "empty" ? `${tickets.length} tickets` : "Unavailable"}</span></header>
          <TicketList resource={workspace} tickets={tickets} selectedId={selectedTicket?.id} isUnread={isTicketUnread} onSelect={(ticket) => { setSelectedTicketId(ticket.id); markTicketRead(ticket.id); }} resetFilters={resetFilters} onRetry={retryWorkspace} />
        </section>
        <section className="ts-ticket-workbench" aria-label="Ticket details workspace">
          {selectedTicket ? <TicketWorkbench key={selectedTicket.id} ticket={selectedTicket} technicians={data?.technicians ?? []} employees={data?.supportEmployees ?? []} onTicketUpdated={retryWorkspace} activeWorkflowTab={workflowTabs[selectedTicket.id]} onWorkflowTabChange={(step) => setWorkflowTabs((current) => ({ ...current, [selectedTicket.id]: step }))} /> : previewMode ? <PreviewTicketWorkbench /> : <div className="ts-ticket-placeholder"><ObserverIcon name="clipboard-list" /><strong>No ticket selected</strong><span>Select a real ticket from the queue to view its details and prepare internal actions.</span></div>}
        </section>
      </section>
      <div id="engineer-review-slot">
        <Suspense fallback={<EngineerReviewLoading />}>
          <EngineerReviewWorkspace refreshKey={dataRevision} onTicketStatusChange={() => setDataRevision(current => current + 1)} />
        </Suspense>
      </div>
    </> : null}
  </>;

  if (previewMode) return <TechnicalSupportPreviewLayout>{content}</TechnicalSupportPreviewLayout>;
  return   <OperationalLayout
    className="technical-support-app"
    activePath="/technical-support.html"
    user={user}
    onRetry={retry}
    busy={busy}
    title="Technical Support"
    headerIcon={<ObserverIcon name="wrench" />}
    subtitle="Review customer tickets, prepare support actions and coordinate approved onsite work."
    additionalStyles={<link rel="stylesheet" href="/observer-assets/technical-support.css?v=workflow-training-2" />}
  >{content}</OperationalLayout>;
}

function EngineerReviewLoading() {
  return <section className="engineer-review engineer-review--loading" aria-labelledby="engineer-review-loading-title" aria-busy="true">
    <header className="engineer-review__header">
      <div>
        <p>UNIT-BY-UNIT QUALITY GATE</p>
        <h2 id="engineer-review-loading-title">Engineer Review</h2>
        <span>Each repaired unit is reviewed independently. A ticket remains open until every required unit is Approved.</span>
      </div>
    </header>
    <div className="engineer-review__state" role="status">Loading Engineer Review…</div>
  </section>;
}
// EDIT BY NADA: Use a keyboard-operable Observer-styled listbox for the Technical Support filters.
function FilterDropdown({ id, label, value, options, open, onToggle, onClose, onChange }: {
  id: string;
  label: string;
  value: string;
  options: { value: string; label: string }[];
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  onChange: (value: string) => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const selectedIndex = Math.max(0, options.findIndex((option) => option.value === value));
  const [activeIndex, setActiveIndex] = useState(selectedIndex);
  const [dropUp, setDropUp] = useState(false);
  const [menuMaxHeight, setMenuMaxHeight] = useState<number>();
  const listboxId = `technical-support-${id}-options`;

  useEffect(() => {
    if (!open) return;
    const updatePlacement = () => {
      const bounds = triggerRef.current?.getBoundingClientRect();
      if (!bounds) return;
      const menuHeight = menuRef.current?.getBoundingClientRect().height ?? Math.min(260, options.length * 42 + 12);
      const availableAbove = Math.max(0, bounds.top - 10);
      const availableBelow = Math.max(0, window.innerHeight - bounds.bottom - 10);
      const shouldDropUp = availableBelow < menuHeight && availableAbove > availableBelow;
      setDropUp(shouldDropUp);
      setMenuMaxHeight(Math.max(1, Math.min(260, window.innerHeight * 0.42, shouldDropUp ? availableAbove : availableBelow)));
    };
    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) onClose();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        triggerRef.current?.focus();
      }
    };
    updatePlacement();
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", updatePlacement);
    window.addEventListener("scroll", updatePlacement, true);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", updatePlacement);
      window.removeEventListener("scroll", updatePlacement, true);
    };
  }, [onClose, open, options.length]);

  useEffect(() => {
    if (open) optionRefs.current[activeIndex]?.focus();
  }, [activeIndex, open]);

  const focusOption = (index: number) => {
    const nextIndex = (index + options.length) % options.length;
    setActiveIndex(nextIndex);
    optionRefs.current[nextIndex]?.focus();
  };
  const choose = (index: number) => {
    const option = options[index];
    if (!option) return;
    onChange(option.value);
    onClose();
    triggerRef.current?.focus();
  };

  return <label className={`ts-filter-dropdown${open ? " is-open" : ""}`}>
    <span>{label}</span>
    <div
      className={`ts-filter-dropdown__control${open ? " is-open" : ""}`}
      ref={rootRef}
      onBlur={(event) => {
        if (!(event.relatedTarget instanceof Node) || !rootRef.current?.contains(event.relatedTarget)) onClose();
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        className="ts-filter-dropdown__trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        onClick={() => {
          if (!open) setActiveIndex(selectedIndex);
          onToggle();
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            if (!open) {
              setActiveIndex(selectedIndex);
              onToggle();
            } else {
              focusOption(activeIndex + (event.key === "ArrowDown" ? 1 : -1));
            }
          } else if (event.key === "Home" || event.key === "End") {
            event.preventDefault();
            setActiveIndex(event.key === "Home" ? 0 : options.length - 1);
            if (!open) onToggle();
          }
        }}
      >
        <span>{options[selectedIndex]?.label ?? options[0]?.label}</span>
        <ObserverIcon name="chevron-right" />
      </button>
      {open ? <div ref={menuRef} id={listboxId} className={`ts-filter-dropdown__menu${dropUp ? " is-drop-up" : ""}`} style={{ maxHeight: menuMaxHeight ? `${menuMaxHeight}px` : undefined }} role="listbox" aria-label={label} onKeyDown={(event) => {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          focusOption(activeIndex + (event.key === "ArrowDown" ? 1 : -1));
        } else if (event.key === "Home" || event.key === "End") {
          event.preventDefault();
          focusOption(event.key === "Home" ? 0 : options.length - 1);
        } else if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          choose(activeIndex);
        }
      }}>
        {options.map((option, index) => <button
          ref={(element) => { optionRefs.current[index] = element; }}
          id={`${listboxId}-${index}`}
          key={option.value}
          type="button"
          role="option"
          aria-selected={option.value === value}
          tabIndex={activeIndex === index ? 0 : -1}
          className={`ts-filter-dropdown__option${option.value === value ? " is-selected" : ""}`}
          onClick={() => choose(index)}
        >
          <span>{option.label}</span>
          {option.value === value ? <span className="ts-filter-dropdown__check" aria-hidden="true">✓</span> : null}
        </button>)}
      </div> : null}
    </div>
  </label>;
}

// EDIT BY NADA: Preview uses the shared site shell without creating a session or exposing session-only actions.
function TechnicalSupportPreviewLayout({ children }: { children: ReactNode }) {
  return <OperationalLayout
    activePath="/technical-support.html"
    className="technical-support-app technical-support-preview"
    user={null}
    onRetry={() => undefined}
    busy={false}
    showAccessRetry={false}
    showLogout={false}
    title="Technical Support"
    headerIcon={<ObserverIcon name="wrench" />}
    subtitle="Review customer tickets, prepare support actions and coordinate approved onsite work."
    additionalStyles={<link rel="stylesheet" href="/observer-assets/technical-support.css?v=workflow-training-2" />}
  >{children}</OperationalLayout>;
}

// EDIT BY NADA: Empty detail structure lets the independent frontend preview exercise all approved support panels without ticket records.
function PreviewTicketWorkbench() {
  const unavailable = "Unavailable until the approved Technical Support integration is connected.";
  return <>
    <section className="ts-ticket-detail">
      <header><div><small>Ticket details</small><h2>Customer and account</h2><span>{unavailable}</span></div><span className="ts-status">Unavailable</span></header>
      <dl>{["Ticket number","Customer","Account","Submission date","Current status","Current owner"].map((label) => <div key={label}><dt>{label}</dt><dd>{unavailable}</dd></div>)}</dl>
      <div className="ts-description"><span>Problem description</span><p>{unavailable}</p></div>
      <section className="ts-submitted-units" aria-labelledby="ts-preview-units-title"><h3 id="ts-preview-units-title">Submitted units and offline duration</h3><p className="ts-preview-empty">{unavailable}</p></section>
      <div className="ts-history-grid"><ActivityTimeline title="Customer-visible updates" activities={[]} /><ActivityTimeline title="Internal support history" activities={[]} /></div>
    </section>
    <PreviewActionCenter />
  </>;
}

// EDIT BY NADA: Local form previews validate browser inputs and compose drafts only; they never call the action adapter.
function PreviewActionCenter() {
  const [view, setView] = useState<ActionView>("note");
  const [message, setMessage] = useState("");
  const [resetKey, setResetKey] = useState(0);
  const switchView = (next: ActionView) => { setView(next); setMessage(""); setResetKey((key) => key + 1); };
  const cancelDraft = () => { setMessage(""); setResetKey((key) => key + 1); };
  return <section className="ts-actions" aria-labelledby="ts-preview-actions-title">
    <header><div><p>ACTION CENTER · PREVIEW ONLY</p><h2 id="ts-preview-actions-title">Technical Support actions</h2></div><button type="button" disabled title="Ownership requires a real ticket and connected integration">Take ownership</button></header>
    <nav aria-label="Technical Support action type">
      <button type="button" className={view === "note" ? "is-active" : undefined} onClick={() => switchView("note")}>Support action</button>
      <button type="button" className={view === "sms" ? "is-active" : undefined} onClick={() => switchView("sms")}>Prepare SMS</button>
      <button type="button" className={view === "troubleshooting" ? "is-active" : undefined} onClick={() => switchView("troubleshooting")}>Troubleshooting</button>
      <button type="button" className={view === "onsite" ? "is-active" : undefined} onClick={() => switchView("onsite")}>Onsite request</button>
    </nav>
    {view === "note" ? <PreviewSupportNote key={resetKey} onUnavailable={setMessage} /> : null}
    {view === "sms" ? <PreviewSmsPreparation key={resetKey} onDraft={setMessage} /> : null}
    {view === "troubleshooting" ? <PreviewTroubleshooting key={resetKey} onUnavailable={setMessage} /> : null}
    {view === "onsite" ? <PreviewOnsiteAssignment key={resetKey} onUnavailable={setMessage} /> : null}
    <button className="ts-preview-cancel" type="button" onClick={cancelDraft}>Cancel / reset draft</button>
    {message ? <p className="ts-action-message" role="status"><ObserverIcon name="wifi-off" />{message}</p> : null}
  </section>;
}

function PreviewSupportNote({ onUnavailable }: { onUnavailable: (message: string) => void }) {
  const [note, setNote] = useState("");
  const [customerVisible, setCustomerVisible] = useState(false);
  return <form className="ts-action-form" onSubmit={(event) => { event.preventDefault(); onUnavailable("Not saved: a real ticket and approved integration are required."); }}>
    <label className="ts-wide"><span>Support action</span><textarea required value={note} onChange={(event) => setNote(event.target.value)} placeholder="Record the real diagnostic or support action…" /></label>
    <label className="ts-checkbox"><input type="checkbox" checked={customerVisible} onChange={(event) => setCustomerVisible(event.target.checked)} />Make this update customer-visible</label>
    <button type="submit">Check support action</button>
  </form>;
}

function PreviewSmsPreparation({ onDraft }: { onDraft: (message: string) => void }) {
  const [sms, setSms] = useState("");
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  return <form className="ts-action-form" onSubmit={(event) => { event.preventDefault(); if (!sms.trim()) { setError("Enter SMS text to preview."); return; } setPreview(sms.trim()); setError(""); onDraft("Local SMS draft preview updated. No SMS was sent or saved."); }}>
    <fieldset className="ts-wide"><legend>Ticket units</legend><p className="ts-preview-empty">No real ticket units are available in frontend preview.</p></fieldset>
    <label className="ts-wide"><span>SMS draft</span><textarea required value={sms} onChange={(event) => setSms(event.target.value)} placeholder="Draft a message asking the customer to verify device connectivity…" /></label>
    <p className="ts-form-note"><ObserverIcon name="message-square" />Preview only. No SMS will be sent.</p>
    <button type="submit">Preview SMS draft</button>
    {error ? <p className="ts-preview-validation" role="alert">{error}</p> : null}
    {preview ? <div className="ts-sms-preview" aria-live="polite"><strong>SMS preview · not sent</strong><p>{preview}</p></div> : null}
  </form>;
}

function PreviewTroubleshooting({ onUnavailable }: { onUnavailable: (message: string) => void }) {
  const [result, setResult] = useState<RemoteTroubleshootingResult>("unresolved");
  const [notes, setNotes] = useState("");
  return <form className="ts-action-form" onSubmit={(event) => { event.preventDefault(); onUnavailable("Not recorded: a real ticket and approved integration are required."); }}>
    <label><span>Remote result</span><select value={result} onChange={(event) => setResult(event.target.value as RemoteTroubleshootingResult)}><option value="device_online">Device online</option><option value="still_offline">Still offline</option><option value="unresolved">Unresolved</option></select></label>
    <label className="ts-wide"><span>Troubleshooting notes</span><textarea required value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Record checks and observed results…" /></label>
    <button type="submit">Check troubleshooting record</button>
  </form>;
}

function PreviewOnsiteAssignment({ onUnavailable }: { onUnavailable: (message: string) => void }) {
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [location, setLocation] = useState("");
  const [mapUrl, setMapUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  return <form className="ts-action-form ts-onsite-form" onSubmit={(event) => {
    event.preventDefault();
    if (!date || !time || !location.trim()) { setError("Enter a visit date, time and customer location."); return; }
    setError("");
    onUnavailable("Not assigned: a real ticket, its original units and an approved technician are required.");
  }}>
    <label><span>Customer account</span><input readOnly value="" placeholder="Unavailable without ticket data" /></label>
    <fieldset className="ts-wide"><legend>Original ticket units</legend><p className="ts-preview-empty">No real ticket units are available to assign.</p></fieldset>
    <label><span>Observer technician</span><select value="" disabled><option value="">No approved technicians available</option></select></label>
    <label><span>Agreed visit date</span><input required type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
    <label><span>Agreed visit time</span><input required type="time" value={time} onChange={(event) => setTime(event.target.value)} /></label>
    <label><span>Customer location</span><input required value={location} onChange={(event) => setLocation(event.target.value)} /></label>
    <label className="ts-wide"><span>Google Maps link</span><input type="url" value={mapUrl} onChange={(event) => setMapUrl(event.target.value)} placeholder="Optional link supplied by the customer" /></label>
    <label className="ts-wide"><span>Assignment notes</span><textarea value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
    <button type="submit">Check onsite assignment</button>
    {error ? <p className="ts-preview-validation" role="alert">{error}</p> : null}
  </form>;
}

function TicketList({ resource, tickets, selectedId, isUnread, onSelect, resetFilters, onRetry }: { resource: WorkspaceResource; tickets: InternalTechnicalSupportTicket[]; selectedId?: string; isUnread: (ticketId: string) => boolean; onSelect: (ticket: InternalTechnicalSupportTicket) => void; resetFilters: () => void; onRetry: () => void }) {
  if (resource.loading) return <div className="ts-list-state" role="status"><ObserverIcon name="activity" /><strong>Loading support tickets…</strong></div>;
  if (resource.result?.state === "error") return <div className="ts-list-state ts-list-state--error" role="alert"><ObserverIcon name="wifi-off" /><strong>Tickets could not be loaded.</strong><span>{resource.result.message}</span><button type="button" onClick={onRetry}>Retry loading tickets</button></div>;
  if (resource.result?.state === "integration_unavailable") return <div className="ts-list-state ts-list-state--unavailable" role="status"><ObserverIcon name="wifi-off" /><strong>Integration unavailable</strong><span>{resource.result.message}</span></div>;
  if (resource.result?.state === "empty" || (resource.result?.state === "ready" && !resource.result.data.tickets.length)) return <div className="ts-list-state" role="status"><ObserverIcon name="clipboard-list" /><strong>No support tickets</strong><span>{resource.result.source === "development-json" ? "No support tickets have been saved to the local JSON queue." : "The connected source returned an empty ticket queue."}</span></div>;
  if (!tickets.length) return <div className="ts-list-state"><ObserverIcon name="eye" /><strong>No tickets match these filters.</strong><button type="button" onClick={resetFilters}>Clear filters</button></div>;
  return <div className="ts-ticket-list">{tickets.map((ticket) => {
    // Notification read state highlights the card; its single badge always shows the current ticket status.
    const hasNewNotification = isUnread(ticket.id);
    return <button type="button" key={ticket.id} data-ticket-id={ticket.id} className={`${selectedId === ticket.id ? "is-selected" : ""}${hasNewNotification ? " is-unread" : ""}`.trim()} onClick={() => onSelect(ticket)}>
      <div><small>{ticket.ticketNumber}</small><span>{ticket.status === "new" ? <em className="ts-ticket-new">NEW</em> : <span className={`ts-status ts-status--${ticket.status}`}>{statusLabels[ticket.status]}</span>}</span></div>
      <strong>{ticket.account.name}</strong><p>{ticket.title ?? ticket.description}</p><footer><span>{ticket.units.length} unit{ticket.units.length === 1 ? "" : "s"}</span><time>{formatDate(ticket.createdAt)}</time></footer>
    </button>;
  })}</div>;
}

function TicketWorkbench({ ticket, technicians, employees, onTicketUpdated, activeWorkflowTab, onWorkflowTabChange }: { ticket: InternalTechnicalSupportTicket; technicians: TechnicianReference[]; employees: TechnicianReference[]; onTicketUpdated: () => void; activeWorkflowTab?: WorkflowViewStep; onWorkflowTabChange: (step: WorkflowViewStep) => void }) {
  return <>
    <section className="ts-ticket-detail">
      <header><div><small>{ticket.ticketNumber}</small><h2>{ticket.account.name}</h2><span>{ticket.account.customerName ?? "Customer name not provided"} · {ticket.account.name}</span></div><span className={`ts-status ts-status--${ticket.status}`}>{statusLabels[ticket.status]}</span></header>
      <dl><div><dt>Submitted</dt><dd>{formatDate(ticket.createdAt)}</dd></div><div><dt>Priority</dt><dd>{ticket.priority ?? "Not provided"}</dd></div><div><dt>Current owner</dt><dd>{ticket.owner?.displayName ?? "Not assigned"}</dd></div><div><dt>Status</dt><dd>{statusLabels[ticket.status]}</dd></div>{ticket.createdByAdminName ? <div><dt>Created on behalf</dt><dd>{ticket.createdByAdminName} for {ticket.createdOnBehalfOfName ?? ticket.account.name}</dd></div> : null}</dl>
      <div className="ts-description"><span>Problem title</span><p>{ticket.title ?? ticket.description}</p></div>
      <section className="ts-submitted-units" aria-labelledby="ts-units-title"><h3 id="ts-units-title">Submitted units</h3>{ticket.units.map((unit) => <article key={unit.id}><ObserverIcon name="truck" /><div><strong>{unit.name}</strong><span>Unit ID: {unit.id} · Device ID: {unit.identifier ?? "Not provided"}</span></div><em>{unit.offlineDurationHours}h offline</em></article>)}</section>
    </section>
    {ticket.simulation ? <p className="ts-simulation-banner">SIMULATION TICKET ? device states and delivery outcomes are simulated.</p> : null}
    <TicketSimulationPanel ticket={ticket} onUpdated={onTicketUpdated} />
    <TicketManagementPanel ticket={ticket} technicians={technicians} employees={employees} onUpdated={onTicketUpdated} />
    <TicketWorkflow ticket={ticket} technicians={technicians} onTicketUpdated={onTicketUpdated} activeTab={activeWorkflowTab} onTabChange={onWorkflowTabChange} />
    <section className="ts-ticket-detail">
      <section className="ts-ticket-onsite" aria-labelledby="ts-ticket-onsite-title">
        <h3 id="ts-ticket-onsite-title">Onsite Maintenance</h3>
        {ticketVisits(ticket).length ? <TicketVisitsSummary ticket={ticket} /> : ticket.onsite ? <dl>
          <div><dt>Original ticket units</dt><dd>{ticket.units.map((unit) => `${unit.id} · ${unit.identifier ?? "Device ID unavailable"}`).join("; ")}</dd></div>
          <div><dt>Assigned Observer Technician</dt><dd>{ticket.onsite.technician?.displayName ?? "Not assigned"}</dd></div>
          <div><dt>Agreed date and time</dt><dd>{formatDate(ticket.onsite.visitAt)}</dd></div>
          <div><dt>Customer location</dt><dd>{ticket.onsite.locationLabel ?? "Not provided"}</dd></div>
          {ticket.onsite.mapUrl ? <div><dt>Google Maps</dt><dd><a href={ticket.onsite.mapUrl} target="_blank" rel="noreferrer">Open location</a></dd></div> : null}
        </dl> : <p>No onsite visit has been scheduled.</p>}
        <TicketRepairPanel ticket={ticket} onUpdated={onTicketUpdated} />
      </section>
      <div className="ts-history-grid"><ActivityTimeline title="Customer-visible updates" activities={ticket.activity.filter((item) => item.visibility === "customer" || item.customerVisible)} /><ActivityTimeline title="Internal support history" activities={ticket.internalActions} /></div>
    </section>
  </>;
}

function ActivityTimeline({ title, activities }: { title: string; activities: InternalTechnicalSupportTicket["activity"] }) {
  return <section className="ts-timeline"><h3>{title}</h3>{activities.length ? activities.map((activity) => <article key={activity.id}><span><ObserverIcon name="clipboard-check" /></span><div><strong>{activity.message ?? (activity.status ? statusLabels[activity.status] : "Support update")}</strong><small>{activity.actorName ? `${activity.actorName} · ` : ""}{formatDate(activity.occurredAt)}</small></div></article>) : <p>No updates are available.</p>}</section>;
}

// EDIT BY NADA: The Technical Support workflow saves only Development records through the existing ticket route and labels unavailable delivery as Pending Integration.
function TicketWorkflow({ ticket, technicians, onTicketUpdated, activeTab, onTabChange }: { ticket: InternalTechnicalSupportTicket; technicians: TechnicianReference[]; onTicketUpdated: () => void; activeTab?: WorkflowViewStep; onTabChange: (step: WorkflowViewStep) => void }) {
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState("");
  const [checkProgress, setCheckProgress] = useState<{ completed: number; total: number } | null>(null);
  const initialCheckInFlight = useRef(false);
  const [technicianProgress, setTechnicianProgress] = useState<{ completed: number; total: number } | null>(null);
  const technicianRequestInFlight = useRef(false);
  const recoveryInFlight = useRef(false);
  const ticketFinished = ticket.status === "resolved";
  const recoveryConfirmed = canFinishRecoveredTicket({ ...ticket, ownerId: ticket.owner?.id ?? null });
  const onlineUnitCount = ticket.units.filter(unit => ticket.unitWorkflow?.some(item => item.unitId === unit.id && item.refreshResult === "online")).length;
  const progress = ticketProgress(ticket);
  const [editingConfirmation, setEditingConfirmation] = useState(false);
  const sessionUser = useDevelopmentSessionUser();
  const ownedByCurrentUser = ticket.owner?.id === sessionUser?.id;
  const workflow = (unitId: string) => ticket.unitWorkflow?.find((item) => item.unitId === unitId);
  const pendingCheckUnits = ticket.units.filter(unit => (!workflow(unit.id)?.refreshResult || workflow(unit.id)?.refreshResult === "unavailable"));
  // EDIT BY NADA: The client mirrors the server's owner gate; the API remains authoritative for every workflow mutation.
  const ownershipComplete = ticket.status !== "new" && Boolean(ticket.owner?.id);
  const checksRecorded = ownershipComplete && progress.checksComplete;
  const offlineUnits = ticket.units.filter((unit) => workflow(unit.id)?.refreshResult === "offline");
  // EDIT BY NADA: An onsite assessment is a documented Technical Support decision, never a substitute customer response.
  const responsesRecorded = checksRecorded && progress.confirmationsComplete;
  const pendingConfirmation = offlineUnits.some(unit => { const item = workflow(unit.id); return !item?.technicianRequest && !item?.customerResponse && !item?.waitingForCustomerAt && !item?.supportEscalationAt; });
  const step4State = getStep4State(
    ownershipComplete && checksRecorded,
    ticket.units.filter(unit => workflow(unit.id)?.refreshResult === "offline" || workflow(unit.id)?.technicianRequest).map((unit) => ({ ...unit, ...workflow(unit.id) })),
  );
  const technicianUnits = step4State.technicianUnits;
  const technicianComplete = step4State.status === "completed";
  const selectedTab = activeTab ?? (!ownershipComplete ? "ownership" : "initial_check");
  // EDIT BY NADA: Step 3 requires a completed refresh and unresolved offline units; each save remains subject to server validation.
  const step3ExecutionEligible = !ticketFinished && ownershipComplete && ownedByCurrentUser && checksRecorded && offlineUnits.some(unit => !workflow(unit.id)?.technicianRequest);
  // EDIT BY NADA: Step 4 eligibility mirrors existing server rules independently for each affected unit.
  const step4ExecutionEligible = step4State.status === "active" && !ticketFinished && ownedByCurrentUser;
  const step3ExecutionMessage = !ownershipComplete
    ? "Take Ownership before customer confirmation can be recorded."
    : !checksRecorded
      ? "Complete Step 2 unit refreshes before recording customer responses."
      : !offlineUnits.length
          ? "No offline units require customer confirmation."
          : "Customer confirmation is complete. Select Next to continue to Send to Technician.";
  const step4Prerequisite = !ownershipComplete ? "Take Ownership before assigning a technician." : !checksRecorded ? "Complete the Unit Initial Check & Refresh for every affected unit before technician assignment can be considered." : !responsesRecorded ? "Record a confirmed problem for the units being assigned. Waiting units can be followed up separately." : !technicianUnits.length ? "No customer-reported technical problem or Technical Support onsite assessment requires a technician." : "A technician request is already saved for every eligible unit.";
  const run = async (operation: Promise<TicketDataResult<null>>, advanceTo?: WorkflowViewStep) => { setBusy(true); setMessage(""); try { const result = await operation; setMessage(result.message ?? "The action was not saved."); if (result.state === "ready") { if (advanceTo) onTabChange(advanceTo); onTicketUpdated(); } } catch (error) { setMessage(error instanceof Error ? error.message : "This action could not be completed."); } finally { setBusy(false); } };
  // EDIT BY NADA: A single actual conversation may cover selected offline units, while each server record stays tied to its own unit ID.
  // EDIT BY NADA: Confirm saves only the explicitly entered evidence and never navigates or reloads.
  const saveCustomerConfirmationGroup = async (details: ConfirmationDetails) => {
    if (busy || !step3ExecutionEligible) return;
    setBusy(true); setMessage("");
    try {
      const result = await technicalSupportAdapter.updateUnitWorkflow({ action: "record_group_confirmation", ticketId: ticket.id, ...details });
      if (result.state !== "ready") throw new Error(result.message ?? "Customer confirmation could not be saved.");
      setMessage(result.message ?? "Customer confirmation saved."); setEditingConfirmation(false); onTicketUpdated();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Confirmation could not be saved."); }
    finally { setBusy(false); }
  };
  const sendMessageAndRefresh = async (unitIds: string[]) => {
    if (busy || initialCheckInFlight.current || !ownershipComplete || !unitIds.length) return;
    initialCheckInFlight.current = true;
    setBusy(true); setMessage("");
    try {
      const result = await runInitialUnitChecks(ticket, unitIds, request => technicalSupportAdapter.updateUnitWorkflow(request), (completed, total) => setCheckProgress({ completed, total }));
      const summary = `${result.completed.length} unit${result.completed.length === 1 ? "" : "s"} checked and refreshed. No external messages were sent.`;
      setMessage(result.failed.length ? `${summary} ${result.failed.length} failed: ${result.failed.map(unit => `${unit.unitName}: ${unit.message}`).join("; ")} Retry the remaining units.` : summary);
      if (!result.failed.length && pendingCheckUnits.every(unit => result.completed.includes(unit.id))) onTabChange("customer_confirmation");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The unit checks could not be completed.");
    } finally {
      onTicketUpdated();
      setCheckProgress(null); setBusy(false); initialCheckInFlight.current = false;
    }
  };
  const saveTechnicianRequestGroup = async (details: TechnicianRequestDetails) => {
    if (busy || technicianRequestInFlight.current || !step4ExecutionEligible || !pendingTechnicianUnits(ticket).length) return;
    technicianRequestInFlight.current = true;
    setBusy(true); setMessage("");
    try {
      const result = await saveGroupTechnicianRequest(ticket, details, request => technicalSupportAdapter.updateUnitWorkflow(request), (completed, total) => setTechnicianProgress({ completed, total }));
      const summary = `Technician request saved for ${result.completed.length} unit${result.completed.length === 1 ? "" : "s"}.`;
      setMessage(result.failed.length ? `${summary} ${result.failed.length} failed: ${result.failed.map(unit => `${unit.unitName}: ${unit.message}`).join("; ")} Retry to save the remaining units.` : `${summary} Technician notification remains Pending Integration.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The technician requests could not be saved.");
    } finally {
      onTicketUpdated();
      setTechnicianProgress(null); setBusy(false); technicianRequestInFlight.current = false;
    }
  };
  const updateRecovery = async (action: "refresh_recovery_status" | "finish_recovered_ticket" | "close_no_fault") => {
    if (busy || !ownedByCurrentUser || recoveryInFlight.current || ticketFinished || (action === "finish_recovered_ticket" && !recoveryConfirmed)) return;
    recoveryInFlight.current = true;
    setBusy(true); setMessage("");
    try {
      const result = await technicalSupportAdapter.updateUnitWorkflow({ action, ticketId: ticket.id });
      setMessage(result.message ?? "Recovery status could not be updated.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Recovery status could not be updated."); }
    finally { onTicketUpdated(); setBusy(false); recoveryInFlight.current = false; }
  };
  // EDIT BY NADA: The browser asks for explicit confirmation; the Development route independently enforces the ticket and admin scope.
  const resetTestWorkflow = () => { if (ticket.id !== "SYN-TICKET-900" || !window.confirm("Reset this test workflow? Its test workflow history and test assignments will be removed.")) return; void run(technicalSupportAdapter.updateUnitWorkflow({ action: "reset_test_workflow", ticketId: ticket.id }), "ownership"); };
  const tabState = (step: WorkflowViewStep, complete: boolean, eligible = true) => complete ? "Completed" : selectedTab === step ? eligible ? "Active" : "Blocked" : "Not Started";
  const reviewMode = ticketFinished || (selectedTab === "initial_check" && !ownershipComplete) || (selectedTab === "customer_confirmation" && !step3ExecutionEligible) || (selectedTab === "send_to_technician" && !step4ExecutionEligible);
  const reviewMessage = !ownershipComplete ? "Take Ownership is required before workflow actions can be used." : "Complete the required workflow evidence before this action can be used.";
  // EDIT BY NADA: Next changes only the local workflow tab and is blocked when server prerequisites are incomplete.
  const nextStep = (): WorkflowViewStep => selectedTab === "ownership" ? "initial_check" : selectedTab === "initial_check" ? "customer_confirmation" : selectedTab === "customer_confirmation" ? "send_to_technician" : "send_to_technician";
  const canNext = !ticketFinished && (selectedTab === "ownership" ? ownershipComplete : selectedTab === "initial_check" ? checksRecorded : selectedTab === "customer_confirmation" ? (responsesRecorded || progress.assignable > 0) && !recoveryConfirmed && !progress.noFault : technicianComplete);
  return <section className="ts-actions ts-ticket-workflow" aria-labelledby="ts-actions-title">
    <header><div><p>STEP-BY-STEP WORKFLOW</p><h2 id="ts-actions-title">Ticket handling</h2></div>{ticket.id === "SYN-TICKET-900" && sessionUser?.email === "admin@gmail.com" ? <button type="button" className="ts-workflow-reset" disabled={busy} onClick={resetTestWorkflow}>Reset Test Workflow</button> : null}</header>
    <div className="ts-workflow-tabs" role="tablist" aria-label="Ticket handling workflow tabs">
      {(["ownership", "initial_check", "customer_confirmation", "send_to_technician"] as WorkflowViewStep[]).map((step, index) => { const label: Record<WorkflowViewStep, string> = { ownership: "Take Ownership", initial_check: "Unit Initial Check & Refresh", customer_confirmation: "Customer Confirmation", send_to_technician: "Send to Technician" }; const complete = step === "ownership" ? ownershipComplete : step === "initial_check" ? checksRecorded : step === "customer_confirmation" ? responsesRecorded : technicianComplete; const eligible = step === "ownership" ? !ownershipComplete : step === "initial_check" ? ownershipComplete : step === "customer_confirmation" ? step3ExecutionEligible : step4ExecutionEligible; const stepStatus = step === "send_to_technician" ? step4State.status === "no_technician_required" ? "No Technician Required" : step4State.status === "completed" ? "Completed" : step4State.status === "active" ? "Active" : selectedTab === step ? "Blocked" : "Not Started" : tabState(step, complete, eligible); return <button key={step} type="button" role="tab" aria-selected={selectedTab === step} className={selectedTab === step ? "is-active" : complete ? "is-complete" : ""} onClick={() => onTabChange(step)}><strong>{index + 1}. {label[step]}</strong><span>{stepStatus}</span></button>; })}
    </div>
    {selectedTab === "ownership" ? <section className="ts-workflow-step"><h3>Step 1 — Take Ownership</h3><p>{ticket.ticketNumber} · {ticket.account.customerName ?? "Customer name not provided"} · {ticket.account.name}</p>{ownershipComplete ? <p className="ts-workflow-execution">Owned by {ticket.owner?.displayName}. This employee remains the ticket owner if a technician request is saved.</p> : <button type="button" disabled={busy || ticket.status !== "new"} onClick={() => void run(technicalSupportAdapter.takeOwnership({ ticketId: ticket.id }), "initial_check")}><ObserverIcon name="users" />{busy ? "Saving…" : ticket.createdByAdminId === sessionUser?.id && Boolean(sessionUser?.id) ? "Open" : "Take Ownership"}</button>}<div className="ts-workflow-step-footer"><button type="button" className="ts-workflow-next" disabled={busy || !canNext} onClick={() => onTabChange(nextStep())}>Next</button></div></section> : null}
    {selectedTab === "initial_check" ? <section className="ts-workflow-step ts-initial-check-step">
      <h3>Step 2 — Unit Initial Check &amp; Refresh</h3>
      {reviewMode ? <p className="ts-workflow-review" role="status">{reviewMessage}</p> : null}
      <p>Demo/Test Mode — this records a check attempt and refreshes the Development unit source. No device command or external message is sent.</p>
      <div className="ts-initial-check-units" role="region" aria-label="Ticket units for initial check" tabIndex={0}>
        {ticket.units.map(unit => {
          const item = workflow(unit.id);
          return <article className="ts-workflow-unit ts-initial-check-unit" key={unit.id}>
            <strong>{unit.name}</strong>
            <span>Device ID: {unit.identifier ?? unit.id} · Offline {unit.offlineDurationHours}h · Last communication: {formatDate(unit.offlineSince)}</span>
            {item?.refreshResult ? <small>{item.refreshResult === "online" ? "Online — Recovered" : "Still Offline"} · {formatDate(item.refreshedAt)}</small> : <small>Pending Refresh</small>}
          </article>;
        })}
      </div>
      <div className="ts-workflow-step-footer ts-initial-check-bulk">
        <span>{pendingCheckUnits.length ? `${pendingCheckUnits.length} unit${pendingCheckUnits.length === 1 ? "" : "s"} remaining` : "All units checked"}</span>
        <button type="button" disabled={busy || reviewMode || !ownedByCurrentUser || !pendingCheckUnits.length} aria-busy={Boolean(checkProgress)} onClick={() => void sendMessageAndRefresh(pendingCheckUnits.map(unit => unit.id))}>{checkProgress ? `Checking ${checkProgress.completed} / ${checkProgress.total}…` : "Send Message to All Units"}</button>
        <button type="button" className="ts-workflow-next" disabled={busy || !canNext} onClick={() => onTabChange(nextStep())}>Next</button>
      </div>
    </section> : null}
    {selectedTab === "customer_confirmation" ? <section className="ts-workflow-step" aria-live="polite">
      <h3>Step 3 — Customer Confirmation</h3>
      <div className="ts-recovery-status">
        <strong>{onlineUnitCount} / {ticket.units.length} units Online{ticket.unitWorkflow?.some(item => item.customerResponse === "stopped" && !item.technicianRequest) ? ` · ${ticket.unitWorkflow.filter(item => item.customerResponse === "stopped" && !item.technicianRequest).length} intentionally stopped` : ""}</strong>
        <p>{ticketFinished ? ticket.closureReason === "onsite_repaired" ? "Task completed. All required repairs were approved and communication was verified. Intentionally stopped units do not require a repair." : ticket.closureReason === "intentional_stop" ? "Task completed. The remaining offline units were confirmed intentionally stopped; no repair was required." : "Task completed. The customer has an update in Observer." : recoveryStatusMessage({ ...ticket, ownerId: ticket.owner?.id ?? null })}</p>
        <button type="button" disabled={busy || ticketFinished || !ownedByCurrentUser || !ticket.units.every(unit => workflow(unit.id)?.checkMessageAttemptedAt)} onClick={() => void updateRecovery("refresh_recovery_status")}>Refresh Status</button>
      </div>
      {!step3ExecutionEligible && !recoveryConfirmed && !ticketFinished ? <p className={responsesRecorded ? "ts-workflow-execution" : "ts-workflow-review"} role="status">{step3ExecutionMessage}</p> : null}
      {progress.unavailable ? <p className="ts-workflow-review" role="status">Verification unavailable. Refresh Status or retry the unavailable checks in Step 2. Next remains blocked until every unit has a known status.</p> : null}
      {progress.waiting ? <p className="ts-workflow-review" role="status">Waiting for customer response. Next follow-up: {formatDate(progress.followUpAt)}. Confirmed units can continue to a technician while these units remain under follow-up.</p> : null}
      {(pendingConfirmation || editingConfirmation) && !recoveryConfirmed && !ticketFinished ? <CustomerConfirmationPanel ticket={ticket} units={offlineUnits.filter(unit => !workflow(unit.id)?.technicianRequest)} busy={busy} disabled={!step3ExecutionEligible} onSave={saveCustomerConfirmationGroup} /> : null}
      {!pendingConfirmation && !editingConfirmation && step3ExecutionEligible && !recoveryConfirmed ? <button type="button" onClick={() => setEditingConfirmation(true)}>Update customer responses</button> : null}

      <div className="ts-workflow-step-footer ts-recovery-actions">
        {progress.noFault ? <button type="button" className="ts-workflow-finish ts-close-no-fault" disabled={busy || !ownedByCurrentUser} onClick={() => void updateRecovery("close_no_fault")}>Close — No fault / بدون عطل</button> : null}
        <button type="button" className="ts-workflow-finish" disabled={busy || !ownedByCurrentUser || !recoveryConfirmed} onClick={() => void updateRecovery("finish_recovered_ticket")}>{ticketFinished ? "Finished" : "Finish / إنهاء"}</button>
        <button type="button" className="ts-workflow-next" disabled={busy || !canNext} onClick={() => onTabChange(nextStep())}>Next</button>
      </div>
    </section> : null}
    {selectedTab === "send_to_technician" ? <section className="ts-workflow-step" aria-live="polite">
      <h3>Step 4 — Send to Technician</h3>
      {!step4ExecutionEligible ? <p className={technicianComplete ? "ts-workflow-execution" : "ts-workflow-review"} role="status">{step4Prerequisite}</p> : <p className="ts-workflow-execution">Choose one technician and visit for all units below.</p>}
      {!technicianUnits.length ? <p>No Technician Required for the recorded customer responses.</p> : null}
      {technicianUnits.length ? <TechnicianRequestGroup ticket={ticket} units={technicianUnits} technicians={technicians} busy={busy} disabled={!step4ExecutionEligible} progress={technicianProgress} onSave={saveTechnicianRequestGroup} /> : null}
      <div className="ts-workflow-step-footer"><a className="ts-workflow-next" href="#engineer-review">{technicianComplete ? "Continue to reports & review" : "View reports & review"}</a></div>
    </section> : null}
    {message ? <p className="ts-action-message" role="status"><ObserverIcon name="clipboard-check" />{message}</p> : null}
  </section>;
}

function TechnicianRequestGroup({ ticket, units, technicians, busy, disabled, progress, onSave }: {
  ticket: InternalTechnicalSupportTicket;
  units: InternalTechnicalSupportTicket["units"];
  technicians: TechnicianReference[];
  busy: boolean;
  disabled: boolean;
  progress: { completed: number; total: number } | null;
  onSave: (details: TechnicianRequestDetails) => Promise<void>;
}) {
  const [technicianId, setTechnicianId] = useState(ticket.onsite?.technician?.id ?? "");
  const [visitDate, setVisitDate] = useState("");
  const [visitTime, setVisitTime] = useState("");
  const [problemDescription, setProblemDescription] = useState("");
  const [locationLabel, setLocationLabel] = useState(ticket.onsite?.locationLabel ?? "");
  const [agreementNote, setAgreementNote] = useState(ticket.onsite?.agreementNote ?? "");
  const [mapUrl, setMapUrl] = useState(ticket.onsite?.mapUrl ?? "");
  const pendingUnits = pendingTechnicianUnits(ticket);
  const savedUnits = units.flatMap(unit => {
    const request = ticket.unitWorkflow?.find(item => item.unitId === unit.id)?.technicianRequest;
    return request ? [{ unit, request }] : [];
  });
  const maxDescriptionLength = Math.max(0, Math.min(2000, ...pendingUnits.map(unit => 2000 - unitProblemDescription(unit, "").length)));
  const canSubmit = !disabled && !busy && pendingUnits.length > 0 && technicians.some(technician => technician.id === technicianId) && Boolean(visitDate && visitTime && problemDescription.trim() && locationLabel.trim() && agreementNote.trim()) && problemDescription.trim().length <= maxDescriptionLength;
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSubmit) return;
    void onSave({ technicianId, visitDate, visitTime, problemDescription: problemDescription.trim(), locationLabel: locationLabel.trim(), agreementNote: agreementNote.trim(), mapUrl });
  };
  return <section className="ts-workflow-technician ts-technician-group" aria-label="Grouped technician request">
    <h4>Technician request for all units</h4>
    <p>{ticket.account.customerName ?? ticket.account.name} - {pendingUnits.length} unit{pendingUnits.length === 1 ? "" : "s"} remaining</p>
    {pendingUnits.length ? <>
      <div className="ts-technician-group-units" role="region" aria-label="Units included in this technician request" tabIndex={0}>
        <ul>{pendingUnits.map(unit => <li key={unit.id}><strong>{unit.name}</strong><span>{unit.identifier ?? unit.id}</span></li>)}</ul>
      </div>
      <form className="ts-action-form ts-technician-group-form" onSubmit={submit}>
        <label><span>Select Technician</span><select required disabled={disabled || busy} value={technicianId} onChange={event => setTechnicianId(event.target.value)}><option value="">Select available technician...</option>{technicians.map(technician => <option key={technician.id} value={technician.id}>{technician.displayName}</option>)}</select></label>
        <label><span>Visit Date</span><input required disabled={disabled || busy} type="date" value={visitDate} onChange={event => setVisitDate(event.target.value)} /></label>
        <label><span>Visit Time — Cairo</span><input required disabled={disabled || busy} type="time" value={visitTime} onChange={event => setVisitTime(event.target.value)} /></label>
        <label className="ts-wide"><span>Problem Description</span><textarea required maxLength={maxDescriptionLength} disabled={disabled || busy} value={problemDescription} onChange={event => setProblemDescription(event.target.value)} placeholder="Describe the confirmed problem for all units in this request..." /></label>
        <label><span>Agreed visit location</span><input required maxLength={300} value={locationLabel} onChange={event => setLocationLabel(event.target.value)} disabled={disabled || busy} /></label>
        <label><span>Map link (optional)</span><input type="url" value={mapUrl} onChange={event => setMapUrl(event.target.value)} disabled={disabled || busy} /></label>
        <label className="ts-wide"><span>Customer visit agreement</span><textarea required maxLength={1000} value={agreementNote} onChange={event => setAgreementNote(event.target.value)} disabled={disabled || busy} placeholder="Who agreed to the date and location, and how?" /></label>
        <p className="ts-wide">Technician notification Pending Integration - saving records this Development request only; no technician is notified.</p>
        <button type="submit" disabled={!canSubmit} aria-busy={Boolean(progress)}>{progress ? "Saving " + progress.completed + " / " + progress.total + "..." : "Save Technician Request for All Units"}</button>
      </form>
    </> : <p className="ts-workflow-execution" role="status">All technician requests are saved.</p>}
    {savedUnits.length ? <details className="ts-technician-saved-requests"><summary>Saved requests ({savedUnits.length})</summary><ul>{savedUnits.map(({ unit, request }) => <li key={unit.id}><strong>{unit.name}</strong><span>{request.technicianName} - {formatDate(request.visitAt)}</span><p>{request.problemDescription}</p></li>)}</ul></details> : null}
  </section>;
}
