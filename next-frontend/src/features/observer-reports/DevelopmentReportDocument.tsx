"use client";

// EDIT BY NADA: Local saved and fixture records use the same real PDF renderer as the report center.
import { useEffect, useState } from "react";
import Link from "next/link";
import { developmentJsonProvider } from "@/features/preview-data/developmentJsonProvider";
import { isDevelopmentJsonMode } from "@/features/preview-data/dataMode";
import { renderLetterheadPdf, type LetterheadReport } from "./letterhead-export";

export default function DevelopmentReportDocument({ id, kind, download }: { id: string; kind: "installation" | "operation"; download: boolean }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const filename = `observer-${kind}-${id.replace(/[^a-zA-Z0-9-]/g, "")}.pdf`;

  useEffect(() => {
    let active = true, objectUrl = "";
    void (async () => {
      if (!isDevelopmentJsonMode()) throw new Error("Use the report's PDF export in your workspace.");
      const report: LetterheadReport = { title: "", headers: [], rows: [] };
      if (kind === "installation") {
        const records = await developmentJsonProvider.loadInstallationReports();
        const record = records.find(item => item._id === id);
        if (!record) throw new Error("This installation report is not available to your account.");
        report.title = `Installation Report · ${record.reportNumber ?? id}`;
        report.subtitle = `${record.companyName ?? ""} · ${record.installationDate ?? ""} · ${record.employeeName ?? ""}`;
        report.headers = ["Vehicle", "IMEI", "Serial number", "SIM number", "Notes"];
        report.rows = (record.items ?? []).map(item => [item.unitName, item.imei, item.serialNumber, item.simNumber, item.notes].map(value => String(value ?? "—")));
      } else {
        const records = await developmentJsonProvider.loadMaintenanceReports();
        const record = records.find(item => item._id === id);
        if (!record) throw new Error("This Operation Report is not available to your account.");
        report.title = `Operation Report · ${record.reportNumber ?? id}`;
        report.subtitle = `${record.companyName ?? ""} · ${record.maintenanceDate ?? ""} · ${record.employeeName ?? ""}`;
        report.headers = ["Vehicle", "Removed IMEI", "Removed serial", "Removed SIM", "Replacement IMEI", "Replacement serial", "Replacement SIM", "Notes"];
        report.rows = (record.items ?? []).map(item => [item.unitName, item.oldImei, item.oldSerialNumber, item.oldSimNumber, item.imei, item.serialNumber, item.simNumber, item.notes].map(value => String(value ?? "—")));
      }
      const blob = await renderLetterheadPdf(report);
      if (!active) return;
      objectUrl = URL.createObjectURL(blob);
      setUrl(objectUrl);
      if (download) {
        const anchor = document.createElement("a");
        anchor.href = objectUrl; anchor.download = filename;
        document.body.append(anchor); anchor.click(); anchor.remove();
      }
    })().catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "The PDF could not be prepared."); });
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [download, filename, id, kind]);

  return <main className="observer-document-page">
    <nav className="observer-document-toolbar"><Link href={kind === "installation" ? "/installations.html" : "/operation-report.html"}>Back to reports</Link>{url && <a href={url} download={filename}>Download PDF</a>}</nav>
    {error ? <p role="alert">{error}</p> : url ? <iframe title="Observer report on company letterhead" src={url} /> : <p role="status">Preparing your report…</p>}
  </main>;
}
