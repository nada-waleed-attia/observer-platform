"use client";
// EDIT BY NADA: Customer Support Tickets consumes typed adapter data only; it contains no seed records, mocked units, generated ticket numbers, or local persistence.
import CustomerTicketEditor from "./CustomerTicketEditor";
import { canCustomerEditTicket } from "./customer-ticket-edit";
import { canHandleSupport } from "@/features/technical-support/workforce";
import TicketVisitsSummary from "@/features/technical-support/TicketVisitsSummary";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import ObserverIcon from "@/features/observer-reports/ObserverIcon";
import { useTicketNotifications } from "@/features/notifications/TicketNotificationProvider";
import { useDevelopmentSessionUser } from "@/features/auth/development-session";
import { customerSupportTicketAdapter } from "./support-ticket-adapter";
import { technicalSupportAdapter } from "@/features/technical-support/technical-support-adapter";
import type { SupportWorkspaceData } from "@/features/technical-support/technical-support-contract";
import AdminCreateTicketWizard from "@/features/technical-support/AdminCreateTicketWizard";
import type { CustomerSupportTicket, CustomerTicketCreateRequest, CustomerTicketDetailRecord, OfflineUnitReference, TicketDataResult } from "./support-ticket-contract";
import ticketOptions from "./support-ticket-options.json";

type Option = { value: string; label: string };
type Resource<T> = { loading: boolean; result: TicketDataResult<T> | null };
// EDIT BY NADA: Public Support Ticket labels are mapped to the existing internal lifecycle without changing contracts or persistence.
const kanbanStatuses = ticketOptions.statuses as Array<{ value: CustomerSupportTicket["status"]; label: string }>;
const priorityOptions: Option[] = ticketOptions.priorities.filters;
const detailStatuses = ticketOptions.detailStatuses;
const labelFor = (options: Option[], value?: string) => options.find((option) => option.value === value)?.label ?? "—";
const detailTime = (value: string) => new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date(value));
const emptyResource = <T,>(): Resource<T> => ({ loading: true, result: null });
type AdminTicketCreationData = NonNullable<SupportWorkspaceData["adminTicketCreation"]>;

// EDIT BY NADA: Keep the existing filter values while supporting standard listbox keyboard navigation.
function TicketDropdown({ id, label, value, options, open, onToggle, onChange, onClose }: { id: string; label: string; value: string; options: Option[]; open: boolean; onToggle: (id: string) => void; onChange: (value: string) => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const selectedIndex = Math.max(0, options.findIndex((option) => option.value === value));
  const [activeIndex, setActiveIndex] = useState(selectedIndex);
  const [dropUp, setDropUp] = useState(false);
  const [menuMaxHeight, setMenuMaxHeight] = useState<number>();
  const listboxId = `customer-support-${id}-options`;

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !ref.current?.contains(event.target)) onClose();
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const updatePlacement = () => {
      const bounds = triggerRef.current?.getBoundingClientRect();
      if (!bounds) return;
      const menuHeight = menuRef.current?.scrollHeight ?? Math.min(260, options.length * 42 + 12);
      const availableAbove = Math.max(0, bounds.top - 10);
      const availableBelow = Math.max(0, window.innerHeight - bounds.bottom - 10);
      const shouldDropUp = availableBelow < menuHeight && availableAbove > availableBelow;
      setDropUp(shouldDropUp);
      setMenuMaxHeight(Math.max(1, Math.min(260, window.innerHeight * 0.42, shouldDropUp ? availableAbove : availableBelow)));
    };
    updatePlacement();
    window.addEventListener("resize", updatePlacement);
    window.addEventListener("scroll", updatePlacement, true);
    return () => {
      window.removeEventListener("resize", updatePlacement);
      window.removeEventListener("scroll", updatePlacement, true);
    };
  }, [open, options.length]);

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

  return <label className="maintenance-filter ticket-dropdown">
    <span>{label}</span>
    <div
      className="ticket-dropdown-control"
      ref={ref}
      onBlur={(event) => {
        if (!(event.relatedTarget instanceof Node) || !ref.current?.contains(event.relatedTarget)) onClose();
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        onClick={() => { if (!open) setActiveIndex(selectedIndex); onToggle(id); }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            if (!open) { setActiveIndex(selectedIndex); onToggle(id); }
            else focusOption(activeIndex + (event.key === "ArrowDown" ? 1 : -1));
          } else if (event.key === "Home" || event.key === "End") {
            event.preventDefault();
            setActiveIndex(event.key === "Home" ? 0 : options.length - 1);
            if (!open) onToggle(id);
          }
        }}
      >
        {labelFor(options, value)}<ObserverIcon name="chevron-right" />
      </button>
      {open ? <div
        ref={menuRef}
        id={listboxId}
        className={`ticket-dropdown-menu${dropUp ? " is-drop-up" : ""}`}
        style={{ maxHeight: menuMaxHeight ? `${menuMaxHeight}px` : undefined }}
        role="listbox"
        aria-label={label}
        onKeyDown={(event) => {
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
        }}
      >
        {options.map((option, index) => <button
          ref={(element) => { optionRefs.current[index] = element; }}
          key={option.value}
          type="button"
          role="option"
          aria-selected={value === option.value}
          tabIndex={activeIndex === index ? 0 : -1}
          className={value === option.value ? "is-selected" : undefined}
          onClick={() => choose(index)}
        >
          <span>{option.label}</span>
          {value === option.value ? <span className="ticket-dropdown-check" aria-hidden="true">✓</span> : null}
        </button>)}
      </div> : null}
    </div>
  </label>;
}

function ResourceNotice({ resource, empty }: { resource: Resource<unknown>; empty: string }) { if (resource.loading) return <span className="support-data-note">Loading available support information…</span>; if (resource.result?.state === "error") return <span className="operations-form-error" role="alert">{resource.result.message ?? "Support information could not be loaded."}</span>; if (resource.result?.state === "integration_unavailable") return <span className="support-data-note support-data-note--unavailable"><ObserverIcon name="wifi-off" />{resource.result.message}</span>; return <span className="support-data-note">{empty}</span>; }

// EDIT BY NADA: Only units confirmed offline for over 24 hours are selectable in the request form.
function EligibleOfflineUnits({ resource, selected, onToggle }: { resource: Resource<OfflineUnitReference[]>; selected: string[]; onToggle: (unit: OfflineUnitReference) => void }) {
  const units = (resource.result?.data ?? []).filter((unit) => unit.eligible && unit.offlineDurationHours > 24);
  const showEligibleCount = !resource.loading && resource.result?.state !== "error" && resource.result?.state !== "integration_unavailable";
  return <section className="support-unit-section support-unit-section--ticket-picker" aria-labelledby="eligible-units-title">
    <div className="support-section-heading">
      <div><h3 id="eligible-units-title">Eligible offline units</h3><span>Select one or more units offline for more than 24 hours.</span></div>
      <span className="maintenance-request-count">{showEligibleCount ? `${units.length} eligible` : null}</span>
    </div>
    {units.length ? <div className="support-unit-grid support-unit-grid--ticket-picker">{units.map((unit) => {
      const isSelected = selected.includes(unit.id);
      const selectable = !unit.unavailableReason;
      return <button type="button" key={unit.id} disabled={!selectable} className={`support-unit-card${isSelected ? " is-selected" : ""}${!selectable ? " is-unavailable" : ""}`} onClick={() => onToggle(unit)} aria-pressed={isSelected}>
        <span><strong>{unit.name}</strong><small>{unit.identifier ?? "Unit identifier unavailable"}</small></span>
        <span className="support-unit-duration">{unit.offlineDurationHours}h offline</span>
        <em>{!selectable ? unit.unavailableReason : isSelected ? "Selected" : "Select unit"}</em>
      </button>;
    })}</div> : <ResourceNotice resource={resource} empty="No eligible offline units are available." />}
  </section>;
}

// EDIT BY NADA: Customer tickets are created through the local JSON adapter until a real support integration is approved.
export default function CustomerSupportTickets({ requestedTicketId = null, canMoveTickets: requestedMoves = false }: { requestedTicketId?: string | null; canMoveTickets?: boolean }) {
  const developmentUser = useDevelopmentSessionUser();
  const canMoveTickets = requestedMoves && (!developmentUser || canHandleSupport(developmentUser));
  const canCreateTicket = !developmentUser || developmentUser.role === "customer" || canHandleSupport(developmentUser);
  const { notifyAdminTicketCreated, markAdminTicketRead } = useTicketNotifications();
  const [units, setUnits] = useState<Resource<OfflineUnitReference[]>>(emptyResource); const [tickets, setTickets] = useState<Resource<CustomerSupportTicket[]>>(emptyResource); const [selectedUnits, setSelectedUnits] = useState<string[]>([]); const [boardNotice, setBoardNotice] = useState(""); const [search, setSearch] = useState(""); const [priority, setPriority] = useState("all"); const [openFilter, setOpenFilter] = useState<string | null>(null); const [formOpen, setFormOpen] = useState(false); const [adminWizardOpen, setAdminWizardOpen] = useState(false); const [adminWizardResource, setAdminWizardResource] = useState<{ loading: boolean; data: AdminTicketCreationData | null; error: string }>({ loading: false, data: null, error: "" }); const [ticketRevision, setTicketRevision] = useState(0); const [adminCreationToast, setAdminCreationToast] = useState<{ customerName: string; ticketReference: string } | null>(null); const [detailLoading, setDetailLoading] = useState(false); const [detailError, setDetailError] = useState(""); const [detail, setDetail] = useState<{ ticket: CustomerSupportTicket; status: CustomerSupportTicket["status"]; record: CustomerTicketDetailRecord } | null>(null);
  const requestedTicketOpened = useRef<string | null>(null);
  const closeTicketDetails = useCallback(() => setDetail(null), []);
  useEffect(() => { let active = true; if (!developmentUser?.id || !developmentUser?.role) return () => { active = false; }; if (developmentUser.role === "admin") { void customerSupportTicketAdapter.listMyTickets().then((ticketResult) => { if (active) { setUnits({ loading: false, result: { state: "integration_unavailable", data: [], source: "development-json", message: "Admin ticket creation uses the Development customer-selection wizard." } }); setTickets({ loading: false, result: ticketResult }); } }, () => { if (active) { setUnits({ loading: false, result: { state: "integration_unavailable", data: [], source: "development-json", message: "Admin ticket creation uses the Development customer-selection wizard." } }); setTickets({ loading: false, result: { state: "error", data: [], message: "Support tickets could not be loaded." } }); } }); return () => { active = false; }; } void Promise.all([customerSupportTicketAdapter.listEligibleOfflineUnits(), customerSupportTicketAdapter.listMyTickets()]).then(([unitResult, ticketResult]) => { if (active) { setUnits({ loading: false, result: unitResult }); setTickets({ loading: false, result: ticketResult }); } }, () => { if (active) { setUnits({ loading: false, result: { state: "error", data: [], message: "Eligible offline units could not be loaded." } }); setTickets({ loading: false, result: { state: "error", data: [], message: "Support tickets could not be loaded." } }); } }); return () => { active = false; }; }, [developmentUser?.id, developmentUser?.role, ticketRevision]);
  useEffect(() => {
    if (!adminCreationToast) return;
    const timeout = window.setTimeout(() => setAdminCreationToast(null), 6000);
    return () => window.clearTimeout(timeout);
  }, [adminCreationToast]);
  useEffect(() => {
    if (!adminWizardOpen || developmentUser?.role !== "admin") return;
    let active = true;
    void technicalSupportAdapter.loadWorkspace().then((result) => {
      if (!active) return;
      if (result.state !== "ready" || !result.data.adminTicketCreation) {
        setAdminWizardResource({ loading: false, data: null, error: result.message ?? "Customer ticket information could not be loaded." });
        return;
      }
      setAdminWizardResource({ loading: false, data: result.data.adminTicketCreation, error: "" });
    }, (cause: unknown) => {
      if (active) setAdminWizardResource({ loading: false, data: null, error: cause instanceof Error ? cause.message : "Customer ticket information could not be loaded." });
    });
    return () => { active = false; };
  }, [adminWizardOpen, developmentUser?.id, developmentUser?.role]);
  const openNewTicket = () => {
    if (!canCreateTicket) return;
    if (!developmentUser?.id || !developmentUser.role) return;
    if (developmentUser.role === "admin") {
      setAdminWizardResource({ loading: true, data: null, error: "" });
      setAdminWizardOpen(true);
    }
    else setFormOpen(true);
  };
  const closeAdminWizard = () => {
    setAdminWizardOpen(false);
    setAdminWizardResource({ loading: false, data: null, error: "" });
  };
  const visibleTickets = useMemo(() => (tickets.result?.data ?? []).filter((ticket) =>
    (priority === "all" || ticket.priority === priority) &&
    [ticket.ticketNumber, ticket.title ?? "", ticket.description, ...ticket.units.flatMap((unit) => [unit.name, unit.identifier ?? ""])].join(" ").toLowerCase().includes(search.toLowerCase()),
  ), [tickets.result, search, priority]);
  const boardTickets = useMemo(() => visibleTickets.map((ticket) => ({
    ticket,
    status: ticket.status,
  })), [visibleTickets]);
  const selected = (units.result?.data ?? []).filter((unit) => selectedUnits.includes(unit.id)); const toggleUnit = (unit: OfflineUnitReference) => setSelectedUnits((current) => current.includes(unit.id) ? current.filter((id) => id !== unit.id) : [...current, unit.id]); const reset = () => { setSearch(""); setPriority("all"); };
  const moveTicket = async (ticketId: string, nextStatus: CustomerSupportTicket["status"]) => {
    if (!canMoveTickets || tickets.result?.data.find(ticket => ticket.id === ticketId)?.status === nextStatus) return;
    setBoardNotice("");
    try {
      const result = await technicalSupportAdapter.updateUnitWorkflow({ action: "move_ticket", ticketId, status: nextStatus });
      if (result.state !== "ready") throw new Error(result.message ?? "This status transition is unavailable.");
      setTicketRevision(current => current + 1); setBoardNotice(result.message ?? "Ticket status saved.");
    } catch (error) { setBoardNotice(error instanceof Error ? error.message : "Ticket status could not be saved."); }
  };
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === "visible") setTicketRevision(current => current + 1); };
    const timer = window.setInterval(refresh, 20000);
    window.addEventListener("focus", refresh); window.addEventListener("observer:ticket-updated", refresh);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", refresh); window.removeEventListener("observer:ticket-updated", refresh); };
  }, []);
  const openDetails = useCallback(async (ticket: CustomerSupportTicket) => {
    setDetailError("");
    setDetailLoading(true);
    try {
      const result = await customerSupportTicketAdapter.loadTicketDetails(ticket.id);
      if (result.state === "error") throw new Error(result.message ?? "Request details could not be loaded.");
      if (result.state === "integration_unavailable" || !result.data) {
        setDetailError(result.message ?? "Request details are unavailable.");
        return;
      }
      setDetail({ ticket, status: ticket.status, record: result.data });
      return true;
    } catch (error) {
      setDetailError(error instanceof Error ? error.message : "Request details could not be loaded.");
      return false;
    } finally {
      setDetailLoading(false);
    }
  }, []);
  const closeForm = () => { setFormOpen(false); setSelectedUnits([]); };
  const handleAdminTicketCreated = (ticket: { ticketId: string; ticketReference: string; ticketNumber: string; ticketTitle: string; createdAt: string; accountName: string; customerName: string; customerUserId: string }) => {
    notifyAdminTicketCreated({ ...ticket });
    setAdminCreationToast({ customerName: ticket.customerName, ticketReference: ticket.ticketReference });
  };
  useEffect(() => {
    if (!requestedTicketId || tickets.loading || requestedTicketOpened.current === requestedTicketId) return;
    const ticket = tickets.result?.data.find((item) => item.id === requestedTicketId);
    if (!ticket) return;
    requestedTicketOpened.current = requestedTicketId;
    void customerSupportTicketAdapter.loadTicketDetails(requestedTicketId).then((result) => {
      setDetailError("");
      if (result.state === "error") throw new Error(result.message ?? "Request details could not be loaded.");
      if (result.state === "integration_unavailable" || !result.data) {
        setDetailError(result.message ?? "Request details are unavailable.");
        return;
      }
      setDetail({ ticket, status: ticket.status, record: result.data });
      markAdminTicketRead(requestedTicketId);
    }).catch((error: unknown) => {
      setDetailError(error instanceof Error ? error.message : "Request details could not be loaded.");
    }).finally(() => setDetailLoading(false));
  }, [markAdminTicketRead, requestedTicketId, tickets.loading, tickets.result]);
  return <>{adminCreationToast ? <aside className="ts-admin-create-toast" role="status" aria-live="polite"><span className="ts-admin-create-toast__indicator" aria-hidden="true">✓</span><div><strong>Ticket created successfully!</strong><span>Ticket {adminCreationToast.ticketReference} was created successfully for {adminCreationToast.customerName}.</span></div><button type="button" aria-label="Dismiss success notification" onClick={() => setAdminCreationToast(null)}>×</button></aside> : null}<section className="maintenance-journey support-ticket-journey" aria-labelledby="support-ticket-journey-title"><div className="maintenance-journey-copy"><p>OBSERVER FLEET · SUPPORT DESK</p><h2 id="support-ticket-journey-title">Every request.<br />One clear journey.</h2><span>Choose eligible offline units, review the request and follow approved support updates here.</span>{canCreateTicket ? <button type="button" onClick={openNewTicket}><ObserverIcon name="clipboard-list" />New ticket</button> : null}</div><div className="maintenance-journey-art" aria-hidden="true"><span className="maintenance-journey-tool"><ObserverIcon name="wrench" /></span><span className="maintenance-journey-note"><ObserverIcon name="clipboard-check" /></span><span className="maintenance-journey-vehicle"><ObserverIcon name="message-square" /></span></div></section><section className="maintenance-service-heading support-ticket-heading" aria-labelledby="support-tickets-title"><h2 id="support-tickets-title">Support ticket board</h2><span className="maintenance-request-count">{tickets.loading ? "Loading…" : `${visibleTickets.length} tickets`}</span></section><section className="operations-toolbar maintenance-filters" aria-label="Support ticket filters"><label className="maintenance-search"><span>Search tickets and units</span><div><ObserverIcon name="eye" /><input aria-label="Search tickets and units" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Ticket, unit or description…" /></div></label><TicketDropdown id="priority" label="Priority" value={priority} options={priorityOptions} open={openFilter === "priority"} onToggle={(id) => setOpenFilter((current) => current === id ? null : id)} onChange={setPriority} onClose={() => setOpenFilter(null)} /><button type="button" className="operations-filter-reset" onClick={reset}><ObserverIcon name="arrow-left" />Reset filters</button></section><p className="support-kanban-hint">{canMoveTickets ? "Drag New tickets to Working to take ownership. Closure is validated; schedule visits in Ticket handling." : "View ticket details and follow support updates here."}</p>{boardNotice ? <p className="operations-state" role="status">{boardNotice}</p> : null}{tickets.result?.data.length ? <section className="support-kanban" aria-label="Support ticket status board" aria-live="polite">{kanbanStatuses.map((column) => {
    const columnTickets = boardTickets.filter((row) => row.status === column.value);
    return <section className="support-kanban-column" key={column.value} aria-label={`${column.label}: ${columnTickets.length} tickets`} onDragOver={canMoveTickets ? (event) => event.preventDefault() : undefined} onDrop={canMoveTickets ? (event) => { event.preventDefault(); const ticketId = event.dataTransfer.getData("text/plain"); if (canMoveTickets && boardTickets.some(({ ticket }) => ticket.id === ticketId)) moveTicket(ticketId, column.value); } : undefined}>
      <header className={`support-kanban-heading support-kanban-heading--${column.value}`}><h3>{column.label}</h3><span>{columnTickets.length}</span></header>
      <div className="support-kanban-cards">{columnTickets.map(({ ticket, status: ticketStatus }) => <article className="support-kanban-ticket" key={ticket.id} draggable={canMoveTickets} onDragStart={canMoveTickets ? (event) => { event.dataTransfer.setData("text/plain", ticket.id); event.dataTransfer.effectAllowed = "move"; } : undefined}>
        <button type="button" className="support-kanban-ticket-open" onClick={() => openDetails(ticket)} aria-label={`View ticket ${ticket.ticketNumber}`}>
          <span className="support-kanban-ticket-number" title={ticket.ticketNumber}>{ticket.ticketNumber}</span>
          {/* EDIT BY NADA: New keeps its lifecycle value internally; the card exposes one red NEW indicator instead of a duplicate visible New label. */}
          {ticketStatus === "new" ? <span className="support-kanban-ticket-new">NEW</span> : <span className={`support-kanban-ticket-status support-kanban-ticket-status--${ticketStatus}`}>{labelFor(kanbanStatuses, ticketStatus)}</span>}
          <span className="support-kanban-ticket-priority">{ticket.priority ? `${labelFor(priorityOptions, ticket.priority)} priority` : "Priority not set"}</span>
          <span className="support-kanban-ticket-description">{ticket.title ?? ticket.description}</span>
          <span className="support-kanban-ticket-units">{ticket.units.length} unit{ticket.units.length === 1 ? "" : "s"} · {ticket.units.map((unit) => unit.identifier ?? unit.name).join(", ")}</span>
          <span className="support-kanban-ticket-view">View ticket details <ObserverIcon name="chevron-right" /></span>
        </button>
      </article>)}
      {!columnTickets.length ? <p className="support-kanban-empty">{canMoveTickets ? "Drop tickets here" : "No tickets in this status."}</p> : null}
      </div>
    </section>;
  })}</section> : <section className="operations-grid maintenance-request-grid support-ticket-grid"><p className="operations-state"><ObserverIcon name="clipboard-list" /><ResourceNotice resource={tickets} empty="No support tickets are available." /></p></section>}{tickets.result?.data.length && !visibleTickets.length ? <p className="operations-state">No tickets match the current filters.</p> : null}{detailLoading ? <p className="support-detail-loading" role="status">Loading request details…</p> : null}{detailError ? <p className="operations-form-error" role="alert">{detailError}</p> : null}{formOpen ? <TicketForm unitsResource={units} selected={selected} onToggleUnit={toggleUnit} close={closeForm} onCreated={() => setTicketRevision((revision) => revision + 1)} /> : null}{adminWizardOpen && developmentUser?.role === "admin" ? <AdminCreateTicketWizard initiallyOpen hideTrigger onClose={closeAdminWizard} loading={adminWizardResource.loading} loadError={adminWizardResource.error} customers={adminWizardResource.data?.customers ?? []} units={adminWizardResource.data?.units ?? []} onCreate={async (request) => { const result = await technicalSupportAdapter.createAdminOnBehalfTicket(request); if (result.state === "ready") setTicketRevision((revision) => revision + 1); return { ...result, ticketReference: result.data?.ticketNumber, ticket: result.data ? { id: result.data.id, title: result.data.title, createdAt: result.data.createdAt, accountName: result.data.account.name } : undefined }; }} onCreated={handleAdminTicketCreated} /> : null}{detail ? <TicketDetails key={detail.ticket.id} ticket={detail.ticket} status={detail.status} record={detail.record} canManage={canMoveTickets} close={closeTicketDetails} onTicketUpdated={() => setTicketRevision(value => value + 1)} /> : null}</>;
}

function TicketForm({ unitsResource, selected, onToggleUnit, close, onCreated }: { unitsResource: Resource<OfflineUnitReference[]>; selected: OfflineUnitReference[]; onToggleUnit: (unit: OfflineUnitReference) => void; close: () => void; onCreated: () => void }) {
  // EDIT BY NADA: Notify internal support only after the established ticket adapter confirms a created ticket.
  const { notifyTicketCreated } = useTicketNotifications();
  const developmentUser = useDevelopmentSessionUser();
  const [step, setStep] = useState<"edit" | "review" | "success">("edit");
  const [title, setTitle] = useState("");
  const [validation, setValidation] = useState("");
  const [submitMessage, setSubmitMessage] = useState("");
  const [createdTicket, setCreatedTicket] = useState<CustomerSupportTicket | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submissionInFlight = useRef(false);
  useEffect(() => {
    const bodyOverflow = document.body.style.overflow;
    const documentOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = bodyOverflow;
      document.documentElement.style.overflow = documentOverflow;
    };
  }, []);
  const review = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected.length) { setValidation("Select at least one eligible offline unit before reviewing this ticket."); return; }
    if (!title.trim()) { setValidation("Enter a problem title before reviewing this ticket."); return; }
    setValidation("");
    setStep("review");
  };
  const submit = async () => {
    if (submissionInFlight.current) return;
    submissionInFlight.current = true;
    const request: CustomerTicketCreateRequest = { unitIds: selected.map((unit) => unit.id), title: title.trim() };
    setSubmitting(true);
    setSubmitMessage("");
    try {
      const result = await customerSupportTicketAdapter.createTicket(request);
      if (result.state !== "ready" || !result.data) {
        setSubmitMessage(result.message ?? "The support ticket could not be saved.");
        return;
      }
      setCreatedTicket(result.data);
      notifyTicketCreated(result.data, developmentUser?.id);
      setStep("success");
      onCreated();
    } catch (error) {
      setSubmitMessage(error instanceof Error ? error.message : "The support ticket could not be saved.");
    } finally {
      submissionInFlight.current = false;
      setSubmitting(false);
    }
  };
  return createPortal(<div className="operations-modal support-ticket-create-modal" role="dialog" aria-modal="true" aria-labelledby="new-ticket-title" onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
    <form className="support-ticket-form" onSubmit={step === "edit" ? review : (event) => { event.preventDefault(); if (step === "review") void submit(); }}>
      <button type="button" className="operations-close" aria-label="Close new ticket form" onClick={close}>×</button>
      <p className="ticket-kicker">SUPPORT TICKET</p>
      <h2 id="new-ticket-title">{step === "edit" ? "New ticket" : step === "review" ? "Review ticket" : "Ticket created"}</h2>
      {step === "edit" ? <>
        <section className="ticket-selected-units" aria-labelledby="ticket-eligible-units-title">
          <strong id="ticket-eligible-units-title">Selected eligible units</strong>
          <div className="ticket-unit-picker-scroll">
            <EligibleOfflineUnits resource={unitsResource} selected={selected.map((unit) => unit.id)} onToggle={onToggleUnit} />
          </div>
          {selected.length ? <span className="ticket-selected-summary">{selected.length} unit{selected.length === 1 ? "" : "s"} selected</span> : null}
        </section>
        <label className="ticket-title-field">Problem title<input required value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} /></label>
      </> : step === "review" ? <section className="ticket-review"><dl>
        <dt>Units</dt><dd>{selected.map((unit) => unit.identifier ?? unit.name).join(", ")}</dd>
        <dt>Title</dt><dd>{title}</dd>
      </dl><p className="support-data-note">This synthetic request will be saved to local JSON and added to the Technical Support queue.</p></section> : <section className="ticket-created-confirmation" role="status"><ObserverIcon name="clipboard-check" /><div><strong>{createdTicket?.ticketNumber} saved</strong><span>It is available in Support tickets on the Technical Support page. No external message was sent.</span></div></section>}
      {validation ? <p className="operations-form-error" role="alert">{validation}</p> : null}
      {submitMessage ? <p className="operations-form-error" role="alert">Ticket was not submitted. {submitMessage}</p> : null}
      {step === "success" ? <div className="ticket-form-actions"><button type="button" onClick={close}>Done</button></div> : <div className="ticket-form-actions"><button type="button" className="ticket-secondary-action" onClick={step === "review" ? () => setStep("edit") : close}>{step === "review" ? "Back" : "Cancel"}</button><button type="submit" disabled={submitting}>{step === "review" ? submitting ? "Saving…" : "Create ticket" : "Review ticket"}</button></div>}
    </form>
  </div>, document.body);
}

function TicketDetails({ ticket, status, record, canManage, close, onTicketUpdated }: { ticket: CustomerSupportTicket; status: CustomerSupportTicket["status"]; record: CustomerTicketDetailRecord; canManage: boolean; close: () => void; onTicketUpdated: () => void }) {
  const detailUser = useDevelopmentSessionUser();
  const [currentTicket, setCurrentTicket] = useState(ticket);
  const [currentRecord, setCurrentRecord] = useState(record);
  const [reply, setReply] = useState("");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false), [notice, setNotice] = useState("");
  useEffect(() => {
    let active = true;
    const refresh = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const [list, detail] = await Promise.all([customerSupportTicketAdapter.listMyTickets(), customerSupportTicketAdapter.loadTicketDetails(ticket.id)]);
        const latest = list.data.find(item => item.id === ticket.id);
        if (active && latest) setCurrentTicket(latest);
        if (active && detail.data) setCurrentRecord(detail.data);
      } catch { /* Preserve already loaded data during a temporary connection failure. */ }
    };
    const timer = window.setInterval(() => void refresh(), 20000);
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") close(); };
    document.addEventListener("keydown", escape);
    return () => { active = false; window.clearInterval(timer); document.removeEventListener("keydown", escape); };
  }, [close, ticket.id]);
  const sendReply = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (busy || !reply.trim()) return;
    setBusy(true); setNotice("");
    try {
      const result = await customerSupportTicketAdapter.replyToTicket(ticket.id, reply.trim());
      if (result.state !== "ready" || !result.data) throw new Error(result.message ?? "The reply could not be saved.");
      setCurrentRecord(result.data); setReply(""); setNotice("Reply saved and visible on this ticket.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "The reply could not be saved."); }
    finally { setBusy(false); }
  };
  const reloadLatest = () => {
    void Promise.all([customerSupportTicketAdapter.listMyTickets(), customerSupportTicketAdapter.loadTicketDetails(ticket.id)]).then(([list, detail]) => {
      const latest = list.data.find(item => item.id === ticket.id);
      if (latest) setCurrentTicket(latest);
      if (detail.data) setCurrentRecord(detail.data);
    }).catch(() => {});
    onTicketUpdated();
  };
  const editable = canCustomerEditTicket(currentTicket, detailUser);
  const currentStatus = currentTicket.status ?? status;
  const stage = detailStatuses.findIndex(item => item.value === currentStatus);
  return <div className="operations-modal" role="dialog" aria-modal="true" aria-labelledby="ticket-detail-title" onClick={event => { if (event.target === event.currentTarget) close(); }}>
    <section className="maintenance-detail ticket-detail ticket-detail-page">
      <header className="ticket-detail-header"><small>SUPPORT TICKET · {ticket.ticketNumber}</small><button className="operations-close" aria-label="Close request details" onClick={close}>×</button></header>
      <h2 id="ticket-detail-title">{currentRecord.title}</h2>
      {currentTicket.simulation ? <p className="ts-simulation-banner">SIMULATION TICKET — all device and delivery scenarios here are simulated.</p> : null}
      <ol className="ticket-detail-stages" aria-label="Request progress">{detailStatuses.map((item, index) => <li key={item.value} className={index <= stage ? "is-complete" : ""}>{item.label}</li>)}</ol>
      <dl className="ticket-detail-summary"><dt>Status</dt><dd>{labelFor(kanbanStatuses, currentStatus)}</dd><dt>Vehicles</dt><dd>{currentTicket.units.map(unit => unit.name).join(", ")}</dd><dt>Problem</dt><dd>{currentRecord.problem}</dd>{currentTicket.closureReason ? <><dt>Closure reason</dt><dd>{currentTicket.closureReason.replaceAll("_", " ")}</dd></> : null}{currentTicket.onsite && !currentTicket.visits?.length ? <><dt>Scheduled technician</dt><dd>{currentTicket.onsite.technician?.displayName} · {currentTicket.onsite.visitAt ? detailTime(currentTicket.onsite.visitAt) : ""}</dd><dt>Location</dt><dd>{currentTicket.onsite.locationLabel}</dd></> : null}</dl>
      {currentTicket.visits?.length ? <TicketVisitsSummary ticket={currentTicket} /> : null}
      <section className="ticket-detail-section" aria-labelledby="ticket-conversation-title"><h3 id="ticket-conversation-title">Conversation</h3>{currentRecord.conversation.length ? <div className="ticket-detail-messages">{currentRecord.conversation.map((message, index) => <article className="ticket-detail-message" key={`${message.createdAt}:${index}`}><strong>{message.senderName} <span>({message.senderRole})</span></strong><p>{message.message}</p><time>{detailTime(message.createdAt)}</time></article>)}</div> : <p className="ticket-detail-empty">No conversation yet.</p>}
        {currentStatus !== "resolved" && (detailUser?.role === "customer" || (detailUser?.id === currentTicket.ownerId && canHandleSupport(detailUser))) ? <form className="ticket-detail-reply" onSubmit={event => void sendReply(event)}><label htmlFor="ticket-reply">Reply</label><textarea id="ticket-reply" maxLength={2000} value={reply} onChange={event => setReply(event.target.value)} disabled={busy} /><button type="submit" disabled={busy || !reply.trim()}>{busy ? "Saving…" : "Send Reply"}</button></form> : null}
      </section>
      <section className="ticket-detail-section" aria-labelledby="ticket-activity-title"><h3 id="ticket-activity-title">Activity history</h3><div className="ticket-detail-history">{currentRecord.activityHistory.map((item, index) => <article key={`${item.createdAt}:${index}`}><p><strong>{item.action}</strong> · {item.byName}</p><time>{detailTime(item.createdAt)}</time>{item.details ? <small>{item.details}</small> : null}</article>)}</div></section>
      {editable && editing ? <CustomerTicketEditor ticket={currentTicket} onCancel={() => setEditing(false)} onSaved={updated => {
        setCurrentTicket(updated); setCurrentRecord(current => ({ ...current, title: updated.title ?? updated.description, problem: updated.description })); setEditing(false); setNotice("Ticket changes saved and recorded in its history."); reloadLatest();
      }} onConflict={message => { setEditing(false); setNotice(message); reloadLatest(); }} /> : null}
      {editable && !editing ? <div className="ticket-detail-actions"><button type="button" className="ticket-detail-edit-button" onClick={() => setEditing(true)}>Edit ticket</button></div> : null}
      {canManage ? <footer className="ticket-detail-actions"><a href={`/technical-support.html?ticket=${encodeURIComponent(ticket.id)}`}>Open Ticket handling</a></footer> : null}
      {notice ? <p className="ticket-detail-notice" role="status">{notice}</p> : null}
    </section>
  </div>;
}
