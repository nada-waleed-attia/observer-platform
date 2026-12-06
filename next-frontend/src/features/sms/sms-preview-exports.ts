import type { PreviewMessage } from "./development-sms-store";
import { renderLetterheadPdf, type LetterheadReport } from "@/features/observer-reports/letterhead-export";
import { brandExcelReport } from "@/features/observer-reports/excel-letterhead";
import { applyReportExcelLayout } from "../../../../lib/reportExcelLayout.js";

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob), link = document.createElement("a"); link.href = url; link.download = filename; document.body.append(link); link.click(); link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
export async function exportPreviewMessages(rows: PreviewMessage[], language: "en" | "ar", format: "xlsx" | "view-pdf" | "pdf") {
  const report: LetterheadReport = { title: language === "ar" ? "سجل الرسائل" : "Message history", subtitle: language === "ar" ? "بيانات تجريبية ومحاولات محاكاة محلية؛ لا تعني تسليم الرسائل." : "Sample records and local simulations; these records do not confirm message delivery.", lang: language,
    headers: language === "ar" ? ["التاريخ", "رقم الهاتف", "معرف الجهاز", "المركبة", "العميل", "القناة", "المصدر", "الحالة"] : ["Date", "Mobile number", "Device ID", "Vehicle", "Customer", "Channel", "Source", "Status"],
    rows: rows.map(row => [new Date(row.createdAt).toLocaleString(language === "ar" ? "ar-EG" : "en-GB", { timeZone: "Africa/Cairo" }), row.recipient, row.deviceId ?? "—", row.unitName || "—", row.customerName ?? "—", row.channel.toUpperCase(), row.source.replaceAll("_", " "), row.status === "simulated" ? language === "ar" ? "محاكاة محلية — لم تُرسل" : "Local simulation · not sent" : `${row.status} · sample`]) };
  if (format === "xlsx") {
    const { default: ExcelJS } = await import("exceljs"); const workbook = new ExcelJS.Workbook(); workbook.creator = "Observer Fleet";
    const sheet = workbook.addWorksheet("Message history", { views: [{ rightToLeft: language === "ar" }], pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
    sheet.columns = report.headers.map((header, index) => ({ header, key: String(index), width: index === 0 ? 27 : 23 }));
    sheet.getRow(1).font = { bold: true, color: { argb: "FF31553A" } }; sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE7F0DF" } };
    report.rows.forEach((row, index) => { if (index > 0 && index % 20 === 0) sheet.getRow(index + 1).addPageBreak(); sheet.addRow(row); }); sheet.pageSetup.printTitlesRow = "1:1";
    applyReportExcelLayout(workbook);
    download(new Blob([new Uint8Array(await brandExcelReport(await workbook.xlsx.writeBuffer()))], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), "observer-message-history.xlsx"); return;
  }
  const preview = format === "view-pdf" ? window.open("about:blank", "_blank") : null;
  try { const blob = await renderLetterheadPdf(report); if (preview) { const url = URL.createObjectURL(blob); preview.location.href = url; window.setTimeout(() => URL.revokeObjectURL(url), 60_000); } else download(blob, "observer-message-history.pdf"); }
  catch (cause) { preview?.close(); throw cause; }
}
