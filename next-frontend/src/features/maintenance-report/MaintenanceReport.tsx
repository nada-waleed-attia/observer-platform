"use client";
/* eslint-disable @next/next/no-img-element, @next/next/no-css-tags */
// EDIT BY NADA: Modern operations workspace presentation; preserve all existing report API and form behavior.
import { useCallback, useEffect, useRef, useState, type FormEvent, type RefObject } from "react";
import Script from "next/script";
import AllUnitsSidebar from "@/features/all-units/AllUnitsSidebar";
import EmptyRecord from "@/features/operations/EmptyRecord";
import ObserverIcon from "@/features/observer-reports/ObserverIcon";
import { isDevelopmentJsonMode } from "@/features/preview-data/PreviewDataProvider";
import * as api from "./maintenance-report-api";
import styles from "./maintenance-report-preview.module.css";

type Scanner = { start(camera: { facingMode: string }, options: { fps: number; qrbox: { width: number; height: number } }, success: (text: string) => void, miss: () => void): Promise<void>; stop(): Promise<void>; clear(): void };
type ScannerWindow = Window & { Html5Qrcode?: new (id: string) => Scanner };
const emptyMessage = (icon: string, message: string) => <div className="operations-state empty" role={icon === "⚠️" ? "alert" : "status"}><ObserverIcon name={icon === "⚠️" ? "wifi-off" : "clipboard-list"} /><span>{message}</span></div>;
// EDIT BY NADA: This workspace uses only the existing maintenance-report API methods and authenticated session.
export type ReportClient = Pick<typeof api, "readUser"|"loadCompanies"|"loadReports"|"loadUnits"|"deleteReport"|"createReport"|"pdfUrl">;
export default function MaintenanceReport({client=api}:{client?:ReportClient}={}) { return <Workspace client={client} />; }
function Workspace({client}:{client:ReportClient}) {
  const [user, setUser] = useState<api.User | null>(null), [companies, setCompanies] = useState<api.Company[]>([]);
  const [reports, setReports] = useState<api.Report[]>([]), [filters, setFilters] = useState(api.emptyFilters);
  const [loading, setLoading] = useState(true), [listError, setListError] = useState(false);
  const [open, setOpen] = useState(false), [header, setHeader] = useState(api.emptyHeader), [rows, setRows] = useState<api.Vehicle[]>([]);
  // EDIT BY NADA: Reopening resets native file inputs/previews too; searching applies only after the original debounced refresh.
  const [formVersion, setFormVersion] = useState(0), [appliedSearch, setAppliedSearch] = useState("");
  const [formError, setFormError] = useState(""), [saving, setSaving] = useState(false), [scanTarget, setScanTarget] = useState<number | null>(null);
  const [success, setSuccess] = useState(""), [scannerLoading, setScannerLoading] = useState(!isDevelopmentJsonMode());
  const page = useRef<HTMLElement | null>(null), counter = useRef(0), revision = useRef(0), saveLock = useRef(false);
  const activeCompany = useRef(""), filtersRef = useRef(filters), searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refresh = useCallback(async (value: api.Filters) => {
    const current = ++revision.current;
    setLoading(true); setListError(false);
    try { const data = await client.loadReports(value); if (current === revision.current) { setReports(data); setAppliedSearch(filtersRef.current.search); } }
    catch { if (current === revision.current) { setReports([]); setListError(true); } }
    finally { if (current === revision.current) setLoading(false); }
  }, [client]);
  useEffect(() => {
    let live = true;
    const cancelRefresh = () => { revision.current++; };
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const currentUser = await client.readUser(); if (!live) return; setUser(currentUser);
          try { const data = await client.loadCompanies(); if (!live) return; setCompanies(data); } catch { /* EDIT BY NADA: As in production, company lookup failure leaves the existing empty selectors; no fake companies. */ }
          if (live) await refresh(filtersRef.current);
        } catch { if (live) { setListError(true); setLoading(false); } }
      })();
    }, 0);
    return () => { live = false; clearTimeout(timer); cancelRefresh(); if (searchTimer.current) clearTimeout(searchTimer.current); };
  }, [refresh,client]);
  useEffect(() => {
    const document = page.current?.ownerDocument;
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); setScanTarget(null); } };
    document?.addEventListener("keydown", close);
    return () => document?.removeEventListener("keydown", close);
  }, []);
  const updateRow = useCallback((key: number, patch: Partial<api.Vehicle>) => setRows(previous => previous.map(row => row.key === key ? { ...row, ...patch } : row)), []);
  const decoded = useCallback((key: number, imei: string) => updateRow(key, { imei }), [updateRow]);
  const closeCamera = useCallback(() => setScanTarget(null), []);
  function loadRowUnits(key: number, companyId: string) {
    if (!companyId) return;
    void client.loadUnits(companyId).then(units => { if (activeCompany.current === companyId) updateRow(key, { units }); }).catch(() => { /* EDIT BY NADA: Keep the original empty selector on lookup failure; manual entry remains available. */ });
  }
  function newReport() {
    if(!user)return;
    const companyId = user?.role !== "admin" && companies.length === 1 ? String(companies[0].id) : "";
    activeCompany.current = companyId; counter.current = 1;
    setSuccess(""); setFormVersion(previous => previous + 1); setHeader({ ...api.emptyHeader, companyId }); setRows([api.vehicle(0)]); setFormError(""); setOpen(true);
    loadRowUnits(0, companyId);
  }
  function addRow() {
    const row = api.vehicle(counter.current++); setRows(previous => [...previous, row]); loadRowUnits(row.key, header.companyId);
  }
  function changeCompany(companyId: string) {
    activeCompany.current = companyId; setHeader(previous => ({ ...previous, companyId }));
    setRows(previous => previous.map(row => ({ ...row, units: [], unitId: "", unitName: "" })));
    rows.forEach(row => loadRowUnits(row.key, companyId));
  }
  function removeRow(key: number) {
    if (rows.length <= 1) { window.alert("A report must include at least one vehicle."); return; }
    setRows(previous => previous.filter(row => row.key !== key).map((row, index) => ({ ...row, label: index + 1 })));
    if (scanTarget === key) setScanTarget(null);
  }
  function changeFilter(patch: Partial<api.Filters>, search = false) {
    const value = { ...filtersRef.current, ...patch }; filtersRef.current = value; setFilters(value);
    if (search) { if (searchTimer.current) clearTimeout(searchTimer.current); searchTimer.current = setTimeout(() => void refresh(filtersRef.current), 250); }
    else void refresh(value);
  }
  async function removeReport(id: string) {
    if (!window.confirm("Permanently delete this report?")) return;
    try { const data = await client.deleteReport(id); if (data.success) { setSuccess("Report deleted successfully."); await refresh(filtersRef.current); } else window.alert(api.errorMessage(data.error, "Unable to delete the report.")); }
    catch { window.alert("Unable to delete the report."); }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!user || saveLock.current) return; setFormError("");
    let form: FormData;
    try { form = api.buildForm(header, rows); } catch (cause) { setFormError(api.errorMessage(cause instanceof Error ? cause.message : "", "Unable to save the report.")); return; }
    saveLock.current = true; setSaving(true);
    try {
      const data = await client.createReport(form);
      if (!data.success) { setFormError(api.errorMessage(data.error, "Unable to save the report.")); return; }
      setOpen(false); setSuccess("Report saved successfully."); await refresh(filtersRef.current);
    } catch { setFormError("Unable to connect to the server."); }
    finally { saveLock.current = false; setSaving(false); }
  }
  const shown = api.searchReports(reports, appliedSearch), admin = user?.role === "admin";
  return <main ref={page} id="operations-app" lang="en" dir="ltr" className={`preview-shell operations-app maintenance-report-app ${styles.previewReport}`}>
    <link rel="stylesheet" href="/observer-assets/shell.css" /><link rel="stylesheet" href="/observer-assets/all-units.css" /><link rel="stylesheet" href="/observer-assets/operations.css" /><link rel="stylesheet" href="/observer-assets/empty-ui.css" />
    {!isDevelopmentJsonMode() ? <Script src="https://cdnjs.cloudflare.com/ajax/libs/html5-qrcode/2.3.8/html5-qrcode.min.js" strategy="afterInteractive" onReady={() => setScannerLoading(false)} onError={() => setScannerLoading(false)} /> : null}
    <AllUnitsSidebar user={user} onRetry={() => { if (!user) window.location.reload(); else void refresh(filtersRef.current); }} busy={loading && !user} activePath="/operation-report.html" showAccessRetry={!isDevelopmentJsonMode()} showLogout={!isDevelopmentJsonMode()} />
    <section className={`${styles.page} operations-content maintenance-report-content`} lang="en" dir="ltr">
       <section className={styles.hero} aria-labelledby="operation-report-title"><div className={styles.heroCopy}><span>FIELD SERVICE · DEVICE HISTORY</span><h1 id="operation-report-title">Operation Report</h1><p>Track inspections and device replacements, with a complete record for every vehicle.</p><button className="new-btn" disabled={!user} title={!user ? "Sign in to create an Operation Report" : undefined} onClick={newReport}><ObserverIcon name="clipboard-list" />New Operation Report</button></div><div className={styles.art} aria-hidden="true"><i /><b><ObserverIcon name="wrench" /></b><em><ObserverIcon name="clipboard-list" /></em><strong><ObserverIcon name="truck" /></strong></div></section>
      <div className={styles.listHeading}><h2>Operation history</h2><span>{reports.length} {reports.length === 1 ? "report" : "reports"}</span></div>
      {success && <div className="maintenance-report-success" role="status"><ObserverIcon name="clipboard-check" />{success}</div>}
      <div className="operations-toolbar filters"><label style={{ display: user && !admin ? "none" : undefined }} htmlFor="filter-company">Company<select id="filter-company" value={filters.companyId} style={{ display: user && !admin ? "none" : undefined }} onChange={event => changeFilter({ companyId: event.target.value })}><option value="">All companies</option>{companies.map(company => <option key={company.id} value={company.id}>{company.name}</option>)}</select></label><label htmlFor="filter-search">Search reports<input type="text" id="filter-search" placeholder="Search company, vehicle or report number…" value={filters.search} onChange={event => changeFilter({ search: event.target.value }, true)} /></label><label htmlFor="filter-date-from">From date<input type="date" id="filter-date-from" title="From date" value={filters.from} onChange={event => changeFilter({ from: event.target.value })} /></label><label htmlFor="filter-date-to">To date<input type="date" id="filter-date-to" title="To date" value={filters.to} onChange={event => changeFilter({ to: event.target.value })} /></label><button className="refresh-btn" onClick={() => void refresh(filtersRef.current)}><ObserverIcon name="activity" />Refresh reports</button></div>
      <div className="operations-grid reports" id="reports-list" aria-busy={loading}>{loading ? emptyMessage("◌", "Loading…") : listError ? emptyMessage("⚠️", "Unable to load reports.") : !reports.length ? emptyMessage("🗂️", "No Operation Reports yet.") : !shown.length ? emptyMessage("🔍", "No reports match your search.") : shown.map(report => <article className="operation-card report-card" key={report._id}><div className="report-header"><small className="report-number">{api.text(report.reportNumber)}</small><span className="report-meta">{report.maintenanceDate ? new Date(report.maintenanceDate).toLocaleDateString("en-GB") : "-"}</span></div><h2 className="report-company">{api.text(report.companyName)}</h2>{report.result?<p className="report-fixture-result">{report.result}</p>:null}<div className="report-devices">{(report.items || []).map((item, index) => <div className="swap-row" key={index}><b>{api.text(item.unitName)}</b><span dir="ltr">Removed: {item.oldImei || "—"}</span><span dir="ltr">Replacement: {item.imei || "—"}</span></div>)}</div><footer className="report-footer"><span className="report-meta">Technician: {report.employeeName || "-"} · Created by: {report.createdByName || "-"}{report.photoCount ? ` · ${report.photoCount} photo${report.photoCount === 1 ? "" : "s"}` : ""}</span><div className="operation-card-actions report-actions"><button className="btn-sm btn-pdf" onClick={() => window.open(client.pdfUrl(report._id), "_blank")}><ObserverIcon name="eye" />View report</button><button className="btn-sm btn-pdf" onClick={() => window.open(client.pdfUrl(report._id, true), "_blank")}><ObserverIcon name="file-text" />Download PDF</button><button className="btn-sm btn-del" disabled={isDevelopmentJsonMode() && !report.canDelete} title={isDevelopmentJsonMode() && !report.canDelete ? "Immutable Development fixture report" : undefined} onClick={() => void removeReport(report._id)}>Delete</button></div></footer></article>)}</div>
      {(loading||listError||!shown.length)&&<div className="maintenance-report-empty-structure"><EmptyRecord title="Operation Report structure" fields={["Report number","Company","Operation date","Technician","Created by"]} actions={["View PDF","Download PDF","Delete"]} /><div className="maintenance-report-table-wrap"><table className="maintenance-report-table"><thead><tr><th>Vehicle</th><th>Removed device</th><th>Replacement device</th></tr></thead><tbody><tr><td colSpan={3}>{loading?"Loading operation vehicles…":"No operation vehicles available."}</td></tr></tbody></table></div></div>}
    </section>
    <div className="operations-modal modal" id="report-modal" lang="en" dir="ltr" role="dialog" aria-modal="true" aria-labelledby="operation-report-form-title" style={{ display: open ? "grid" : "none" }} onClick={event => { if (event.target === event.currentTarget) setOpen(false); }}><section className="modal-content"><div className="modal-header"><div><h2 id="operation-report-form-title">New Operation Report</h2><p>Record the removed device and its replacement, then add technician details.</p></div><button className="operations-close close-btn" aria-label="Close Operation Report form" onClick={() => setOpen(false)}>×</button></div><div className="operations-form-error error-box" id="form-error" style={{ display: formError ? "block" : "none" }} role={formError ? "alert" : undefined}>{formError}</div>
      <form key={formVersion} id="report-form" onSubmit={submit}><div className="field-row"><div className="field"><label htmlFor="f-company">Company shown on the report *</label><select id="f-company" required value={header.companyId} disabled={!admin && companies.length === 1} onChange={event => changeCompany(event.target.value)}><option value="">Select a company…</option>{companies.map(company => <option key={company.id} value={company.id}>{company.name}</option>)}</select></div><div className="field"><label htmlFor="f-date">Operation date *</label><input type="date" id="f-date" required value={header.maintenanceDate} onChange={event => setHeader(previous => ({ ...previous, maintenanceDate: event.target.value }))} /></div></div>
        <div className="section-label"><ObserverIcon name="wrench" />Devices</div><div className="vehicles-box"><div id="vehicle-rows">{rows.map(row => <VehicleRow key={row.key} row={row} update={updateRow} remove={removeRow} scan={setScanTarget} scannerLoading={scannerLoading} />)}</div><button type="button" className="add-vehicle-btn" onClick={addRow}>＋ Add vehicle</button></div>
        <div className="section-label">Technician details</div><div className="field-row"><div className="field"><label htmlFor="f-employee-name">Employee name *</label><input type="text" id="f-employee-name" required placeholder="Maintenance technician's name" value={header.employeeName} onChange={event => setHeader(previous => ({ ...previous, employeeName: event.target.value }))} /></div><div className="field"><label htmlFor="f-job-title">Job title *</label><input type="text" id="f-job-title" required placeholder="e.g. Maintenance technician" value={header.jobTitle} onChange={event => setHeader(previous => ({ ...previous, jobTitle: event.target.value }))} /></div></div><button type="submit" className="submit-btn" id="submit-btn" disabled={saving}>{saving ? "Saving…" : "Save report"}</button>
      </form></section></div>
    <div className={`operations-modal scan-modal-overlay${scanTarget !== null ? " open" : ""}`} id="scan-modal-overlay" lang="en" dir="ltr" role="dialog" aria-modal="true" aria-labelledby="maintenance-report-scan-title" style={{ display: scanTarget !== null ? "grid" : "none" }}><section className="scan-modal-box"><h2 id="maintenance-report-scan-title">{isDevelopmentJsonMode() ? "Select a simulated device identifier" : "Scan the IMEI barcode or QR code"}</h2><div id="scan-reader" />{scanTarget !== null && (isDevelopmentJsonMode() ? <DevelopmentScan decoded={(value) => decoded(scanTarget, value)} close={closeCamera} /> : <Camera target={scanTarget} documentRef={page} decoded={decoded} close={closeCamera} />)}<div className="scan-modal-actions"><button type="button" onClick={closeCamera}>Cancel</button></div></section></div>
  </main>;
}

function DevelopmentScan({ decoded, close }: { decoded: (value: string) => void; close: () => void }) {
  const [devices, setDevices] = useState<{ id: string; identifier: string; label: string }[]>([]), [value, setValue] = useState(""), [error, setError] = useState("");
  useEffect(() => { let live = true; void api.loadScanDevices().then((items) => { if (live) setDevices(items); }).catch(() => { if (live) setError("Simulated device identifiers could not be loaded."); }); return () => { live = false; }; }, []);
  return <div className="development-scan"><p>This Development-only scan never contacts a vehicle or camera.</p><label htmlFor="development-device-scan">Simulated device<select id="development-device-scan" value={value} onChange={(event) => setValue(event.target.value)}><option value="">Select a simulated device…</option>{devices.map((device) => <option key={device.id} value={device.identifier}>{device.label} — {device.identifier}</option>)}</select></label><label htmlFor="development-device-identifier">Or enter an identifier<input id="development-device-identifier" value={value} onChange={(event) => setValue(event.target.value)} placeholder="DEV-OP-IMEI-100001" /></label>{error ? <p role="alert">{error}</p> : null}<button type="button" disabled={!value.trim()} onClick={() => { decoded(value.trim()); close(); }}>Use simulated identifier</button></div>;
}

function VehicleRow({ row, update, remove, scan, scannerLoading }: { row: api.Vehicle; update: (key: number, patch: Partial<api.Vehicle>) => void; remove: (key: number) => void; scan: (key: number) => void; scannerLoading: boolean }) {
  const [photos, setPhotos] = useState<string[]>([]), urls = useRef<string[]>([]), manual = useRef<HTMLInputElement | null>(null);
  useEffect(() => () => urls.current.forEach(url => URL.revokeObjectURL(url)), []);
  const field = (key: keyof api.Item, label: string, placeholder: string, className: string) => <div className="field"><label>{label}</label><input type="text" className={className} placeholder={placeholder} value={row[key]} onChange={event => update(row.key, { [key]: event.target.value })} /></div>;
  return <div className="vehicle-row" data-index={row.key}><div className="vehicle-row-head"><span className="idx">Vehicle {row.label}</span><button type="button" className="remove-row" onClick={() => remove(row.key)}>✕ Remove</button></div><div className="vehicle-name-field"><div className="field"><label>Vehicle name or number *</label><select className="vehicle-unit-select" required={!row.manual} style={{ display: row.manual ? "none" : undefined }} value={row.unitId} onChange={event => update(row.key, { unitId: event.target.value, unitName: row.units.find(unit => String(unit.id) === event.target.value)?.name || "" })}><option value="">Select a vehicle…</option>{row.units.map(unit => <option key={unit.id} value={unit.id} data-name={unit.name}>{unit.name}</option>)}</select><input ref={manual} type="text" className="vehicle-unit-manual" style={{ display: row.manual ? "block" : "none" }} placeholder="Enter the vehicle name or number" value={row.manualName} onChange={event => update(row.key, { manualName: event.target.value })} /></div><button type="button" className={`manual-toggle-btn${row.manual ? " active" : ""}`} onClick={() => { update(row.key, { manual: !row.manual, manualName: row.manual ? "" : row.manualName }); if (!row.manual) setTimeout(() => manual.current?.focus(), 0); }}><ObserverIcon name={row.manual ? "clipboard-list" : "file-text"} />{row.manual ? "Select from list" : "Manual entry"}</button></div><p className={`manual-hint${row.manual ? " show" : ""}`}>Enter the vehicle name manually instead of selecting it from the list.</p>
    <div className="device-split"><div className="device-col old"><div className="device-col-title">Removed device</div>{field("oldImei", "IMEI", "Removed device IMEI", "vehicle-old-imei")}{field("oldSerialNumber", "Serial number", "Removed device serial number", "vehicle-old-serial")}{field("oldSimNumber", "SIM number", "+201*********", "vehicle-old-sim")}</div><div className="device-col new"><div className="device-col-title">Replacement device</div><div className="scan-field-row">{field("imei", "IMEI", "Replacement device IMEI", "vehicle-imei")}<button type="button" className="scan-btn" disabled={scannerLoading} aria-busy={scannerLoading} onClick={() => scan(row.key)}>{scannerLoading ? "Loading scanner…" : "Scan"}</button></div>{field("serialNumber", "Serial number", "Replacement device serial number", "vehicle-serial")}{field("simNumber", "SIM number", "+201*********", "vehicle-sim")}</div></div>
    <div className="field"><label>Vehicle notes</label><textarea className="vehicle-notes" rows={2} placeholder="Operation details or reason for replacement…" value={row.notes} onChange={event => update(row.key, { notes: event.target.value })} /></div><div className="field"><label>Vehicle operation photos</label><input type="file" className="vehicle-photos" accept="image/*" multiple onChange={event => { const files = Array.from(event.target.files || []); urls.current.forEach(url => URL.revokeObjectURL(url)); urls.current = files.map(file => URL.createObjectURL(file)); setPhotos(urls.current); update(row.key, { files }); }} /><div className="photo-preview">{photos.map((url,index) => <figure key={url}><img src={url} alt={`Vehicle photo ${index+1}`} /><button type="button" className="remove-photo" aria-label={`Remove vehicle photo ${index+1}`} onClick={() => { URL.revokeObjectURL(url); urls.current=urls.current.filter(item=>item!==url); setPhotos(urls.current); update(row.key,{files:row.files.filter((_,fileIndex)=>fileIndex!==index)}); }}>×</button></figure>)}</div></div>
  </div>;
}

function Camera({ target, documentRef, decoded, close }: { target: number; documentRef: RefObject<HTMLElement | null>; decoded: (key: number, text: string) => void; close: () => void }) {
  // EDIT BY NADA: Stable callbacks avoid restarting camera on field rerenders; release a late start after cancellation.
  useEffect(() => {
    let live = true, started = false, instance: Scanner | undefined;
    const stop = () => { if (instance && started) { started = false; void instance.stop().then(() => instance?.clear()).catch(() => {}); } };
    // EDIT BY NADA: A cancellable task prevents Strict Mode's mount probe from opening a second camera.
    const timer = setTimeout(() => { try {
      const Constructor = (documentRef.current?.ownerDocument.defaultView as ScannerWindow | null)?.Html5Qrcode;
      if (!Constructor) throw new Error("The barcode scanner is unavailable.");
      instance = new Constructor("scan-reader");
      void instance.start({ facingMode: "environment" }, { fps: 10, qrbox: { width: 260, height: 140 } }, value => { if (live) { decoded(target, value); close(); } }, () => {}).then(() => { started = true; if (!live) stop(); }).catch(cause => { if (live) { window.alert("Unable to start the camera: " + api.errorMessage(String(cause), "Camera access failed. Check browser permissions and try again.")); close(); } });
    } catch (cause) { window.alert("Unable to start the camera: " + api.errorMessage(String(cause), "Camera access failed. Check browser permissions and try again.")); close(); } }, 0);
    return () => { live = false; clearTimeout(timer); stop(); };
  }, [target, documentRef, decoded, close]);
  return null;
}
