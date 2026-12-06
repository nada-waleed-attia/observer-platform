"use client";
/* eslint-disable @next/next/no-css-tags, @next/next/no-location-assign-relative-destination */
// EDIT BY NADA: Keep production access and exports intact while presenting local fixtures as read-only unit details.
import { useEffect, useRef, useState } from "react";
import AllUnitsSidebar from "@/features/all-units/AllUnitsSidebar";
import WorkspaceHeader from "@/features/operations/WorkspaceHeader";
import ObserverIcon from "@/features/observer-reports/ObserverIcon";
import { isDevelopmentJsonMode } from "@/features/preview-data/dataMode";
import { developmentJsonProvider } from "@/features/preview-data/developmentJsonProvider";
import type { FleetUnit } from "@/features/observer-reports/report-api";
import { useUnitClock } from "@/features/all-units/useUnitClock";
import { loadUnit as loadBackendUnit, readUnitAccess, unitExportUrl, unitFields, unitIdFromSearch, formatOfflineDuration, type AccessResult, type Unit, type UnitResult } from "./unit-api";

type State = { phase: "loading" | "ready" | "error"; unit: Unit | null; error: string };
type PageResult = UnitResult | Extract<AccessResult, { kind: "redirect" }>;
type Metric = { label: string; value: string; icon: string; variant?: string };

function fromSyntheticFixture(unit: FleetUnit): Unit {
  const noData = Boolean(unit.noData || !unit.lastMessageTime);
  const millivolts = unit.batteryVolts == null ? null : Number(unit.batteryVolts);
  return {
    id: String(unit.id),
    name: unit.name,
    accountGroup: unit.accountGroup,
    deviceType: unit.deviceType,
    status: noData ? "No Data" : unit.isOffline ? "Offline" : "Online",
    isOffline: unit.isOffline ?? null,
    noData,
    lastMessageTime: unit.lastMessageTime,
    lastMessageAt: unit.lastMessageAt,
    offlineDays: unit.offlineDays,
    offlineDurationHours: unit.offlineDurationHours,
    location: unit.location,
    batteryVolts: millivolts == null ? null : millivolts / 1000,
    batteryStatus: unit.batteryStatus,
    signalStrength: unit.signalStrength,
    batterySource: "—",
    deviceBatteryVolts: null,
    hasMileage: null,
    hasFuel: null,
  };
}

function UnitMetric({ label, value, icon, variant }: Metric) {
  return <article className={`unit-detail-metric${variant ? ` unit-detail-metric--${variant}` : ""}`}>
    <span className="unit-detail-metric-icon"><ObserverIcon name={icon} /></span>
    <div><p>{label}</p><strong>{value || "—"}</strong></div>
  </article>;
}

export default function UnitDetail() { return <UnitContent />; }
function UnitContent() {
  const now = useUnitClock();
  const [state, setState] = useState<State>({ phase: "loading", unit: null, error: "" });
  const id = useRef<string | null>(null);
  const request = useRef<Promise<PageResult> | null>(null);
  useEffect(() => {
    let active = true;
    // EDIT BY NADA: Read the top-level URL once per full page visit, matching the original URLSearchParams.get('id') behavior.
    const timer = setTimeout(() => {
      id.current = unitIdFromSearch(window.location.search);
      if (!id.current) {
        setState({ phase: "error", unit: null, error: "No unit id provided in URL (?id=...)" });
        return;
      }
      request.current ??= isDevelopmentJsonMode()
        ? developmentJsonProvider.loadUnit(id.current).then<PageResult>(unit => unit
          ? { kind: "unit", unit: fromSyntheticFixture(unit) }
          : { kind: "error", error: `Synthetic unit ${id.current} is not available in the local fixture.` })
        : readUnitAccess().then<PageResult>(async access => {
          if (access.kind === "redirect") return access;
          const result = await loadBackendUnit(id.current);
          return result;
        });
      void request.current.then(result => {
        if (!active) return;
        if (result.kind === "redirect") { window.location.assign(result.destination); return; }
        if (result.kind === "error") { setState({ phase: "error", unit: null, error: result.error }); return; }
        setState({ phase: "ready", unit: result.unit, error: "" });
      }, () => { if (active) setState({ phase: "error", unit: null, error: "Error loading unit data" }); });
    }, 0);
    return () => { active = false; clearTimeout(timer); };
  }, []);
  const sourceFields = state.unit ? unitFields(state.unit) : null;
  // EDIT BY NADA: Missing readings are unknown, not a fake zero, connection status, sensor absence or literal undefined voltage.
  const fields = sourceFields && state.unit ? { ...sourceFields, statusClass:state.unit.status === "Offline" ? "offline" : state.unit.status === "No Data" ? "no-data" : "online",
    ...Object.fromEntries(([
      ["name","name"],["account","accountGroup"],["status","status"],["lastMessage","lastMessageTime"],
      ["offlineDays","offlineDays"],["location","location"],["battery","batteryVolts"],["deviceBattery","deviceBatteryVolts"],
      ["batterySource","batterySource"],["mileage","hasMileage"],["fuel","hasFuel"]
    ] as const).map(([view,field])=>[view,state.unit![field]==null?"—":sourceFields[view]]))
  , batterySource: state.unit.batterySource == null ? "—" : sourceFields.batterySource,
    mileage: state.unit.hasMileage == null ? "—" : sourceFields.mileage,
    fuel: state.unit.hasFuel == null ? "—" : sourceFields.fuel
  } : null;
  const exportUnit = () => { const url = unitExportUrl(id.current); if (url && state.phase === "ready") window.location.assign(url); };
  const connectionMetrics: Metric[] = fields && state.unit ? [
    { label: "Connection status", value: fields.status, icon: fields.status === "Online" ? "activity" : "wifi-off", variant: fields.statusClass },
    { label: "Last message", value: fields.lastMessage, icon: "message-square" },
    { label: "Offline duration", value: formatOfflineDuration(state.unit, now), icon: "activity" },
    { label: "Last known location", value: fields.location, icon: "globe" },
    { label: "Device type", value: state.unit.deviceType ?? "—", icon: "truck" },
    { label: "Unit ID", value: state.unit.id ?? "—", icon: "file-text" },
  ] : [];
  const powerMetrics: Metric[] = fields ? [
    { label: "Vehicle battery", value: fields.battery, icon: "battery", variant: fields.batteryZero ? "alert" : undefined },
    { label: "Device battery", value: fields.deviceBattery, icon: "battery" },
    { label: "Battery data source", value: fields.batterySource, icon: "file-text" },
    { label: "Mileage sensor", value: fields.mileage, icon: "activity" },
    { label: "Fuel sensor", value: fields.fuel, icon: "activity" },
  ] : [];
  return <main id="operations-app" className="preview-shell operations-app unit-detail-app" lang="en" dir="ltr">
    <link rel="stylesheet" href="/observer-assets/shell.css" /><link rel="stylesheet" href="/observer-assets/all-units.css" /><link rel="stylesheet" href="/observer-assets/operations.css" /><link rel="stylesheet" href="/observer-assets/empty-ui.css" />
    <AllUnitsSidebar user={null} busy={state.phase==="loading"} onRetry={()=>window.location.reload()} activePath="/units.html" showAccessRetry={!isDevelopmentJsonMode()} showLogout={!isDevelopmentJsonMode()} />
    <section className="operations-content"><WorkspaceHeader title="Unit Detail" subtitle="Identity, connection, location, battery and sensor availability." logoSrc="/observer-assets/observe-logo.png" className="operations-hero--dashboard" />
    <div className="operations-toolbar unit-detail-toolbar"><button className="back-btn" onClick={() => window.location.assign("/units.html")}>← Back to Units</button><button className="excel-btn" disabled={state.phase!=="ready" || isDevelopmentJsonMode()} onClick={exportUnit}>Export Unit Report</button></div>
      <div id="loading" role="status" style={{ display: state.phase === "loading" ? undefined : "none" }}>Loading unit data...</div>
      <div id="error-box" role={state.phase === "error" ? "alert" : undefined}>{state.error}</div>
      <div id="content">
        <section className="unit-detail-identity" aria-label="Unit identity">
          <div className="unit-detail-identity-icon"><ObserverIcon name="truck" /></div>
          <div className="unit-detail-identity-copy"><p>UNIT PROFILE</p><h2 id="u-name">{fields?.name ?? "—"}</h2><span id="u-account">{fields?.account ?? "—"}</span></div>
          <span className={`unit-status unit-status--${fields?.statusClass ?? "unknown"}`} id="u-status-badge">{fields?.status ?? "Loading"}</span>
        </section>
        {isDevelopmentJsonMode() && state.phase === "ready" ? <p className="unit-detail-readonly">Synthetic fixture · read-only · no API requests or saved changes</p> : null}
        <section className="unit-detail-section" aria-labelledby="unit-connection-heading">
          <header><span><ObserverIcon name="activity" /></span><div><h2 id="unit-connection-heading">Connection overview</h2><p>Latest fixture readings for this unit</p></div></header>
          <div className="unit-detail-grid">{connectionMetrics.map((metric) => <UnitMetric key={metric.label} {...metric} />)}</div>
        </section>
        <section className="unit-detail-section" aria-labelledby="unit-power-heading">
          <header><span><ObserverIcon name="battery" /></span><div><h2 id="unit-power-heading">Power &amp; sensors</h2><p>Battery values and sensor availability</p></div></header>
          <div className="unit-detail-grid unit-detail-grid--power">{powerMetrics.map((metric) => <UnitMetric key={metric.label} {...metric} />)}</div>
        </section>
      </div>
    </section></main>;
}
