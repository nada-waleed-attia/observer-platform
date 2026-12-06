"use client";
/* eslint-disable @next/next/no-css-tags */

// EDIT BY NADA: Preserve Preview's approved appearance and disclose unsupported production behavior.
// EDIT BY NADA: Preview is the visual/interaction reference; real report generation remains with Express.
import Link from "next/link";
import NextImage from "next/image";
import { useEffect, useMemo, useRef, useState } from "react"; // EDIT BY NADA: Full-page local report viewer uses isolated inner scrolling.
import ObserverIcon from "./ObserverIcon";
import OperationalLayout from "@/features/operations/OperationalLayout";
import { isDevelopmentJsonMode } from "@/features/preview-data/dataMode";
import { developmentJsonProvider } from "@/features/preview-data/developmentJsonProvider";

import {
  nextReportMode,
  type BatteryRange,
  type FleetReportFilter,
  type ReportFormat,
  type ReportMode,
} from "./report-links";
// EDIT BY NADA: Existing contracts now feed a shared session, real units and a React report reader.
import { ReportSessionProvider, useReportSession } from "./ReportSession";
import { reportAccess, loadFleetUnits, type FleetUnit } from "./report-api"; // EDIT BY NADA: Separate viewer availability from protected data access.
import ReportViewer, { type ReportSelection } from "./ReportViewer";
import ReportLetterhead from "./ReportLetterhead";
import { downloadLetterheadPdf } from "./letterhead-export";
import { offlineDurationHours } from "../../../../lib/offlineDuration.js";
import { useUnitClock } from "@/features/all-units/useUnitClock";

// EDIT BY NADA: Acknowledgement is required where the unchanged backend cannot reproduce Preview.
type ReportRequest = ReportSelection; // EDIT BY NADA: Report identity is retained for backend-compatible filters and both real exports.
type SyntheticReportKind = "all" | "battery" | "offline" | "sensor";
type SyntheticReportSelection = { kind: SyntheticReportKind; mode: ReportMode; battery: BatteryRange; exportFormat?: "xlsx" | "pdf" };
type SyntheticReportConfig = Awaited<ReturnType<typeof developmentJsonProvider.loadObserverReportCenter>>;

const reportTranslations = {
  en: {
    back: "Back",
    language: "Report language",
    download: "Download CSV",
    print: "Print / Save as PDF",
    titles: { all: "Fleet report", battery: "Battery report", offline: "Offline units report", sensor: "Sensor report" },
    statuses: { Online: "Online", Offline: "Offline", "No Data": "No Data" },
    headers: ["ID", "Unit Name", "IMEI", "Mobile Number", "Account", "Status", "Offline duration (hours)", "Battery (V)", "Internal Battery", "Mileage", "Total Fuel", "Fuel (L)", "Fuel %", "Fuel Detection", "Tank Capacity"],
    noRows: "No units match this report.",
    generated: "Generated from local JSON fixture data",
  },
  ar: {
    back: "رجوع",
    language: "لغة التقرير",
    download: "تحميل CSV",
    print: "طباعة / حفظ PDF",
    titles: { all: "تقرير الأسطول", battery: "تقرير البطارية", offline: "تقرير الوحدات المنقطعة", sensor: "تقرير الحساسات" },
    statuses: { Online: "متصلة", Offline: "منقطعة", "No Data": "لا توجد بيانات" },
    headers: ["م", "اسم الوحدة", "IMEI", "رقم الهاتف", "الحساب", "الحالة", "مدة الانقطاع (ساعة)", "البطارية (فولت)", "بطارية الجهاز", "المسافة", "إجمالي الوقود", "الوقود (لتر)", "الوقود %", "اكتشاف الوقود", "سعة الخزان"],
    noRows: "لا توجد وحدات مطابقة لهذا التقرير.",
    generated: "تم الإنشاء من بيانات ملفات JSON المحلية",
  },
} as const;

function SyntheticReportViewer({ selection, units, config, onClose }: { selection: SyntheticReportSelection; units: FleetUnit[]; config: SyntheticReportConfig; onClose: () => void }) {
  const now = useUnitClock();
  const [language, setLanguage] = useState<"en" | "ar">("en");
  const [exportError, setExportError] = useState("");
  const [exportingExcel, setExportingExcel] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const exportInProgress = useRef(false);
  const tableRegion = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const htmlOverflow = document.documentElement.style.overflow;
    const bodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.documentElement.style.overflow = htmlOverflow;
      document.body.style.overflow = bodyOverflow;
    };
  }, [onClose]);

  const scopedUnits = useMemo(() => {
    if (selection.kind === "battery") {
      return units.filter((unit) => {
        const voltage = Number(unit.batteryVolts);
        if (!Number.isFinite(voltage)) return false;
        if (selection.battery === "zero") return voltage === 0;
        if (selection.battery === "low") return voltage > 0 && voltage < config.batteryThresholdMillivolts;
        return voltage === 0 || voltage < config.batteryThresholdMillivolts;
      });
    }
    if (selection.kind === "offline") {
      return units.filter((unit) => unit.isOffline && (offlineDurationHours(unit, now) ?? -1) > config.offlineThresholdHours);
    }
    return units;
  }, [config.batteryThresholdMillivolts, config.offlineThresholdHours, selection.battery, selection.kind, units, now]);
  const groupedRows = useMemo(() => {
    const groups = new Map<string, FleetUnit[]>();
    for (const unit of scopedUnits) {
      const account = unit.accountGroup || "—";
      groups.set(account, [...(groups.get(account) ?? []), unit]);
    }
    return [...groups].map(([account, groupUnits]) => ({
      account,
      count: groupUnits.length,
      online: groupUnits.filter((unit) => !unit.isOffline && !unit.noData).length,
      offline: groupUnits.filter((unit) => unit.isOffline).length,
      alerts: groupUnits.filter((unit) => Number(unit.batteryVolts) < config.batteryThresholdMillivolts).length,
    }));
  }, [config.batteryThresholdMillivolts, scopedUnits]);

  function cellsForUnit(unit: FleetUnit) {
    const fixtureReading = config.sensorReadings.find((reading) => reading.unitId === String(unit.id));
    const status = unit.noData || !unit.lastMessageTime ? "No Data" : unit.isOffline ? "Offline" : "Online";
    return [
      unit.identifier,
      unit.mobileNumber,
      unit.accountGroup,
      reportTranslations[language].statuses[status as keyof typeof reportTranslations.en.statuses],
      (() => { const duration = offlineDurationHours(unit, Date.now()); return duration == null ? null : Math.floor(duration * 60) / 60; })(),
      unit.batteryVolts == null ? null : Number(unit.batteryVolts) / 1000,
      fixtureReading?.deviceBatteryVolts == null ? unit.deviceBatteryVolts == null ? null : Number(unit.deviceBatteryVolts) / 1000 : fixtureReading.deviceBatteryVolts / 1000,
      unit.mileageSensor ?? fixtureReading?.mileageSensor,
      unit.totalFuel ?? fixtureReading?.totalFuel,
      fixtureReading?.fuelLiters,
      unit.fuelPercentage ?? fixtureReading?.fuelPercentage,
      fixtureReading?.fuelDetection,
      unit.tankCapacity ?? fixtureReading?.tankCapacity,
    ].map((value, index) => {
      if (value == null || value === "") return "—";
      if (index === 4) return `${value} h`;
      return String(value);
    });
  }

  const grouped = selection.mode === "group" && selection.kind !== "sensor";
  const count = selection.kind === "sensor" ? units.length : scopedUnits.length;
  const reportUnits = selection.kind === "sensor" ? units : scopedUnits;
  const text = reportTranslations[language];
  const groupedHeaders = {
    en: ["Account", "Units", "Online", "Offline", "Battery alerts"],
    ar: ["الحساب", "الوحدات", "متصلة", "منقطعة", "تنبيهات البطارية"],
  } as const;
  const headers = grouped
    ? groupedHeaders[language]
    : text.headers;
  const columnWidths = grouped
    ? [300, 140, 140, 140, 190]
    : [50, 120, 130, 135, 180, 100, 150, 100, 120, 105, 105, 90, 80, 130, 110];
  const batteryLabel = selection.battery === "zero"
    ? language === "en" ? "Zero" : "صفر"
    : selection.battery === "low"
      ? language === "en" ? "Low" : "منخفض"
      : language === "en" ? "Down" : "منخفض جدًا";
  const rows = grouped
    ? groupedRows.map((row) => [row.account, row.count, row.online, row.offline, row.alerts].map(String))
    : reportUnits.map((unit, index) => [String(index + 1), unit.name, ...cellsForUnit(unit)]);
  const reportTitle = `${text.titles[selection.kind]}${grouped ? language === "en" ? " · Group view" : " · عرض المجموعات" : ""}${selection.kind === "battery" ? ` · ${batteryLabel}` : ""}`;
  const downloadExcel = async () => {
    if (exportInProgress.current) return;
    exportInProgress.current = true;
    setExportingExcel(true);
    setExportError("");
    try {
      const { createSyntheticExcelWorkbook } = await import("./synthetic-excel-export");
      const logo = new Image();
      logo.src = "/observer-assets/observe-logo.png";
      await logo.decode();
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 180 / logo.naturalWidth, 72 / logo.naturalHeight);
      canvas.width = Math.max(1, Math.round(logo.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(logo.naturalHeight * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("The Observer logo could not be prepared for export.");
      context.drawImage(logo, 0, 0, canvas.width, canvas.height);
      const logoBase64 = canvas.toDataURL("image/png");

      const workbook = createSyntheticExcelWorkbook({
        headers: [...headers],
        rows,
        grouped,
        columnWidths,
        reportTitle,
        count,
        language,
        logoBase64,
        logoWidth: canvas.width,
        logoHeight: canvas.height,
      });
      const { brandExcelReport } = await import("./excel-letterhead");
      const buffer = await brandExcelReport(await workbook.xlsx.writeBuffer());
      const url = URL.createObjectURL(new Blob([new Uint8Array(buffer)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `observer-${selection.kind}.xlsx`;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (cause) {
      setExportError(cause instanceof Error ? cause.message : "The Excel report could not be created.");
    } finally {
      exportInProgress.current = false;
      setExportingExcel(false);
    }
  };
  const downloadCsv = () => {
    const quote = (value: string) => `"${value.replace(/"/g, '""')}"`;
    const csv = `\uFEFF${[headers, ...rows].map((row) => row.map((cell) => quote(String(cell))).join(",")).join("\r\n")}`;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `observer-${selection.kind}.csv`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const printReport = async () => {
    try {
      await Promise.all(Array.from(document.querySelectorAll<HTMLImageElement>(".observer-print-letterhead img"), image => image.decode()));
      window.print();
    } catch { setExportError("The report stationery could not be loaded. Please retry printing."); }
  };
  const downloadPdf = async () => {
    if (exportInProgress.current) return;
    exportInProgress.current = true;
    setExportingPdf(true);
    setExportError("");
    try {
      await downloadLetterheadPdf({ title: reportTitle, subtitle: `${count} ${language === "ar" ? "سجل" : "records"}`, headers: [...headers], rows, lang: language }, `observer-${selection.kind}.pdf`);
    } catch (cause) {
      setExportError(cause instanceof Error ? cause.message : "The PDF report could not be created.");
    } finally {
      exportInProgress.current = false;
      setExportingPdf(false);
    }
  };
  useEffect(() => {
    if (!selection.exportFormat) return;
    const timer = window.setTimeout(() => {
      const action = document.querySelector<HTMLButtonElement>(selection.exportFormat === "xlsx" ? ".synthetic-report-download-excel" : ".synthetic-report-print");
      action?.click();
    }, 250);
    return () => window.clearTimeout(timer);
  }, [selection.exportFormat]);

  return <section className="synthetic-report-page" aria-labelledby="synthetic-report-title" lang={language} dir="ltr">
    <ReportLetterhead />
    <nav className="synthetic-report-toolbar" aria-label={language === "en" ? "Report actions" : "إجراءات التقرير"}>
      <button type="button" className="synthetic-report-back" onClick={onClose}><ObserverIcon name="arrow-left" />{text.back}</button>
      <div className="synthetic-report-toolbar-actions">
        <div className="synthetic-report-language" role="group" aria-label={text.language}>
          <strong>{text.language}</strong>
          <button type="button" aria-pressed={language === "ar"} onClick={() => setLanguage("ar")}>العربية</button>
          <button type="button" aria-pressed={language === "en"} onClick={() => setLanguage("en")}>English</button>
        </div>
        <button type="button" onClick={downloadCsv}><ObserverIcon name="table-2" />{text.download}</button>
        <button type="button" className="synthetic-report-download-excel" onClick={() => void downloadExcel()} disabled={exportingExcel} aria-busy={exportingExcel}><ObserverIcon name="table-2" />{exportingExcel ? "Preparing Excel…" : "Excel"}</button>
        <button type="button" className="synthetic-report-print" onClick={() => void downloadPdf()} disabled={exportingPdf} aria-busy={exportingPdf}><ObserverIcon name="file-text" />{exportingPdf ? "Preparing PDF…" : "PDF"}</button>
        <button type="button" onClick={() => void printReport()}>{language === "ar" ? "طباعة" : "Print"}</button>
      </div>
    </nav>
    <section className="synthetic-report-sheet" aria-label={text.generated}>
      <header className="synthetic-report-heading">
        <NextImage src="/observer-assets/observe-logo.png" alt="Observer" width={112} height={56} unoptimized />
        <h1 id="synthetic-report-title">{reportTitle}</h1>
      </header>
      {exportError ? <p className="synthetic-report-error" role="alert">{exportError}</p> : null}
      <div ref={tableRegion} className="synthetic-report-table-wrap" tabIndex={0} aria-label={language === "en" ? "Scrollable report rows" : "صفوف التقرير القابلة للتمرير"}>
        <table data-grouped={grouped}>
          <colgroup>{headers.map((header, index) => <col key={`${header}-${index}`} style={{ width: `${columnWidths[index]}px` }} />)}</colgroup>
          <thead><tr>{headers.map((column) => <th key={column}>{column}</th>)}</tr></thead>
          <tbody>
            {rows.map((row, rowIndex) => <tr key={grouped ? row[0] : String(reportUnits[rowIndex].id)}>{row.map((cell, index) => <td key={`${rowIndex}-${index}`}>{cell}</td>)}</tr>)}
            {rows.length === 0 ? <tr><td colSpan={headers.length}>{text.noRows}</td></tr> : null}
          </tbody>
        </table>
      </div>
    </section>
  </section>;
}

function SyntheticFleetActions({ filter, onView }: { filter: Exclude<SyntheticReportKind, "sensor">; onView: (kind: Exclude<SyntheticReportKind, "sensor">, mode: ReportMode, exportFormat?: "xlsx" | "pdf") => void }) {
  const [mode, setMode] = useState<ReportMode>("unit");
  return <div className="actions">
    <button className="action-btn btn-view" type="button" onClick={() => { onView(filter, mode); setMode(nextReportMode(mode)); }}><ObserverIcon name="eye" /><span>{mode === "group" ? "Group view" : "Unit view"}</span></button>
    <button className="action-btn btn-excel" type="button" onClick={() => onView(filter, mode, "xlsx")}><ObserverIcon name="table-2" /><span>Excel</span></button>
    <button className="action-btn btn-pdf" type="button" onClick={() => onView(filter, mode, "pdf")}><ObserverIcon name="file-text" /><span>PDF</span></button>
  </div>;
}

// EDIT BY NADA: Each legacy action row has its own Unit/Group mode.
function FleetActions({ filter, battery, onRequest, disabled, viewDisabled }: { filter: FleetReportFilter; battery: BatteryRange; onRequest: (request: ReportRequest) => void; disabled: boolean; viewDisabled: boolean }) {
  const [mode, setMode] = useState<ReportMode>("unit");

  function requestReport(action: "view" | "export", format?: ReportFormat) {
    const issues = [];
    if (filter === "offline") issues.push("This report uses the reporting service’s more-than-6-hour offline threshold. It may include units offline for 6–12 hours.");
    // EDIT BY NADA: Keep real report behavior explicit without blocking every action behind a technical dialog.
    onRequest({ title: filter==="all"?"All Units":filter==="offline"?"Offline Units":"Battery", kind:"fleet", filter, mode, battery, issues, preferredFormat:format });
    // EDIT BY NADA: The original opens the current mode before toggling the next action.
    if (action === "view") setMode(nextReportMode(mode));
  }

  return (
    <div className="actions" data-mode={mode}>
      {/* EDIT BY NADA: Explain unavailable controls without bypassing the existing permission check. */}
      <button disabled={viewDisabled} title={viewDisabled?"Report access is not enabled for this account.":"Open report viewer"} className="action-btn btn-view" onClick={() => requestReport("view")}>
        <ObserverIcon name="eye" /><span>{mode === "group" ? "Group view" : "Unit view"}</span>
      </button>
      <button disabled={disabled} title={disabled?"Viewing and downloads require report access.":undefined} className="action-btn btn-excel" onClick={() => requestReport("export", "xlsx")}>
        <ObserverIcon name="table-2" /><span>Excel</span>
      </button>
      <button disabled={disabled} title={disabled?"Viewing and downloads require report access.":undefined} className="action-btn btn-pdf" onClick={() => requestReport("export", "pdf")}>
        <ObserverIcon name="file-text" /><span>PDF</span>
      </button>
    </div>
  );
}

// EDIT BY NADA: Report generation remains in Express; the sidebar only reads the existing session endpoint.
export default function ObserverReports() {
  // EDIT BY NADA: Development report previews are isolated from the real session and report endpoints.
  return isDevelopmentJsonMode() ? <DevelopmentObserverReports /> : <ReportSessionProvider><ObserverReportsContent /></ReportSessionProvider>;
}
function DevelopmentObserverReports() {
  const [units, setUnits] = useState<FleetUnit[]>([]);
  const [config, setConfig] = useState<SyntheticReportConfig | null>(null);
  const [battery, setBattery] = useState<BatteryRange>("down");
  const [selection, setSelection] = useState<SyntheticReportSelection | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    void Promise.all([developmentJsonProvider.loadDashboard(), developmentJsonProvider.loadObserverReportCenter()]).then(([dashboard, reportConfig]) => {
      if (active) { setUnits(dashboard.units); setConfig(reportConfig); setError(""); }
    }, (cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Synthetic report fixtures could not be loaded."); });
    return () => { active = false; };
  }, []);
  return <>
  <div aria-hidden={selection ? true : undefined} inert={Boolean(selection)}>
  <OperationalLayout className="observer-reports-app" activePath="/observer-reports.html" user={null} onRetry={() => window.location.reload()} busy={!units.length && !error} showAccessRetry={false} showLogout={false} title="Observer Reports" subtitle="Generate, preview and download operational fleet reports." headerLogo="/observer-assets/observe-logo.png" headerClassName="operations-hero--reports" headerActions={<Link href="/index.html"><ObserverIcon name="arrow-left" />Back to Dashboard</Link>} additionalStyles={<link rel="stylesheet" href="/observer-assets/report-runtime.css" />}>
    <div className="page">
      <div className="intro"><div className="intro-label">REPORT CENTER</div><h2>Fleet Reports</h2></div>
      {error ? <p className="report-access-state" role="alert">{error}</p> : null}
      {!config && !error ? <p className="report-access-state" role="status">Loading local report fixtures…</p> : null}
      {config ? <div className="cards">
        <article className="card" data-report="all">
          <div className="card-icon"><ObserverIcon name="chart-column" /></div>
          <h3>All Units</h3>
          <p>Complete fleet report containing every unit available to your account, including status, last message, location and battery readings.</p>
          <SyntheticFleetActions filter="all" onView={(kind, mode, exportFormat) => setSelection({ kind, mode, battery, exportFormat })} />
        </article>
        <article className="card" data-report="battery0">
          <div className="card-icon"><ObserverIcon name="battery" /></div>
          <h3>Battery</h3>
          <p>Units reporting 0 V or a battery reading below 8000 V. Choose the reading range to review.</p>
          <label className="observer-battery-filter" htmlFor="observer-battery-filter">Battery reading
            <select id="observer-battery-filter" value={battery} onChange={(event) => setBattery(event.target.value as BatteryRange)}>
              {config.batteryRanges.map((range) => <option key={range.value} value={range.value}>{range.label}</option>)}
            </select>
          </label>
          <SyntheticFleetActions filter="battery" onView={(kind, mode, exportFormat) => setSelection({ kind, mode, battery, exportFormat })} />
        </article>
        <article className="card" data-report="offline">
          <div className="card-icon"><ObserverIcon name="wifi-off" /></div>
          <h3>Offline Units</h3>
          <p>Units that have not sent a message for more than {config.offlineThresholdHours} hours, including last-seen information, location and offline duration.</p>
          <SyntheticFleetActions filter="offline" onView={(kind, mode, exportFormat) => setSelection({ kind, mode, battery, exportFormat })} />
        </article>
        <article className="card featured">
          <div className="featured-top"><div className="sensor-icon"><ObserverIcon name="fuel" /></div><div className="featured-heading"><h3>Sensor Overview</h3><p>Show all sensor values across all units</p></div></div>
          <div className="featured-actions">
            <button type="button" className="action-btn btn-sensor-view" onClick={() => setSelection({ kind: "sensor", mode: "unit", battery })}><ObserverIcon name="eye" /><span>Sensor Report</span></button>
            <button type="button" className="action-btn btn-excel" onClick={() => setSelection({ kind: "sensor", mode: "unit", battery, exportFormat: "xlsx" })}><ObserverIcon name="table-2" /><span>Export Excel</span></button>
            <button type="button" className="action-btn btn-pdf" onClick={() => setSelection({ kind: "sensor", mode: "unit", battery, exportFormat: "pdf" })}><ObserverIcon name="file-text" /><span>Export PDF</span></button>
          </div>
        </article>
      </div> : null}
    </div>
  </OperationalLayout>
  </div>
  {selection && config ? <SyntheticReportViewer selection={selection} units={units} config={config} onClose={() => setSelection(null)} /> : null}
  </>;
}
function ObserverReportsContent() {
  const [battery, setBattery] = useState<BatteryRange>("down");
  const [pending, setPending] = useState<ReportRequest | null>(null);
  const session = useReportSession();
  const access = reportAccess(session.user,session.loading); // EDIT BY NADA: Unknown/offline sessions may open only the empty viewer shell.
  const allowed = access.readData;
  const [units,setUnits] = useState<FleetUnit[]>([]);
  const [unitError,setUnitError] = useState("");
  const [unitsLoading,setUnitsLoading] = useState(false); // EDIT BY NADA: Expose real directory loading independently of report loading.
  const [unitRevision,setUnitRevision] = useState(0);
  useEffect(()=>{
    if(!allowed)return;
    const controller=new AbortController();
    void Promise.resolve().then(async()=>{
      if(controller.signal.aborted)return;
      setUnitsLoading(true);
      try{const data=await loadFleetUnits(controller.signal);if(!controller.signal.aborted){setUnits(data);setUnitError("");}}
      catch(cause){if(!controller.signal.aborted)setUnitError(cause instanceof Error?cause.message:"Units could not be loaded.");}
      finally{if(!controller.signal.aborted)setUnitsLoading(false);}
    });
    return ()=>controller.abort();
  },[allowed,session.user,unitRevision]); // EDIT BY NADA: Never load units before units permission; no fallback or polling.

  function requestReport(request: ReportRequest) {
    if (request.preferredFormat ? allowed : access.openViewer) setPending(request); // EDIT BY NADA: Offline view opens without enabling exports or protected API reads.
  }
  function sensorReport(format?: ReportFormat) {
    requestReport({ title:"Sensor Report",kind:"sensor",filter:"all",mode:"unit",battery,preferredFormat:format,issues:["This report includes the STCAN devices supported by the reporting service."] }); // EDIT BY NADA: Use the unchanged Sensor HTML/XLSX/PDF endpoints.
  }

  return (
    <>
    {/* EDIT BY NADA: Report access and viewer state stay page-scoped; OperationalLayout owns the shared shell exactly once. */}
    <OperationalLayout className="observer-reports-app" activePath="/observer-reports.html" user={session.user} onRetry={session.retry} busy={session.loading} title="Observer Reports" subtitle="Generate, preview and download operational fleet reports." headerLogo="/observer-assets/observe-logo.png" headerClassName="operations-hero--reports" additionalStyles={<link rel="stylesheet" href="/observer-assets/report-runtime.css" />} headerActions={<Link href="/index.html"><ObserverIcon name="arrow-left" />Back to Dashboard</Link>}>
    <div className="page">

      {/* EDIT BY NADA: Preserve the original introduction and report card order. */}
      <div className="intro">
        <div className="intro-label">REPORT CENTER</div>
        <h2>Fleet Reports</h2>
        <p>
          Generate, preview and download operational reports from the Wialon fleet data available to your account.
        </p>
      </div>

      {/* EDIT BY NADA: Fail closed while permissions are unknown; expose retry/sign-in instead of nonfunctional report buttons. */}
      {/* EDIT BY NADA: One quiet status and Retry replace the technical banner and unavailable local login link. */}
      {(session.loading || !allowed || unitError) && <div className="report-access-state" role="status">
        <span>{session.loading?"Checking report access…":session.error || (!allowed?"Report access is not enabled for this account.":unitError)}</span>
        {!session.loading && <button type="button" onClick={()=>{if(session.error || !allowed)session.retry();else setUnitRevision(value=>value+1);}}>Retry</button>}
      </div>}
      <div className="cards">
        <div className="card" data-report="all">
          <div className="card-icon"><ObserverIcon name="chart-column" /></div>
          <h3>All Units</h3>
          <p>
            Complete fleet report containing every unit available to your account, including status, last message, location and battery readings.
          </p>
          <FleetActions filter="all" battery={battery} onRequest={requestReport} disabled={!allowed} viewDisabled={!access.openViewer} />
        </div>

        <div className="card" data-report="battery0">
          <div className="card-icon"><ObserverIcon name="battery" /></div>
          <h3>Battery</h3>
          <p>
            Units reporting 0 V or a battery reading below 8000 V. Choose the reading range to review.
          </p>
          {/* EDIT BY NADA: Preview uses a native, uncontrolled select; keep that rendering path and record changes in React state. */}
          <label className="observer-battery-filter" htmlFor="observer-battery-filter">Battery reading<select id="observer-battery-filter" onChange={event => setBattery(event.target.value as BatteryRange)}>
            <option value="down">Battery Down · 0 V or below 8000 V</option>
            <option value="zero">Zero only · 0 V</option>
            <option value="low">Low only · above 0 V and below 8000 V</option>
          </select></label>
          <FleetActions filter="battery0" battery={battery} onRequest={requestReport} disabled={!allowed} viewDisabled={!access.openViewer} />
        </div>

        <div className="card" data-report="offline">
          <div className="card-icon"><ObserverIcon name="wifi-off" /></div>
          <h3>Offline Units</h3>
          <p>
            Units that have not sent a message for more than 12 hours, including last-seen information, location and offline duration.
          </p>
          <FleetActions filter="offline" battery={battery} onRequest={requestReport} disabled={!allowed} viewDisabled={!access.openViewer} />
        </div>

        <div className="card featured">
          <div className="featured-top">
            <div className="sensor-icon"><ObserverIcon name="fuel" /></div>
            <div className="featured-heading">
              <h3>
                Sensor Overview
              </h3>
              <p>
                Show all sensor values across all units
              </p>
            </div>
          </div>

          <div className="featured-actions">
            <button
              className="action-btn btn-sensor-view"
              disabled={!allowed || session.loading}
              onClick={() => sensorReport()}
            >
              <ObserverIcon name="eye" /><span>Sensor Report</span>
            </button>
            <button disabled={!allowed || session.loading} className="action-btn btn-excel" onClick={() => sensorReport("xlsx")}>
              <ObserverIcon name="table-2" /><span>Export Excel</span>
            </button>
            <button disabled={!allowed || session.loading} className="action-btn btn-pdf" onClick={() => sensorReport("pdf")}>
              <ObserverIcon name="file-text" /><span>Export PDF</span>
            </button>
          </div>
        </div>
      </div>

    </div>
    </OperationalLayout>
    {/* EDIT BY NADA: Real service report rows are rendered by React, with native modal focus and existing download endpoints. */}
    {pending && <ReportViewer selection={pending} accessAllowed={allowed} accessLoading={session.loading} accessError={session.error || "Report access is not enabled for this account."} retryAccess={session.retry} units={units} unitsLoading={unitsLoading} unitError={unitError} refreshUnits={()=>setUnitRevision(value=>value+1)} onClose={()=>setPending(null)} />}
    </>
  );
}
