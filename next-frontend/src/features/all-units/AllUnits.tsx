"use client";

// EDIT BY NADA: React implementation of the approved Preview All Units screen.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import OperationalLayout from "@/features/operations/OperationalLayout";
import { dashboardExportUrl, filteredUnits, formatUnitValue, initialUnitFilters, type UnitFilters } from "@/features/all-units/units-data";
import ObserverIcon from "@/features/observer-reports/ObserverIcon";
import { canAccessUnits, fetchReportFile, loadFleetDashboard, type FleetDashboard, type FleetUnit } from "@/features/observer-reports/report-api";
import { ReportSessionProvider, useReportSession } from "@/features/observer-reports/ReportSession";
import { isDevelopmentJsonMode } from "@/features/preview-data/dataMode";
import { developmentJsonProvider } from "@/features/preview-data/developmentJsonProvider";
import { formatOfflineDuration } from "../../../../lib/offlineDuration.js";
import { useUnitClock } from "./useUnitClock";

type ExportFormat = "xlsx" | "pdf";

function triggerDownload(file: { blob: Blob; filename: string }) {
  const url = URL.createObjectURL(file.blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = file.filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function connectionLabel(unit: FleetUnit) { return unit.isOffline ? "Offline" : "Online"; }

// EDIT BY NADA: Use the existing page-scoped session provider; Express remains the cookie and permission authority.
export function AllUnits() {
  return isDevelopmentJsonMode() ? <DevelopmentAllUnits /> : <ReportSessionProvider><AllUnitsContent /></ReportSessionProvider>;
}

function DevelopmentAllUnits() {
  const now = useUnitClock();
  const router = useRouter();
  const [dashboard, setDashboard] = useState<(FleetDashboard & { batteryZeroUnits: number; lowBatteryUnits: number; noDataUnits: number }) | null>(null);
  const [filters, setFilters] = useState<UnitFilters>(initialUnitFilters);
  const [error, setError] = useState("");
  // EDIT BY NADA: Dashboard status links open this same screen with the matching unit filter already applied.
  useEffect(() => {
    const filterFrame = window.requestAnimationFrame(() => {
      const connection = new URLSearchParams(window.location.search).get("connection");
      if (connection === "online" || connection === "offline") setFilters((current) => ({ ...current, connection }));
    });
    return () => window.cancelAnimationFrame(filterFrame);
  }, []);
  useEffect(() => {
    let active = true;
    void developmentJsonProvider.loadDashboard().then(
      (data) => { if (active) { setDashboard(data); setError(""); } },
      (cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Synthetic unit fixtures could not be loaded."); },
    );
    return () => { active = false; };
  }, []);
  const units = useMemo(() => filteredUnits(dashboard?.units ?? [], filters), [dashboard?.units, filters]);
  const update = <K extends keyof UnitFilters>(key: K, value: UnitFilters[K]) => setFilters((current) => ({ ...current, [key]: value }));
  const reset = () => setFilters(initialUnitFilters);
  const connection = (unit: FleetUnit) => unit.noData || !unit.lastMessageTime ? "No Data" : unit.isOffline ? "Offline" : "Online";

  return <OperationalLayout appId="all-units-app" className="all-units-shell" contentClassName="all-units-content" activePath="/units.html" user={null} onRetry={() => window.location.reload()} busy={!dashboard && !error} showAccessRetry={false} showLogout={false} headerLogo="/observer-assets/observe-logo.png" headerClassName="operations-hero--dashboard" title="All Units" titleId="all-units-title" subtitle="Synthetic, read-only fleet fixtures for local interface testing." headerActions={<Link className="all-units-dashboard-link" href="/index.html"><ObserverIcon name="chart-column" />Dashboard</Link>}>
    {error ? <section className="units-feedback units-feedback--error" role="alert"><ObserverIcon name="wifi-off" /><div><strong>Fixture data could not be loaded.</strong><span>{error}</span></div></section> : null}
    <section className="units-overview" aria-label="Synthetic unit status overview">
      <article className="unit-stat unit-stat--all"><span><ObserverIcon name="table-2" />All units</span><strong>{dashboard?.counters.totalUnits ?? "—"}</strong><small>Read-only synthetic records</small></article>
      <button type="button" className="unit-stat unit-stat--online" onClick={() => update("connection", "online")}><span><ObserverIcon name="activity" />Online</span><strong>{dashboard?.counters.onlineUnits ?? "—"}</strong><small>Sending updates</small></button>
      <button type="button" className="unit-stat unit-stat--offline" onClick={() => update("connection", "offline")}><span><ObserverIcon name="wifi-off" />Offline</span><strong>{dashboard?.counters.offlineUnits ?? "—"}</strong><small>Check connection</small></button>
      <article className="unit-stat"><span>No Data</span><strong>{dashboard?.noDataUnits ?? "—"}</strong><small>No last message in fixture</small></article>
      <article className="unit-stat"><span>Low battery / 0V</span><strong>{dashboard ? dashboard.lowBatteryUnits + dashboard.batteryZeroUnits : "—"}</strong><small>Synthetic readings</small></article>
    </section>
    <section className="units-controls" aria-label="Synthetic unit filters">
      <label className="units-search-control"><span>Search units</span><div><ObserverIcon name="eye" /><input value={filters.search} onChange={(event) => update("search", event.target.value)} placeholder="Name, account, location…" /></div></label>
      <label className="units-select-control"><span>Connection status</span><select value={filters.connection} onChange={(event) => update("connection", event.target.value as UnitFilters["connection"])}><option value="all">All Status</option><option value="offline">Offline (&gt;6h)</option><option value="online">Online</option></select></label>
      <label className="units-select-control"><span>Battery</span><select value={filters.battery} onChange={(event) => update("battery", event.target.value as UnitFilters["battery"])}><option value="all">Battery: All</option><option value="down">Battery Down</option></select></label>
      <label className="units-select-control"><span>Sort by</span><select value={filters.sort} onChange={(event) => update("sort", event.target.value as UnitFilters["sort"])}><option value="name-asc">Unit name A–Z</option><option value="name-desc">Unit name Z–A</option><option value="battery-asc">Battery low–high</option><option value="battery-desc">Battery high–low</option></select></label>
      <button type="button" className="units-reset" onClick={reset}>Reset filters</button>
    </section>
    <section className="fleet-directory" aria-labelledby="synthetic-fleet-title">
      <header className="fleet-directory-toolbar"><div><h2 id="synthetic-fleet-title">Synthetic fleet directory</h2><span>{units.length} of {dashboard?.units.length ?? 0} units</span></div><span className="synthetic-readonly-note">No API access · no saved changes</span></header>
      <div className="units-table-wrap"><table><thead><tr><th>#</th><th>Account</th><th>Unit name</th><th>Status</th><th>Last message</th><th>Location</th><th>Battery</th><th>Offline duration</th></tr></thead><tbody>
        {!dashboard && !error ? <tr><td colSpan={8}><span className="units-table-state">Loading local fixtures…</span></td></tr> : null}
        {units.map((unit, index) => <tr key={String(unit.id)} onClick={() => router.push(`/unit.html?id=${encodeURIComponent(String(unit.id))}`)}><td>{index + 1}</td><td>{formatUnitValue(unit.accountGroup)}</td><td><Link className="unit-detail-link" href={`/unit.html?id=${encodeURIComponent(String(unit.id))}`} onClick={(event) => event.stopPropagation()}><strong>{unit.name}</strong><span>Open details <ObserverIcon name="arrow-left" /></span></Link></td><td><span className={`unit-status ${connection(unit) === "Online" ? "unit-status--online" : "unit-status--offline"}`}>{connection(unit)}</span></td><td>{formatUnitValue(unit.lastMessageTime)}</td><td>{formatUnitValue(unit.location)}</td><td>{formatUnitValue(unit.batteryVolts, " mV")}</td><td>{formatOfflineDuration(unit, now)}</td></tr>)}
        {dashboard && units.length === 0 ? <tr><td colSpan={8}><span className="units-table-state">No units match these filters.<button type="button" onClick={reset}>Clear filters</button></span></td></tr> : null}
      </tbody></table></div>
    </section>
  </OperationalLayout>;
}

function AllUnitsContent() {
  const now = useUnitClock();
  const router = useRouter();
  const { user, loading: sessionLoading, error: sessionError, retry: retrySession } = useReportSession();
  const [dashboard, setDashboard] = useState<FleetDashboard | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadRevision, setReloadRevision] = useState(0);
  const [filters, setFilters] = useState<UnitFilters>(initialUnitFilters);
  const [exporting, setExporting] = useState<ExportFormat | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  // EDIT BY NADA: Preserve the selected fleet status when arriving from a Dashboard summary card.
  useEffect(() => {
    const filterFrame = window.requestAnimationFrame(() => {
      const connection = new URLSearchParams(window.location.search).get("connection");
      if (connection === "online" || connection === "offline") setFilters((current) => ({ ...current, connection }));
    });
    return () => window.cancelAnimationFrame(filterFrame);
  }, []);
  useEffect(() => {
    if (!user || !canAccessUnits(user)) return;
    let active = true;
    // EDIT BY NADA: Data loading begins asynchronously; the derived loading state avoids a synchronous effect update.
    void loadFleetDashboard().then(
      (data) => { if (active) { setDashboard(data); setLoadError(null); } },
      (error: unknown) => { if (active) { setDashboard(null); setLoadError(error instanceof Error ? error.message : "Units could not be loaded."); } },
    );
    return () => { active = false; };
  }, [user, reloadRevision]);

  // EDIT BY NADA: Keep structure visible but never show cached protected data while session access is unverified.
  const visibleDashboard = user && canAccessUnits(user) ? dashboard : null;
  const units = useMemo(() => filteredUnits(visibleDashboard?.units ?? [], filters), [visibleDashboard?.units, filters]);
  const update = <K extends keyof UnitFilters>(key: K, value: UnitFilters[K]) => setFilters((current) => ({ ...current, [key]: value }));
  const reset = () => setFilters(initialUnitFilters);
  // EDIT BY NADA: Keep the existing unit identifier while using Next's internal navigation for the detail route.
  const openUnit = (unit: FleetUnit) => { router.push(`/unit.html?id=${encodeURIComponent(String(unit.id))}`); };
  const exportReport = async (format: ExportFormat) => {
    if(!user || !canAccessUnits(user) || !dashboard)return;
    setExportError(null); setExporting(format);
    try { triggerDownload(await fetchReportFile(dashboardExportUrl(format, filters), format)); }
    catch (error) { setExportError(error instanceof Error ? error.message : "The report export is not available."); }
    finally { setExporting(null); }
  };
  const retry = () => {
    if (sessionError) { retrySession(); return; }
    setLoadError(null); setDashboard(null); setReloadRevision((value) => value + 1);
  };
  const total = visibleDashboard?.counters.totalUnits ?? visibleDashboard?.units.length ?? "—";
  const online = visibleDashboard?.counters.onlineUnits ?? visibleDashboard?.units.filter((unit) => !unit.isOffline).length ?? "—";
  const offline = visibleDashboard?.counters.offlineUnits ?? visibleDashboard?.units.filter((unit) => unit.isOffline).length ?? "—";
  const unavailable = Boolean(user && !canAccessUnits(user));
  const error = sessionError || loadError;
  const loading = sessionLoading || Boolean(user && canAccessUnits(user) && !dashboard && !loadError);

  // EDIT BY NADA: Keep the page-scoped session, data, exports, and unit URL intact while the shared shell owns its Sidebar and Header.
  return <OperationalLayout appId="all-units-app" className="all-units-shell" contentClassName="all-units-content" activePath="/units.html" user={user} onRetry={retry} busy={loading} title="All Units" titleId="all-units-title" subtitle="Find a unit. Check its status. Open the details." headerActions={<div className="all-units-hero-actions"><span className="all-units-user">{user ? user.displayName ?? user.role : "Access not verified"}</span><Link className="all-units-dashboard-link" href="/index.html"><ObserverIcon name="chart-column" />Dashboard</Link></div>}>
      <div className="all-units-backdrop" aria-hidden="true" />
      {unavailable ? <section className="units-feedback units-feedback--error" role="alert"><ObserverIcon name="truck" /><div><strong>Access to units is unavailable.</strong><span>Your account does not have the Units permission.</span></div></section> : null}
      {error ? <section className="units-feedback units-feedback--error" role="alert"><ObserverIcon name="wifi-off" /><div><strong>Units cannot be loaded right now.</strong><span>{error}</span></div><button type="button" className="units-retry" onClick={retry}>Retry</button></section> : null}
      <section className="units-overview" aria-label="Unit status overview">
        <button type="button" className={`unit-stat unit-stat--all ${filters.connection === "all" && filters.battery === "all" ? "is-active" : ""}`} onClick={reset}><span><ObserverIcon name="table-2" />All units</span><strong>{total}</strong><small>All tracked units</small></button>
        <button type="button" className={`unit-stat unit-stat--online ${filters.connection === "online" ? "is-active" : ""}`} onClick={() => update("connection", "online")}><span><ObserverIcon name="activity" />Online</span><strong>{online}</strong><small>Sending updates</small></button>
        <button type="button" className={`unit-stat unit-stat--offline ${filters.connection === "offline" ? "is-active" : ""}`} onClick={() => update("connection", "offline")}><span><ObserverIcon name="wifi-off" />Offline</span><strong>{offline}</strong><small>Check connection</small></button>
      </section>
      <section className="units-controls" aria-label="Unit filters">
        <label className="units-search-control"><span>Search units</span><div><ObserverIcon name="eye" /><input value={filters.search} onChange={(event) => update("search", event.target.value)} placeholder="Name, account, location…" /></div></label>
        <label className="units-select-control"><span>Connection status</span><select value={filters.connection} onChange={(event) => update("connection", event.target.value as UnitFilters["connection"])}><option value="all">All Status</option><option value="offline">Offline (&gt;6h)</option><option value="online">Online</option></select></label>
        <label className="units-select-control"><span>Battery</span><select value={filters.battery} onChange={(event) => update("battery", event.target.value as UnitFilters["battery"])}><option value="all">Battery: All</option><option value="down">Battery Down</option></select></label>
        <label className="units-select-control"><span>Sort by</span><select value={filters.sort} onChange={(event) => update("sort", event.target.value as UnitFilters["sort"])}><option value="name-asc">Unit name A–Z</option><option value="name-desc">Unit name Z–A</option><option value="battery-asc">Battery low–high</option><option value="battery-desc">Battery high–low</option></select></label>
        <button type="button" className="units-reset" onClick={reset} disabled={loading}>Reset filters</button>
      </section>
      <section className="fleet-directory" aria-labelledby="fleet-directory-title">
        <header className="fleet-directory-toolbar"><div><h2 id="fleet-directory-title">Fleet directory</h2><span>{units.length} of {total} units</span></div><div className="fleet-export-actions"><button type="button" onClick={() => void exportReport("xlsx")} disabled={exporting !== null || !visibleDashboard}><ObserverIcon name="file-text" />{exporting === "xlsx" ? "Preparing…" : "Export Excel"}</button><button type="button" onClick={() => void exportReport("pdf")} disabled={exporting !== null || !visibleDashboard}><ObserverIcon name="file-text" />{exporting === "pdf" ? "Preparing…" : "Export PDF"}</button></div></header>
        {exportError ? <p className="units-export-error" role="alert">{exportError}</p> : null}
        <div className="units-table-wrap"><table><thead><tr><th>#</th><th>Account</th><th>Unit name</th><th>Status</th><th>Last message</th><th>Location</th><th>Offline duration</th><th>Battery</th><th>Device battery</th></tr></thead><tbody>
          {loading ? <tr><td colSpan={9}><span className="units-table-state"><ObserverIcon name="activity" />Loading units…</span></td></tr> : null}
          {!loading && units.map((unit, index) => <tr key={String(unit.id)} tabIndex={0} onClick={() => openUnit(unit)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); openUnit(unit); } }}><td>{index + 1}</td><td>{formatUnitValue(unit.accountGroup)}</td><td><strong>{unit.name}</strong><span className="unit-open-hint"><ObserverIcon name="chevron-right" />Open details</span></td><td><span className={`unit-status ${unit.isOffline ? "unit-status--offline" : "unit-status--online"}`}>{connectionLabel(unit)}</span></td><td>{formatUnitValue(unit.lastMessageTime)}</td><td>{formatUnitValue(unit.location)}</td><td>{formatOfflineDuration(unit, now)}</td><td>{formatUnitValue(unit.batteryVolts)}</td><td>{formatUnitValue(unit.deviceBatteryVolts)}</td></tr>)}
          {!loading && !units.length ? <tr><td colSpan={9}><span className="units-table-state"><ObserverIcon name="eye" />No units match these filters.<button type="button" onClick={reset}>Clear filters</button></span></td></tr> : null}
        </tbody></table></div>
      </section>
  </OperationalLayout>;
}
