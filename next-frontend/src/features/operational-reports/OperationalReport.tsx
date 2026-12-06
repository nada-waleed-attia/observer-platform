"use client";
// EDIT BY NADA: Shared React screen for the three existing operational report views.
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import OperationalLayout from "@/features/operations/OperationalLayout";
import ObserverIcon from "@/features/observer-reports/ObserverIcon";
import { ReportSessionProvider, useReportSession } from "@/features/observer-reports/ReportSession";
import { canAccessUnits, loadFleetDashboard, type FleetUnit } from "@/features/observer-reports/report-api";
import { batteryReading, filteredOperationalUnits, initialOperationalFilters, isBatteryDown, type OperationalFilters, type OperationalKind, values } from "./operational-data";
import { isDevelopmentJsonMode } from "@/features/preview-data/dataMode";
import { developmentJsonProvider } from "@/features/preview-data/developmentJsonProvider";

const copy = { offline: { title: "Offline Units", subtitle: "Units that have not sent a message for more than 12 hours, including last-seen information, location and offline duration." }, battery: { title: "Battery", subtitle: "Units reporting 0 V or a battery reading below 8000 V." }, sensors: { title: "Sensor Overview", subtitle: "Show all sensor values across all units" } } as const;
export default function OperationalReport({ kind }: { kind: OperationalKind }) { return isDevelopmentJsonMode() && kind !== "sensors" ? <DevelopmentOperationalReport kind={kind} /> : <ReportSessionProvider><OperationalReportContent kind={kind} /></ReportSessionProvider>; }
// EDIT BY NADA: Local Offline and Battery routes browse centralized synthetic fixtures read-only, without creating a session or API fallback.
function DevelopmentOperationalReport({ kind }: { kind: Extract<OperationalKind, "offline" | "battery"> }) {
  const [units, setUnits] = useState<FleetUnit[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState<OperationalFilters>(initialOperationalFilters);
  const [revision, setRevision] = useState(0);
  const requestInFlight = useRef(false);
  const [revalidating, setRevalidating] = useState(false);
  useEffect(() => {
    let active = true;
    requestInFlight.current = true;
    void developmentJsonProvider.loadDashboard().then(
      (data) => { if (active) { setUnits(data.units); setLoaded(true); setError(""); } },
      (cause: unknown) => { if (active) { setLoaded(true); setError(cause instanceof Error ? cause.message : "Synthetic fleet fixtures could not be loaded."); } },
    ).finally(() => { if (active) { requestInFlight.current = false; setRevalidating(false); } });
    return () => { active = false; };
  }, [revision]);
  const rows = useMemo(() => filteredOperationalUnits(units, kind, filters), [units, kind, filters]);
  const update = <K extends keyof OperationalFilters>(key: K, value: OperationalFilters[K]) => setFilters((current) => ({ ...current, [key]: value }));
  const activePath = kind === "battery" ? "/battery.html" : "/offline-units.html";
  const reset = () => setFilters(initialOperationalFilters);
  const retry = () => { if (requestInFlight.current) return; setError(""); setRevalidating(true); setRevision((value) => value + 1); };

  return <OperationalLayout className="operational-report-app" contentClassName="operational-content" activePath={activePath} user={null} onRetry={retry} busy={(!loaded && !error) || revalidating} showAccessRetry={false} showLogout={false} title={copy[kind].title} subtitle={copy[kind].subtitle} headerActions={<Link href="/index.html" prefetch={false}><ObserverIcon name="layout-dashboard" />Dashboard</Link>}>
    {error ? <section className="operational-feedback" role="alert"><strong>Fixture data could not be loaded.</strong><span>{error}</span></section> : null}
    <p className="synthetic-readonly-note">Read-only synthetic fixture data · no API access · no saved changes</p>
    <section className="operations-toolbar operational-controls" aria-label={`${copy[kind].title} filters`}>
      <label>Search<input value={filters.search} onChange={(event) => update("search", event.target.value)} placeholder="Unit, account, location…" /></label>
      <label>Sort by<select value={filters.sort} onChange={(event) => update("sort", event.target.value as OperationalFilters["sort"])}><option value="name">Unit name</option><option value="account">Account</option><option value="battery">Battery</option></select></label>
      <button type="button" onClick={reset}>Reset filters</button>
    </section>
    <section className="operations-panel operational-directory">
      <header><div><h2>{copy[kind].title}</h2><span>{rows.length} unit{rows.length === 1 ? "" : "s"}</span></div></header>
      <div className="operational-table"><table><thead><tr><th>Account</th><th>Unit name</th>{kind === "offline" ? <><th>Last message</th><th>Location</th><th>Offline days</th></> : <><th>Battery</th><th>Internal battery</th><th>Reading status</th></>}</tr></thead><tbody>
        {(!loaded || (revalidating && rows.length === 0)) && !error ? <tr><td colSpan={5}>Loading local fixtures…</td></tr> : null}
        {rows.map((unit) => <tr key={String(unit.id)}><td>{unit.accountGroup || "—"}</td><td><strong>{unit.name}</strong></td>{kind === "offline" ? <><td>{unit.lastMessageTime || "—"}</td><td>{unit.location || "—"}</td><td>{unit.offlineDays ?? "—"}</td></> : <><td>{batteryReading(unit) ?? "—"}</td><td>{unit.deviceBatteryVolts ?? "—"}</td><td>{unit.batteryStatus === "no_data" ? "No data" : batteryReading(unit) === 0 ? "Zero" : isBatteryDown(unit) ? "Low" : "—"}</td></>}</tr>)}
        {loaded && !error && rows.length === 0 ? <tr><td colSpan={5}>No units match the current filters.</td></tr> : null}
      </tbody></table></div>
    </section>
  </OperationalLayout>;
}
function OperationalReportContent({ kind }: { kind: OperationalKind }) {
  const router = useRouter();
  const { user, loading: sessionLoading, error: sessionError, retry: retrySession } = useReportSession();
  const [loaded,setLoaded]=useState(false);
  const [units, setUnits] = useState<FleetUnit[]>([]); const [error, setError] = useState(""); const [revision, setRevision] = useState(0); const [filters, setFilters] = useState<OperationalFilters>(initialOperationalFilters);
  const [revalidating, setRevalidating] = useState(false);
  const requestInFlight = useRef(false);
  const requestController = useRef<AbortController | null>(null);
  useEffect(() => {
    if (!user || !canAccessUnits(user)) return;
    let live = true;
    const controller = new AbortController();
    requestController.current = controller;
    requestInFlight.current = true;
    void loadFleetDashboard(controller.signal).then((data) => {
      if (live) { setUnits(data.units); setLoaded(true); setError(""); }
    }, (cause: unknown) => {
      if (live && !(cause instanceof Error && cause.name === "AbortError")) { setLoaded(true); setError(cause instanceof Error ? cause.message : "Report data is unavailable."); }
    }).finally(() => {
      if (requestController.current === controller) {
        requestController.current = null;
        requestInFlight.current = false;
      }
      if (live) setRevalidating(false);
    });
    return () => {
      live = false;
      controller.abort();
      if (requestController.current === controller) {
        requestController.current = null;
        requestInFlight.current = false;
      }
    };
  }, [user, revision]);
  const visibleUnits = useMemo(() => user && canAccessUnits(user) ? units : [], [user,units]);
  const rows = useMemo(() => filteredOperationalUnits(visibleUnits, kind, filters), [visibleUnits, kind, filters]); const allowed = Boolean(user && canAccessUnits(user)); const loading = sessionLoading || (allowed && !loaded && !error) || (allowed && revalidating);
  const update = <K extends keyof OperationalFilters>(key: K, value: OperationalFilters[K]) => setFilters((current) => ({ ...current, [key]: value }));
  const retry = () => { if (sessionError) retrySession(); else { if (requestInFlight.current) return; setError(""); setRevalidating(true); setRevision((value) => value + 1); } };
  // EDIT BY NADA: Preserve the established detail query while avoiding a document reload for an internal route.
  const detail = (unit: FleetUnit) => router.push(`/unit.html?id=${encodeURIComponent(String(unit.id))}`);
  // EDIT BY NADA: The report's existing session, Units permission, filters, and detail URL stay local; only duplicated shell markup is shared.
  const activePath = kind === "battery" ? "/battery.html" : kind === "offline" ? "/offline-units.html" : "/sensor-overview.html";
  return <OperationalLayout className="operational-report-app" contentClassName="operational-content" activePath={activePath} user={user} onRetry={retry} busy={loading} title={copy[kind].title} subtitle={copy[kind].subtitle}>
    {!allowed && !sessionLoading ? <section className="operational-feedback"><strong>Access to units is unavailable.</strong><span>{sessionError || "Your account does not have the Units permission."}</span><button onClick={retry}>Retry</button></section> : null}
    {<><section className="operations-toolbar operational-controls"><label>Search<input value={filters.search} onChange={(event) => update("search", event.target.value)} placeholder="Unit, account, location…" /></label>{kind === "sensors" ? <label>Account<select value={filters.account} onChange={(event) => update("account", event.target.value)}><option value="all">All accounts</option>{values(visibleUnits, "accountGroup").map((value) => <option key={value}>{value}</option>)}</select></label> : null}{kind === "sensors" ? <label>Device type<select value={filters.deviceType} onChange={(event) => update("deviceType", event.target.value)}><option value="all">All device types</option>{values(units, "deviceType").map((value) => <option key={value}>{value}</option>)}</select></label> : null}<label>Sort by<select value={filters.sort} onChange={(event) => update("sort", event.target.value as OperationalFilters["sort"])}><option value="name">Unit name</option><option value="account">Account</option>{kind !== "offline" ? <option value="battery">Battery</option> : null}</select></label><button onClick={() => setFilters(initialOperationalFilters)}>Reset filters</button></section>
    <section className="operations-panel operational-directory"><header><div><h2>{copy[kind].title}</h2><span>{rows.length} unit{rows.length === 1 ? "" : "s"}</span></div></header>{error && <div className="operational-state"><strong>Data cannot be loaded.</strong><span>{error}</span><button onClick={retry}>Retry</button></div>}<div className="operational-table"><table><thead><tr><th>Account</th><th>Unit name</th>{kind === "offline" ? <><th>Last message</th><th>Location</th><th>Offline days</th></> : null}{kind === "battery" ? <><th>Battery</th><th>Internal battery</th><th>Reading status</th></> : null}{kind === "sensors" ? <><th>Device type</th><th>Internal battery</th><th>Battery</th><th>Mileage</th><th>Total fuel</th><th>Fuel %</th><th>Tank capacity</th></> : null}</tr></thead><tbody>{loading && !rows.length ? <tr><td colSpan={kind === "sensors" ? 9 : 5}>Loading report…</td></tr> : rows.map((unit) => <tr key={String(unit.id)} tabIndex={0} onClick={() => detail(unit)}><td>{unit.accountGroup || "—"}</td><td><strong>{unit.name}</strong></td>{kind === "offline" ? <><td>{unit.lastMessageTime || "—"}</td><td>{unit.location || "—"}</td><td>{unit.offlineDays ?? "—"}</td></> : null}{kind === "battery" ? <><td>{batteryReading(unit) ?? "—"}</td><td>{unit.deviceBatteryVolts ?? "—"}</td><td>{unit.batteryStatus === "no_data" ? "No data" : batteryReading(unit) === 0 ? "Zero" : isBatteryDown(unit) ? "Low" : "—"}</td></> : null}{kind === "sensors" ? <><td>{unit.deviceType || "—"}</td><td>{unit.deviceBatteryVolts ?? "—"}</td><td>{unit.batteryVolts ?? "—"}</td><td>{unit.mileageSensor ?? "—"}</td><td>{unit.totalFuel ?? "—"}</td><td>{unit.fuelPercentage ?? "—"}</td><td>{unit.tankCapacity ?? "—"}</td></> : null}</tr>)}{!loading && !rows.length ? <tr><td colSpan={kind === "sensors" ? 9 : 5}>No units match the current filters.</td></tr> : null}</tbody></table></div></section></>}</OperationalLayout>;
}
