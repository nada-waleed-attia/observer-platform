// EDIT BY NADA: Contracts derived only from public/maintenance-report.html; no backend imports, guessed permissions or runtime fixtures.
import { isDevelopmentJsonMode } from "@/features/preview-data/PreviewDataProvider";
import { developmentJsonProvider } from "@/features/preview-data/developmentJsonProvider";
export type User = { role: string; accountId?: string; permissions?: Record<string, unknown> };
export type Company = { id: string | number; name: string };
export type Unit = { id: string | number; name: string };
export type Item = { unitId: string; unitName: string; imei: string; serialNumber: string; simNumber: string; oldImei: string; oldSerialNumber: string; oldSimNumber: string; notes: string };
export type Report = { _id: string; reportNumber?: string | null; companyName?: string | null; maintenanceDate?: string | null; employeeName?: string | null; createdByName?: string | null; result?: string | null; items?: Partial<Item>[] | null; canDelete?: boolean; photoCount?: number };
export type Filters = { companyId: string; from: string; to: string; search: string };
export type Vehicle = Item & { key: number; label: number; manual: boolean; manualName: string; units: Unit[]; files: File[] };
export type Header = { companyId: string; maintenanceDate: string; employeeName: string; jobTitle: string };
type Result = { success?: boolean; error?: string; user?: User; companies?: Company[]; units?: Unit[]; reports?: Report[] };
export const text = (value: unknown) => value == null ? "" : String(value);
// EDIT BY NADA: Localize displayed errors only; preserve raw API results and all user/company/vehicle data.
export function errorMessage(message: unknown, fallback: string) {
  return typeof message === "string" && message.trim() && !/\p{Script=Arabic}/u.test(message) ? message : fallback;
}
export const emptyFilters: Filters = { companyId: "", from: "", to: "", search: "" };
export const emptyHeader: Header = { companyId: "", maintenanceDate: "", employeeName: "", jobTitle: "" };

export async function request(path: string, init?: RequestInit, allowFailure = false): Promise<Result> {
  const response = await fetch(path, { credentials: "same-origin", cache: "no-store", redirect: "error", ...init });
  const data: Result = await response.json();
  // EDIT BY NADA: HTTP failures remain errors even when an endpoint returns HTML or a misleading body; no successful local substitute.
  if (!response.ok && !(allowFailure && data?.success === false)) throw new Error(data?.error || "Unable to connect to the server.");
  return data;
}
export async function readUser(): Promise<User | null> {
  if (isDevelopmentJsonMode()) return developmentJsonProvider.readMaintenanceReportUser();
  const data = await request("/api/me");
  if (!data.success || !data.user || typeof data.user.role !== "string") throw new Error("Unable to load reports.");
  return data.user;
}
export async function loadCompanies() {
  if (isDevelopmentJsonMode()) return developmentJsonProvider.loadMaintenanceReportCompanies();
  const data = await request("/api/maintenance-reports/companies");
  if (!data.success || !Array.isArray(data.companies)) throw new Error(data.error || "Unable to load reports.");
  return data.companies;
}
export function reportsUrl(filters: Filters) {
  const query = new URLSearchParams();
  if (filters.companyId) query.set("companyId", filters.companyId);
  if (filters.from) query.set("from", filters.from);
  if (filters.to) query.set("to", filters.to);
  return "/api/maintenance-reports" + (query.size ? "?" + query.toString() : "");
}
export async function loadReports(filters: Filters) {
  if (isDevelopmentJsonMode()) return developmentJsonProvider.loadMaintenanceReports(filters.companyId, filters.from, filters.to);
  const data = await request(reportsUrl(filters));
  if (!data.success) throw new Error(data.error || "Unable to load reports.");
  return Array.isArray(data.reports) ? data.reports : [];
}
export function searchReports(reports: Report[], search: string) {
  const term = search.trim().toLowerCase();
  return term ? reports.filter(report => [report.companyName, report.reportNumber, report.employeeName, report.result, ...(report.items || []).map(item => item.unitName)].join(" ").toLowerCase().includes(term)) : reports;
}
export async function loadUnits(companyId: string) {
  if (!companyId) return [];
  if (isDevelopmentJsonMode()) return developmentJsonProvider.loadMaintenanceReportUnits(companyId);
  const data = await request("/api/maintenance-reports/units?companyId=" + encodeURIComponent(companyId));
  if (!data.success || !Array.isArray(data.units)) throw new Error(data.error || "Unable to connect to the server.");
  return data.units;
}
export const pdfUrl = (id: string, download = false) => isDevelopmentJsonMode() ? developmentJsonProvider.developmentOperationReportPdfUrl(id, download) : `/api/maintenance-reports/${id}/pdf${download ? "?download=1" : ""}`;
// EDIT BY NADA: Preserve explicit JSON validation/permission failures for the source's form/alert handling, never as success.
export const deleteReport = (id: string) => isDevelopmentJsonMode() ? developmentJsonProvider.deleteMaintenanceReport(id) : request("/api/maintenance-reports/" + id, { method: "DELETE" }, true);
export const createReport = (form: FormData) => isDevelopmentJsonMode() ? developmentJsonProvider.createMaintenanceReport(form) : request("/api/maintenance-reports", { method: "POST", body: form }, true);
export async function loadScanDevices() {
  return isDevelopmentJsonMode() ? developmentJsonProvider.loadOperationReportScanDevices() : [];
}
export function vehicle(key: number): Vehicle {
  return { key, label: key + 1, manual: false, manualName: "", units: [], files: [], unitId: "", unitName: "", imei: "", serialNumber: "", simNumber: "", oldImei: "", oldSerialNumber: "", oldSimNumber: "", notes: "" };
}
export function buildForm(header: Header, rows: Vehicle[]) {
  const employeeName = header.employeeName.trim(), jobTitle = header.jobTitle.trim();
  if (!header.companyId || !header.maintenanceDate || !employeeName || !jobTitle) throw new Error("Complete all required fields.");
  const items: Item[] = [], form = new FormData();
  rows.forEach((row, index) => {
    const unitName = row.manual ? row.manualName.trim() : row.unitName;
    const unitId = row.manual ? unitName ? "manual:" + unitName : "" : row.unitId;
    if (!unitId || !unitName) throw new Error(row.manual ? "Enter a vehicle name for every manual entry." : "Select a vehicle for every row or use manual entry.");
    items.push({ unitId, unitName, imei: row.imei.trim(), serialNumber: row.serialNumber.trim(), simNumber: row.simNumber.trim(), oldImei: row.oldImei.trim(), oldSerialNumber: row.oldSerialNumber.trim(), oldSimNumber: row.oldSimNumber.trim(), notes: row.notes.trim() });
    row.files.forEach(file => form.append(`photos_${index}`, file));
  });
  form.append("companyId", header.companyId); form.append("maintenanceDate", header.maintenanceDate);
  form.append("employeeName", employeeName); form.append("jobTitle", jobTitle); form.append("items", JSON.stringify(items));
  return form;
}
