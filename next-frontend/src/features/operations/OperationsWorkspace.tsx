"use client";
/* eslint-disable @next/next/no-css-tags */
// EDIT BY NADA: React workspaces reuse the approved Preview palette while retaining only confirmed Express actions.
import { useEffect, useMemo, useRef, useState, type ComponentType, type CSSProperties, type FocusEvent as ReactFocusEvent, type FormEvent } from "react";
import Link from "next/link";
import { FiBarChart2, FiMessageSquare, FiTool } from "react-icons/fi";
// EDIT BY NADA: The shared shell retains each workspace's existing session provider and authorization boundary.
import OperationalLayout from "./OperationalLayout";
import EmptyRecord from "./EmptyRecord";
import CustomerSupportTickets from "./CustomerSupportTickets";
import ObserverIcon from "@/features/observer-reports/ObserverIcon";
import { canReadReports, type SessionUser } from "@/features/observer-reports/report-api";
import { ReportSessionProvider, useReportSession } from "@/features/observer-reports/ReportSession";
import { loadMaintenance, loadOperationsDashboard, type InstallationReport, type MaintenanceRequest } from "./operations-api";
import { isDevelopmentJsonMode } from "@/features/preview-data/PreviewDataProvider";
import { useDevelopmentSessionUser } from "@/features/auth/development-session";
import type { InstallationFormProps } from "./InstallationForm";

// EDIT BY NADA: The regular workspace retains the established Express adapters and has no local-data mode.
import * as operationsApi from "./operations-api";
export type OperationsClient = typeof operationsApi;

type Kind = "dashboard" | "maintenance" | "installations";
const labels = { dashboard: ["Dashboard", "Your fleet, connected. Everything that needs your attention, in one place."], maintenance: ["Support Tickets", "Keep your fleet ready for the road."], installations: ["Installation reports", "Capture every device installation with clear vehicle details, photos and sign-off."] } as const;
function permitted(kind: Kind, user: SessionUser) { return user.role === "admin" || Boolean(user.permissions?.[kind === "dashboard" ? "dashboard" : kind]) || (kind === "dashboard" && canReadReports(user)); }
function date(value?: string) { return value ? new Date(value).toLocaleString() : "—"; }
function status(value?: string) { return value ? value.replaceAll("_", " ") : "Unknown"; }

export function OperationsWorkspace({ kind, requestedTicketId = null }: { kind: Kind; requestedTicketId?: string | null }) { return isDevelopmentJsonMode() ? <DevelopmentWorkspace kind={kind} requestedTicketId={requestedTicketId} /> : <ReportSessionProvider><Workspace kind={kind} requestedTicketId={requestedTicketId} /></ReportSessionProvider>; }
// EDIT BY NADA: Development fixtures render read-only workspace content without inventing a user or requesting /api/me.
function DevelopmentWorkspace({ kind, requestedTicketId }: { kind: Kind; requestedTicketId: string | null }) {
  const developmentUser = useDevelopmentSessionUser();
  const activePath = kind === "dashboard" ? "/index.html" : kind === "maintenance" ? "/maintenance.html" : "/installations.html";
  const retry = () => window.location.reload();
  const isDashboard = kind === "dashboard";
  // EDIT BY NADA: Dashboard shortcuts use the existing reviewed Observer icon set and retain their page routes.
  const headerActions = isDashboard ? <nav className="dashboard-header-links" aria-label="Dashboard shortcuts">{developmentUser?.role !== "customer" && <Link href="/sms.html" prefetch={false}><FiMessageSquare aria-hidden="true" focusable="false" /><span>Messages</span></Link>}<Link href="/observer-reports.html" prefetch={false}><FiBarChart2 aria-hidden="true" focusable="false" /><span>Reports</span></Link><Link href="/maintenance.html" prefetch={false}><FiTool aria-hidden="true" focusable="false" /><span>Maintenance</span></Link></nav> : kind === "maintenance" ? <Link href="/index.html" prefetch={false}><ObserverIcon name="arrow-left" />Dashboard</Link> : undefined;
  return <OperationalLayout className={`operations-app--${kind}`} activePath={activePath} user={null} onRetry={retry} busy={false} showAccessRetry={false} showLogout={false} hideHeader={kind !== "dashboard" && kind !== "maintenance"} headerLogo={kind === "maintenance" || isDashboard ? "/observer-assets/observe-logo.png" : undefined} headerClassName={isDashboard ? "operations-hero--dashboard" : kind === "maintenance" ? "operations-hero--maintenance" : undefined} headerActions={headerActions} title={isDashboard ? "Observer Fleet" : labels[kind][0]} subtitle={isDashboard ? "FLEET INTELLIGENCE PLATFORM" : labels[kind][1]} additionalStyles={kind === "maintenance" ? <link rel="stylesheet" href="/observer-assets/technical-support.css" /> : undefined}>
    {kind === "dashboard" ? <Dashboard revision={0} enabled /> : kind === "maintenance" ? <MaintenanceCycle enabled requestedTicketId={requestedTicketId} canMoveTickets={developmentUser?.role === "admin"} /> : <Installations revision={0} enabled />}
  </OperationalLayout>;
}
function Workspace({ kind, requestedTicketId }: { kind: Kind; requestedTicketId: string | null }) {
  const { user, loading: sessionLoading, error: sessionError, retry: retrySession } = useReportSession(); const [revision, setRevision] = useState(0); const allowed = Boolean(user && permitted(kind, user));
  const retry = () => { if (sessionError) retrySession(); else setRevision((value) => value + 1); };
  const activePath = kind === "dashboard" ? "/index.html" : kind === "maintenance" ? "/maintenance.html" : "/installations.html";
  const isDashboard = kind === "dashboard";
  // EDIT BY NADA: Keep the authenticated Dashboard shortcuts visually and behaviorally identical to the Development view.
  const headerActions = isDashboard ? <nav className="dashboard-header-links" aria-label="Dashboard shortcuts"><Link href="/sms.html" prefetch={false}><FiMessageSquare aria-hidden="true" focusable="false" /><span>Messages</span></Link><Link href="/observer-reports.html" prefetch={false}><FiBarChart2 aria-hidden="true" focusable="false" /><span>Reports</span></Link><Link href="/maintenance.html" prefetch={false}><FiTool aria-hidden="true" focusable="false" /><span>Maintenance</span></Link></nav> : kind === "maintenance" ? <Link href="/index.html" prefetch={false}><ObserverIcon name="arrow-left" />Dashboard</Link> : undefined;
  return <OperationalLayout className={`operations-app--${kind}`} activePath={activePath} user={user} onRetry={retry} busy={sessionLoading} hideHeader={kind !== "dashboard" && kind !== "maintenance"} headerLogo={kind === "maintenance" || isDashboard ? "/observer-assets/observe-logo.png" : undefined} headerClassName={isDashboard ? "operations-hero--dashboard" : kind === "maintenance" ? "operations-hero--maintenance" : undefined} headerActions={headerActions} title={isDashboard ? "Observer Fleet" : labels[kind][0]} subtitle={isDashboard ? "FLEET INTELLIGENCE PLATFORM" : labels[kind][1]} additionalStyles={kind === "maintenance" ? <link rel="stylesheet" href="/observer-assets/technical-support.css" /> : undefined}>{!sessionLoading && (!user || !allowed) ? <Feedback error={sessionError || "Your account does not have access to this workspace."} retry={retry} /> : null}{kind === "dashboard" ? <Dashboard key={String(allowed)} revision={revision} enabled={allowed} /> : kind === "maintenance" ? <MaintenanceCycle key={String(allowed)} enabled={allowed} requestedTicketId={requestedTicketId} canMoveTickets={allowed && user?.role === "admin"} /> : <Installations key={String(allowed)} revision={revision} enabled={allowed} />}</OperationalLayout>;
}
function MaintenanceCycle({ enabled, requestedTicketId, canMoveTickets }: { enabled: boolean; requestedTicketId: string | null; canMoveTickets: boolean }) {
  return enabled ? <CustomerSupportTickets requestedTicketId={requestedTicketId} canMoveTickets={canMoveTickets} /> : null;
}
function Feedback({ error, retry }: { error: string; retry: () => void }) { return <section className="operations-feedback" role="alert"><ObserverIcon name="wifi-off" /><div><strong>This workspace is unavailable.</strong><span>{error}</span></div><button onClick={retry}>Retry</button></section>; }
function Dashboard({ revision, enabled }: { revision: number; enabled: boolean }) {
  const [data, setData] = useState<Awaited<ReturnType<typeof loadOperationsDashboard>> | null>(null);
  const [pending, setPending] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [chartReplay, setChartReplay] = useState(0);
  const [connectionFilter, setConnectionFilter] = useState<"all" | "online" | "offline">("all");
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    void Promise.all([loadOperationsDashboard(), loadMaintenance()]).then(([dashboard, requests]) => {
      if (live) { setData(dashboard); setPending(requests.filter((request) => request.status === "pending").length); setError(""); }
    }, (cause: unknown) => { if (live) setError(cause instanceof Error ? cause.message : "Dashboard data is unavailable."); });
    return () => { live = false; };
  }, [revision, enabled]);

  const counters = data?.counters;
  const total = counters?.totalUnits ?? 0;
  const online = counters?.onlineUnits ?? 0;
  const offline = counters?.offlineUnits ?? 0;
  const attention = (data?.lowBatteryUnits ?? 0) + (data?.batteryZeroUnits ?? 0);
  const noData = data?.noDataUnits ?? 0;
  const healthy = Math.max(0, total - attention - noData);
  const replayCharts = () => setChartReplay((value) => value + 1);
  const toggleConnectionFilter = (filter: "online" | "offline") => {
    setConnectionFilter((current) => current === filter ? "all" : filter);
    replayCharts();
  };
  const replayOnCardFocus = (event: ReactFocusEvent<HTMLElement>) => {
    if (event.target === event.currentTarget) replayCharts();
  };
  const value = (count: number) => data ? count : "—";

  return <div className="dashboard-page">
    {error && <Feedback error={error} retry={() => location.reload()} />}
    <section className="dashboard-welcome">
      <div className="dashboard-welcome-copy">
        <p className="dashboard-eyebrow">FLEET OVERVIEW</p>
        <h2>Your fleet, <span>connected.</span></h2>
        <p className="dashboard-welcome-description">A clear view of your fleet health, unit activity, and what needs attention.</p>
        <Link className="dashboard-primary-link" href="/units.html" prefetch={false}>Explore all units <ObserverIcon name="chevron-right" /></Link>
      </div>
      <div className="dashboard-welcome-art" aria-hidden="true">
        <span className="dashboard-orbit dashboard-orbit--outer" /><span className="dashboard-orbit dashboard-orbit--inner" />
        <div className="dashboard-truck"><ObserverIcon name="truck" /></div>
        <span className="dashboard-online-pulse" />
        <div className="dashboard-online-tag"><i />{online} units online</div>
      </div>
    </section>

    <section className="dashboard-stat-grid" aria-label="Fleet summary">
      <Link className="dashboard-stat-card dashboard-stat-card--total" href="/units.html" prefetch={false}><span className="dashboard-stat-icon"><ObserverIcon name="truck" /></span><span className="dashboard-stat-label">Total units</span><strong>{value(total)}</strong><small>Across your fleet <ObserverIcon name="chevron-right" /></small></Link>
      <Link className="dashboard-stat-card dashboard-stat-card--online" href="/units.html?connection=online" prefetch={false}><span className="dashboard-stat-icon"><ObserverIcon name="activity" /></span><span className="dashboard-stat-label">Online</span><strong>{value(online)}</strong><small>Active and reporting <ObserverIcon name="chevron-right" /></small></Link>
      <Link className="dashboard-stat-card dashboard-stat-card--offline" href="/offline-units.html" prefetch={false}><span className="dashboard-stat-icon"><ObserverIcon name="wifi-off" /></span><span className="dashboard-stat-label">Offline</span><strong>{value(offline)}</strong><small>Need a connection check <ObserverIcon name="chevron-right" /></small></Link>
      <Link className="dashboard-stat-card dashboard-stat-card--attention" href="/battery.html" prefetch={false}><span className="dashboard-stat-icon"><ObserverIcon name="battery" /></span><span className="dashboard-stat-label">Needs attention</span><strong>{value(attention)}</strong><small>Battery alerts <ObserverIcon name="chevron-right" /></small></Link>
    </section>

    <section className="dashboard-chart-grid" aria-label="Fleet charts">
      <article className="dashboard-chart-card" onMouseEnter={replayCharts} onFocus={replayOnCardFocus} tabIndex={0} aria-label={`Online and offline units: ${online} online, ${offline} offline`}>
        <div className="dashboard-chart-heading"><div><p className="dashboard-eyebrow">CONNECTION HEALTH</p><h3>Online vs Offline</h3></div><span className="dashboard-chart-period">Current fleet</span></div>
        <div className="dashboard-donut-layout">
          <div className="dashboard-donut-wrap" key={`donut-${chartReplay}`}>
            <svg className="dashboard-donut" viewBox="0 0 180 180" role="img" aria-label={connectionFilter === "online" ? `${online} online units only` : connectionFilter === "offline" ? `${offline} offline units only` : `${online} online, ${offline} offline`}>
              <circle className={`dashboard-donut-track${connectionFilter === "online" ? " is-muted" : ""}`} cx="90" cy="90" r="72" />
              <circle className={`dashboard-donut-online${connectionFilter === "offline" ? " is-hidden" : ""}`} cx="90" cy="90" r="72" strokeDasharray={`${connectionFilter === "online" ? 452.39 : total ? (online / total) * 452.39 : 0} 452.39`} />
            </svg>
            <div className="dashboard-donut-center"><strong>{data ? connectionFilter === "online" ? online : connectionFilter === "offline" ? offline : `${Math.round(total ? online / total * 100 : 0)}%` : "—"}</strong><span>{connectionFilter === "online" ? "units online" : connectionFilter === "offline" ? "units offline" : "online"}</span></div>
          </div>
          <div className="dashboard-chart-legend" role="group" aria-label="Filter connection chart">
            <button type="button" className={`dashboard-legend-filter${connectionFilter === "online" ? " is-selected" : ""}`} aria-pressed={connectionFilter === "online"} aria-label="Show online units only; select again to show all units" onClick={() => toggleConnectionFilter("online")}><i className="dashboard-legend-dot dashboard-legend-dot--online" /><span>Online</span><strong>{value(online)}</strong></button>
            <button type="button" className={`dashboard-legend-filter${connectionFilter === "offline" ? " is-selected" : ""}`} aria-pressed={connectionFilter === "offline"} aria-label="Show offline units only; select again to show all units" onClick={() => toggleConnectionFilter("offline")}><i className="dashboard-legend-dot dashboard-legend-dot--offline" /><span>Offline</span><strong>{value(offline)}</strong></button>
          </div>
        </div>
      </article>
      <article className="dashboard-chart-card" onMouseEnter={replayCharts} onFocus={replayOnCardFocus} tabIndex={0} aria-label={`Battery status: ${healthy} healthy, ${attention} needs attention, ${noData} no data`}>
        <div className="dashboard-chart-heading"><div><p className="dashboard-eyebrow">UNIT CONDITION</p><h3>Battery Status</h3></div><span className="dashboard-chart-period">All units</span></div>
        <div className="dashboard-bars" key={`bars-${chartReplay}`}>
          {[{ label: "Healthy", count: healthy, type: "healthy" }, { label: "Needs attention", count: attention, type: "attention" }, { label: "No data", count: noData, type: "no-data" }].map((item, index) => <div className={`dashboard-bar-column dashboard-bar-column--${item.type}`} key={item.type} style={{ "--bar-height": `${total ? Math.max(item.count ? 12 : 0, item.count / total * 100) : 0}%`, "--bar-delay": `${index * 130}ms` } as CSSProperties}><strong>{value(item.count)}</strong><span className="dashboard-bar-track"><i /></span><small>{item.label}</small></div>)}
        </div>
        <div className="dashboard-chart-footnote"><ObserverIcon name="info" /> Battery condition is based on the latest unit data.</div>
      </article>
    </section>
    <div className="dashboard-data-note"><span className="dashboard-data-dot" /> Fleet data updates from your connected units <Link href="/observer-reports.html" prefetch={false}>View reports <ObserverIcon name="chevron-right" /></Link></div>
    {pending !== null && <span className="dashboard-sr-only" aria-live="polite">{pending} pending maintenance requests</span>}
  </div>;
}
// EDIT BY NADA: Preserve the established maintenance lifecycle for the existing API workflow while the customer route uses the merged ticket form.
export function Maintenance({ revision, enabled, isAdmin, accessLoading, onRetry, client = operationsApi }: { revision: number; enabled: boolean; isAdmin: boolean; accessLoading: boolean; onRetry: () => void; client?: OperationsClient }) {
  const [requests,setRequests]=useState<MaintenanceRequest[]>([]); const [loaded,setLoaded]=useState(false); const [error,setError]=useState("");
  const [search,setSearch]=useState(""); const [filter,setFilter]=useState("all"); const [priorityFilter,setPriorityFilter]=useState("all");
  const [selected,setSelected]=useState<MaintenanceRequest|null>(null); const [open,setOpen]=useState(false); const [busy,setBusy]=useState(false); const [formError,setFormError]=useState("");
  useEffect(()=>{if(!enabled)return;let live=true;void client.loadMaintenance().then(data=>{if(live){setRequests(data);setLoaded(true);setError("");}},cause=>{if(live){setLoaded(true);setError(cause instanceof Error?cause.message:"Maintenance requests are unavailable.");}});return()=>{live=false;};},[revision,enabled,client]);
  const rows=useMemo(()=>requests.filter(row=>(filter==="all"||row.status===filter)&&(priorityFilter==="all"||row.priority===priorityFilter)&&[row.title,row.description,row.requestNumber,...(row.vehicles??[]).map(v=>v.unitName??"")].join(" ").toLowerCase().includes(search.toLowerCase())).sort((a,b)=>(b.createdAt??"").localeCompare(a.createdAt??"")),[requests,search,filter,priorityFilter]);
  const resetFilters=()=>{setSearch("");setFilter("all");setPriorityFilter("all");};
  const detail=async(id:string)=>{try{setSelected(await client.loadMaintenanceRequest(id));}catch(cause){setError(cause instanceof Error?cause.message:"Request details are unavailable.");}};
  const submit=async(event:FormEvent<HTMLFormElement>)=>{event.preventDefault();const form=new FormData(event.currentTarget);const vehicleIds=form.getAll("vehicleIds").filter((value):value is string=>typeof value==="string"&&value.length>0);const title=String(form.get("title")??"").trim(),description=String(form.get("description")??"").trim(),priority=String(form.get("priority")??"medium");if(!enabled)return;if(!vehicleIds.length||!title||!description){setFormError("Select at least one vehicle, then enter a title and description.");return;}setBusy(true);setFormError("");try{await client.createMaintenance({vehicleIds,title,description,priority});setOpen(false);onRetry();}catch(cause){setFormError(cause instanceof Error?cause.message:"The request could not be saved.");}finally{setBusy(false);}};
  const showEmpty=enabled&&loaded&&!error&&!requests.length;
  const requestCount=accessLoading?"Checking access…":!enabled?"Access unavailable":error?"Unavailable":!loaded?"Loading requests…":`${rows.length} request${rows.length===1?"":"s"}`;
  return <>
    {error && <Feedback error={error} retry={onRetry} />}
    <section className="maintenance-journey" aria-labelledby="maintenance-journey-title"><div className="maintenance-journey-copy"><p>FLEET CARE · SERVICE DESK</p><h2 id="maintenance-journey-title">Every request.<br />One clear journey.</h2><span>Report a problem, follow the repair and keep the conversation in one place.</span><button type="button" disabled={!enabled} onClick={()=>setOpen(true)}><ObserverIcon name="clipboard-list" />New request</button></div><div className="maintenance-journey-art" aria-hidden="true"><span className="maintenance-journey-tool"><ObserverIcon name="wrench" /></span><span className="maintenance-journey-note"><ObserverIcon name="clipboard-check" /></span><span className="maintenance-journey-vehicle"><ObserverIcon name="truck" /></span></div></section>
    <section className="maintenance-service-heading" aria-labelledby="service-requests-title"><h2 id="service-requests-title">Service requests</h2><span className="maintenance-request-count" role="status">{requestCount}</span></section>
    <section className="operations-toolbar maintenance-filters" aria-label="Service request filters"><label className="maintenance-search"><span>Search requests</span><div><ObserverIcon name="eye" /><input aria-label="Search maintenance" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Request, vehicle or description…"/></div></label><label className="maintenance-filter"><span>Request status</span><select aria-label="Filter maintenance status" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All Status</option><option value="pending">Pending</option><option value="received">Received</option><option value="in_progress">In progress</option><option value="resolved">Resolved</option><option value="closed">Closed</option></select></label><label className="maintenance-filter"><span>Priority</span><select aria-label="Filter maintenance priority" value={priorityFilter} onChange={e=>setPriorityFilter(e.target.value)}><option value="all">All Priority</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option></select></label><button type="button" className="operations-filter-reset" onClick={resetFilters}><ObserverIcon name="arrow-left" />Reset filters</button>{isAdmin&&<><a href={operationsApi.maintenanceReportExportUrl("xlsx",filter==="all"&&priorityFilter==="all"?{}:{...(filter==="all"?{}:{status:filter}),...(priorityFilter==="all"?{}:{priority:priorityFilter})})}>Export XLSX</a><a href={operationsApi.maintenanceReportExportUrl("pdf",filter==="all"&&priorityFilter==="all"?{}:{...(filter==="all"?{}:{status:filter}),...(priorityFilter==="all"?{}:{priority:priorityFilter})})} target="_blank" rel="noreferrer">View PDF report</a></>}</section>
    <section className="operations-grid maintenance-request-grid">
      {enabled&&!loaded?<p className="operations-state">Loading maintenance requests…</p>:null}
      {showEmpty?<p className="operations-state"><ObserverIcon name="clipboard-list" />No maintenance requests available.</p>:null}
      {requests.length&&rows.length?rows.map(row=><button className={`operation-card maintenance-request-card maintenance-request-card--${row.status??"unknown"}`} key={row._id} onClick={()=>void detail(row._id)}><div><small>{row.requestNumber??"Maintenance request"}</small><span className="maintenance-request-badges"><span className={`operation-badge operation-badge--${row.status}`}>{status(row.status)}</span><span className={`operation-badge maintenance-priority maintenance-priority--${row.priority??"medium"}`}>{row.priority??"Medium"}</span></span></div><h2>{row.title}</h2><p>{(row.vehicles??[]).map(vehicle=>vehicle.unitName).filter(Boolean).join(", ")||"No vehicle"}</p><footer>{date(row.createdAt)}</footer><span className="maintenance-request-open">View request <ObserverIcon name="chevron-right" /></span></button>):null}
      {requests.length&&!rows.length?<p className="operations-state">No requests match the current filters.</p>:null}
    </section>
    {selected?<MaintenanceDetail client={client} request={selected} close={()=>setSelected(null)} onUpdated={onRetry} />:null}{open?<MaintenanceForm client={client} close={()=>setOpen(false)} submit={submit} error={formError} busy={busy}/>:null}
  </>;
}
// EDIT BY NADA: Each confirmed legacy status route remains user-triggered; no status is inferred or changed automatically.
function MaintenanceDetail({request,close,onUpdated,client}:{request:MaintenanceRequest;close:()=>void;onUpdated:()=>void;client:OperationsClient}){const[error,setError]=useState("");const[busy,setBusy]=useState(false);const action=async(actionName:"reply"|"receive"|"assign"|"resolve"|"close",body?:Record<string,string>)=>{setBusy(true);setError("");try{await client.updateMaintenance(request._id,actionName,body);close();onUpdated();}catch(cause){setError(cause instanceof Error?cause.message:"The request could not be updated.");}finally{setBusy(false);}};const submit=(actionName:"reply"|"assign"|"resolve",field:"message"|"assignedTo"|"resolution")=>(event:FormEvent<HTMLFormElement>)=>{event.preventDefault();const value=String(new FormData(event.currentTarget).get(field)??"").trim();if(!value){setError("Enter a value before submitting this action.");return;}void action(actionName,{[field]:value});};const messages: { message?: string; senderName?: string; senderRole?: string; createdAt?: string }[] = request.messages?.length ? request.messages : request.replies ?? [];return <div className="operations-modal" role="dialog" aria-modal="true"><section className="maintenance-detail"><button className="operations-close" aria-label="Close request details" onClick={close}>×</button><small>{request.requestNumber}</small><h2>{request.title}</h2><p>{request.description||"No description supplied."}</p><dl><dt>Status</dt><dd>{status(request.status)}</dd><dt>Priority</dt><dd>{request.priority||"—"}</dd><dt>Assigned to</dt><dd>{request.assignedToName||request.assignedTo||"—"}</dd><dt>Vehicles</dt><dd>{(request.vehicles??[]).map(v=>v.unitName).filter(Boolean).join(", ")||"—"}</dd>{request.resolution&&<><dt>Resolution</dt><dd>{request.resolution}</dd></>}</dl>{messages.length?<section className="operations-panel"><h3>Conversation</h3>{messages.map((entry,index)=><p key={`${entry.createdAt||"message"}-${index}`}><strong>{entry.senderName||entry.senderRole||"Observer"}</strong> · {date(entry.createdAt)}<br />{entry.message}</p>)}</section>:null}{request.history?.length?<section className="operations-panel"><h3>Activity</h3>{request.history.map((entry,index)=><p key={`${entry.createdAt||"activity"}-${index}`}><strong>{entry.action||"Updated"}</strong> · {date(entry.createdAt)}{entry.byName?` · ${entry.byName}`:""}{entry.details?` — ${entry.details}`:""}</p>)}</section>:null}{error?<p className="operations-form-error" role="alert">{error}</p>:null}<div className="operation-card-actions">{request.status==="pending"?<button type="button" disabled={busy} onClick={()=>void action("receive")}>Mark received</button>:null}{request.status!=="closed"?<button type="button" disabled={busy} onClick={()=>void action("close")}>Close request</button>:null}</div><form className="operations-inline-form" onSubmit={submit("reply","message")}><input name="message" placeholder="Reply"/><button disabled={busy}>Reply</button></form><form className="operations-inline-form" onSubmit={submit("assign","assignedTo")}><input name="assignedTo" placeholder="Assignee user ID"/><button disabled={busy}>Assign</button></form><form className="operations-inline-form" onSubmit={submit("resolve","resolution")}><input name="resolution" placeholder="Resolution"/><button disabled={busy}>Resolve</button></form></section></div>}
function MaintenanceForm({close,submit,error,busy,client}:{close:()=>void;submit:(event:FormEvent<HTMLFormElement>)=>void;error:string;busy:boolean;client:OperationsClient}){const [vehicles,setVehicles]=useState<{id:string;name:string}[]>([]);const [loadError,setLoadError]=useState("");const [loaded,setLoaded]=useState(false);useEffect(()=>{void client.loadMaintenanceVehicles().then(rows=>{setLoaded(true);setVehicles(rows.map(row=>({id:String(row._id??row.id??""),name:row.unitName??row.name??""})).filter(row=>row.id&&row.name));},cause=>{setLoaded(true);setLoadError(cause instanceof Error?cause.message:"Vehicles are unavailable.");});},[client]);return <div className="operations-modal" role="dialog" aria-modal="true"><form onSubmit={submit}><button type="button" className="operations-close" onClick={close}>×</button><h2>New Maintenance Request</h2>{loadError&&<p className="operations-form-error">{loadError}</p>}<fieldset><legend>Vehicles</legend>{vehicles.length?vehicles.map(v=><label key={v.id}><input type="checkbox" name="vehicleIds" value={v.id}/>{v.name}</label>):<span>{loaded?"No vehicles available.":"Loading vehicles…"}</span>}</fieldset><label>Problem title<input required name="title" maxLength={200}/></label><label>Description<textarea required name="description" maxLength={5000}/></label><label>Priority<select name="priority" defaultValue="medium"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option></select></label>{error?<p className="operations-form-error">{error}</p>:null}<button disabled={busy||Boolean(loadError)}>{busy?"Saving…":"Save request"}</button></form></div>}
// EDIT BY NADA: Preserve real installation API behavior and report actions while matching the approved workspace composition.
function Installations({revision,enabled,client=operationsApi}:{revision:number;enabled:boolean;client?:OperationsClient}) {
  const fixtureMode = isDevelopmentJsonMode();
  const [reports,setReports]=useState<InstallationReport[]>([]);
  const [loadedRequest,setLoadedRequest]=useState<{client:OperationsClient;key:string}|null>(null);
  const [companies,setCompanies]=useState<{_id:string;name:string}[]>([]);
  const [error,setError]=useState("");
  const [company,setCompany]=useState("");
  const [from,setFrom]=useState("");
  const [to,setTo]=useState("");
  const [search,setSearch]=useState("");
  const [refreshKey,setRefreshKey]=useState(0);
  const [selected,setSelected]=useState<InstallationReport|null>(null);
  const [createOpen,setCreateOpen]=useState(false);
  const [InstallationFormComponent,setInstallationFormComponent]=useState<ComponentType<InstallationFormProps>|null>(null);
  const [installationFormLoading,setInstallationFormLoading]=useState(false);
  const [installationFormError,setInstallationFormError]=useState("");
  const installationFormImport=useRef<Promise<void>|null>(null);
  const [deleting,setDeleting]=useState("");
  const requestKey=JSON.stringify([company,from,to,refreshKey,revision,enabled]);
  const loaded=loadedRequest?.client===client&&loadedRequest.key===requestKey;
  useEffect(()=>{
    if(!enabled)return;
    let live=true;
    void Promise.all([client.loadCompanies(),client.loadInstallationReports(company,from,to)]).then(([loadedCompanies,loadedReports])=>{
      if(live){setCompanies(loadedCompanies);setReports(loadedReports);setLoadedRequest({client,key:requestKey});setError("");}
    },cause=>{
      if(live){setLoadedRequest({client,key:requestKey});setError(cause instanceof Error?cause.message:"Installation reports are unavailable.");}
    });
    return()=>{live=false;};
  },[company,from,to,refreshKey,revision,enabled,client,requestKey]);
  const rows=useMemo(()=>reports.filter(report=>[report.companyName,report.reportNumber,report.employeeName,...(report.items??[]).map(item=>item.unitName)].join(" ").toLowerCase().includes(search.toLowerCase())).sort((a,b)=>(b.installationDate??"").localeCompare(a.installationDate??"")),[reports,search]);
  const vehicleCount=useMemo(()=>new Set(reports.flatMap(report=>(report.items??[]).map(item=>item.unitId??item.unitName).filter((value):value is string=>Boolean(value)))).size,[reports]);
  const remove=async(report:InstallationReport)=>{
    if(!window.confirm(`Delete installation report ${report.reportNumber||report._id}? This cannot be undone.`))return;
    setDeleting(report._id);setError("");
    try{
      await client.deleteInstallationReport(report._id);
      setReports(current=>current.filter(item=>item._id!==report._id));
      if(selected?._id===report._id)setSelected(null);
    }catch(cause){setError(cause instanceof Error?cause.message:"The installation report could not be deleted.");}
    finally{setDeleting("");}
  };
  const loadInstallationForm=()=>{
    if(InstallationFormComponent||installationFormImport.current)return;
    setInstallationFormError("");
    setInstallationFormLoading(true);
    installationFormImport.current=import("./InstallationForm").then(({default: Form})=>{
      setInstallationFormComponent(()=>Form);
    },(cause:unknown)=>{
      setInstallationFormError(cause instanceof Error?cause.message:"The installation form could not be loaded. Try again.");
    }).finally(()=>{
      installationFormImport.current=null;
      setInstallationFormLoading(false);
    });
  };
  const openInstallationForm=()=>{
    setCreateOpen(true);
    loadInstallationForm();
  };
  const closeInstallationForm=()=>setCreateOpen(false);
  const showEmpty=enabled&&loaded&&!error&&!reports.length;
  return <>
    {error&&<Feedback error={error} retry={()=>setRefreshKey(current=>current+1)} />}
    <section className="installation-journey" aria-labelledby="installation-journey-title">
      <div className="installation-journey-copy">
        <p>INSTALLATION WORKSPACE</p>
        <h2 id="installation-journey-title">Installation reports</h2>
        <span>Capture every device installation with clear vehicle details, photos and sign-off.</span>
        <button type="button" disabled={!enabled||fixtureMode} title={fixtureMode?"Read-only synthetic fixture mode":undefined} onClick={openInstallationForm}><ObserverIcon name="clipboard-check" />New installation report</button>
        <div className="installation-summary"><span><strong>{reports.length}</strong> report{reports.length===1?"":"s"}</span><span><strong>{vehicleCount}</strong> vehicles tracked</span></div>
      </div>
      <div className="installation-journey-art" aria-hidden="true">
        <span className="installation-art-orbit" />
        <span className="installation-art-main"><ObserverIcon name="clipboard-check" /></span>
        <span className="installation-art-eye"><ObserverIcon name="eye" /></span>
        <span className="installation-art-truck"><ObserverIcon name="truck" /></span>
      </div>
    </section>
    <section className="operations-toolbar installation-filters" aria-label="Installation report filters">
      <select value={company} onChange={event=>setCompany(event.target.value)} aria-label="Filter company"><option value="">All companies</option>{companies.map(item=><option value={item._id} key={item._id}>{item.name}</option>)}</select>
      <input aria-label="Search installation reports" value={search} onChange={event=>setSearch(event.target.value)} placeholder="Search by company, report number or vehicle…" />
      <input aria-label="From date" type="date" value={from} onChange={event=>setFrom(event.target.value)} />
      <input aria-label="To date" type="date" value={to} onChange={event=>setTo(event.target.value)} />
      <button type="button" disabled={!enabled||!loaded} onClick={()=>setRefreshKey(current=>current+1)}>Refresh</button>
    </section>
    <section className="operations-grid installation-report-grid" aria-label="Installation reports">
      {enabled&&!loaded?<p className="operations-state">Loading installation reports…</p>:null}
      {showEmpty?<><p className="operations-state">No installation reports available.</p><EmptyRecord title="Installation report structure" fields={["Report number","Company","Installation date","Technician","Vehicles and devices"]} actions={["Open details","View PDF","Download PDF","Delete"]} /></>:null}
      {reports.length&&rows.length?rows.map(report=><article className="operation-card installation-report-card" key={report._id} onClick={()=>setSelected(report)}><div className="installation-card-meta"><small>{report.reportNumber??"Installation report"}</small><time>{date(report.installationDate)}</time></div><h2>{report.companyName??"—"}</h2>{report.status?<span className={`operation-badge operation-badge--${report.status}`}>{report.status.replaceAll("_"," ")}</span>:null}<p className="installation-card-vehicles">{(report.items??[]).map((item,index)=><span key={`${item.unitId??item.unitName}-${index}`}><ObserverIcon name="truck" />{item.unitName??"—"}</span>)}</p><footer>Prepared by {report.createdByName??report.employeeName??"—"}</footer><div className="operation-card-actions" onClick={event=>event.stopPropagation()}>{<><a href={client.installationPdfUrl(report._id)} target="_blank" rel="noreferrer"><ObserverIcon name="file-text" />View PDF</a><a href={client.installationPdfUrl(report._id,true)}><ObserverIcon name="file-text" />Download PDF</a></>}<button type="button" disabled={Boolean(deleting)||fixtureMode} onClick={()=>void remove(report)}>{deleting===report._id?"Deleting…":"Delete"}</button></div></article>):null}
      {reports.length&&!rows.length?<p className="operations-state">No reports match the current filters.</p>:null}
    </section>
    {selected?<InstallationDetail report={selected} close={()=>setSelected(null)}/>:null}
    {createOpen?InstallationFormComponent?<InstallationFormComponent client={client} companies={companies} close={closeInstallationForm}/>:<div className="operations-modal installation-modal" role="dialog" aria-modal="true" aria-labelledby="installation-form-loading-title"><section aria-busy={installationFormLoading} style={{width:"min(1088px,100%)",minHeight:"420px",display:"grid",alignContent:"center",justifyItems:"center",gap:"16px",padding:"32px",border:"1px solid #d5e3c8",borderRadius:"26px",background:"#f8faef",boxShadow:"0 10px 0 #91ae7b,0 30px 80px #203d2c52"}}><h2 id="installation-form-loading-title">{installationFormError?"Installation form unavailable":installationFormLoading?"Loading installation form…":"Installation form"}</h2>{installationFormError?<><p role="alert">{installationFormError}</p><button type="button" onClick={loadInstallationForm}>Try again</button></>:null}<button type="button" onClick={closeInstallationForm}>Close</button></section></div>:null}
  </>;
}
function InstallationDetail({report,close}:{report:InstallationReport;close:()=>void}){return <div className="operations-modal" role="dialog" aria-modal="true"><section><button className="operations-close" onClick={close}>×</button><small>{report.reportNumber}</small><h2>{report.companyName}</h2><dl><dt>Installation date</dt><dd>{date(report.installationDate)}</dd><dt>Stage</dt><dd>{report.status?.replaceAll("_"," ")??"—"}</dd><dt>Technician</dt><dd>{report.employeeName??report.createdByName??"—"}</dd><dt>Job title</dt><dd>{report.jobTitle??"—"}</dd></dl><h3>Vehicles & devices</h3>{!report.items?.length&&<p>No vehicle details available.</p>}{(report.items??[]).map((item,index)=><p key={`${item.unitId??item.unitName}-${index}`}><strong>{item.unitName??"—"}</strong> · IMEI {item.imei??"—"} · SIM {item.simNumber??"—"}</p>)}</section></div>}
