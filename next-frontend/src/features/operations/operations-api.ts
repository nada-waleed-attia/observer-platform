// EDIT BY NADA: Same-origin adapters preserve the legacy Express routes, cookies, methods and payload contracts for the three migrated workspaces.
import { ReportApiError, type FleetDashboard } from "@/features/observer-reports/report-api";
import { isDevelopmentJsonMode } from "@/features/preview-data/PreviewDataProvider";
import { developmentJsonProvider, unavailableFixtureMutation } from "@/features/preview-data/developmentJsonProvider";

export type MaintenanceVehicle = { _id?: string; id?: string; unitName?: string; name?: string };
export type MaintenanceRequest = { _id: string; requestNumber?: string; title: string; description?: string; priority?: string; status?: string; vehicles?: { unitName?: string; unitId?: string }[]; createdAt?: string; assignedTo?: string; assignedToName?: string; resolution?: string; replies?: { message?: string; createdAt?: string }[]; messages?: { message?: string; senderName?: string; senderRole?: string; createdAt?: string }[]; history?: { action?: string; byName?: string; details?: string; createdAt?: string }[] };
export type InstallationCompany = { _id: string; name: string };
export type InstallationUnit = { _id?: string; id?: string; name?: string; unitName?: string };
export type InstallationItem = { unitId?: string; unitName?: string; imei?: string; serialNumber?: string; simNumber?: string; notes?: string };
export type InstallationReport = { _id: string; reportNumber?: string; companyName?: string; companyId?: string; installationDate?: string; employeeName?: string; jobTitle?: string; createdByName?: string; status?: string; items?: InstallationItem[] };

type Json = Record<string, unknown>;
function message(status: number) { return status === 401 ? "Your session has expired. Reopen Observer to continue." : status === 403 ? "You do not have permission to complete this action." : status === 404 ? "This service is temporarily unavailable. Please retry." : "The service could not complete this request. Please retry."; }
async function request(path: string, init?: RequestInit): Promise<Json> {
  let response: Response;
  try { response = await fetch(path, { credentials: "same-origin", redirect: "error", cache: "no-store", ...init }); }
  catch { throw new ReportApiError(0, "The service could not be reached. Please try again."); }
  if (!response.ok) throw new ReportApiError(response.status, message(response.status));
  let data: unknown;
  try { data = await response.json(); } catch { throw new ReportApiError(0, "The service returned an unexpected response."); }
  if (!data || typeof data !== "object" || (data as Json).success !== true) throw new ReportApiError(0, typeof (data as Json | null)?.error === "string" ? (data as Json).error as string : "The service did not confirm this request.");
  return data as Json;
}
function list<T>(data: Json, keys: string[]): T[] { for (const key of keys) if (Array.isArray(data[key])) return data[key] as T[]; return []; }
function text(value: unknown) { return typeof value === "string" ? value : undefined; }
function maintenance(value: unknown): MaintenanceRequest | null {
  if (!value || typeof value !== "object") return null; const item = value as Json; const id = text(item._id); const title = text(item.title); if (!id || !title) return null;
  return { _id: id, title, requestNumber: text(item.requestNumber), description: text(item.description), priority: text(item.priority), status: text(item.status), vehicles: Array.isArray(item.vehicles) ? item.vehicles.filter((v): v is { unitName?: string; unitId?: string } => Boolean(v && typeof v === "object")) : [], createdAt: text(item.createdAt), assignedTo: text(item.assignedTo), assignedToName: text(item.assignedToName), resolution: text(item.resolution), replies: Array.isArray(item.replies) ? item.replies.filter((v): v is { message?: string; createdAt?: string } => Boolean(v && typeof v === "object")) : [], messages: Array.isArray(item.messages) ? item.messages.filter((v): v is { message?: string; senderName?: string; senderRole?: string; createdAt?: string } => Boolean(v && typeof v === "object")) : [], history: Array.isArray(item.history) ? item.history.filter((v): v is { action?: string; byName?: string; details?: string; createdAt?: string } => Boolean(v && typeof v === "object")) : [] };
}
export async function loadOperationsDashboard(): Promise<FleetDashboard & { batteryZeroUnits: number; lowBatteryUnits: number; noDataUnits: number }> {
  if (isDevelopmentJsonMode()) return developmentJsonProvider.loadDashboard();
  const data = await request("/api/dashboard"); const units = list<unknown>(data, ["units"]); const counters = (data.counters && typeof data.counters === "object" ? data.counters : {}) as Json;
  const normalized = units.filter((value): value is { id: string | number; name: string; batteryVolts?: number | string; batteryStatus?: string; lastMessageTime?: string; noData?: boolean } => Boolean(value && typeof value === "object" && ["string", "number"].includes(typeof (value as Json).id) && typeof (value as Json).name === "string"));
  const lowBatteryUnits = normalized.filter((unit) => unit.batteryStatus === "low" || (Number(unit.batteryVolts) > 0 && Number(unit.batteryVolts) < 8000)).length;
  const noDataUnits = normalized.filter((unit) => unit.noData === true || !unit.lastMessageTime).length;
  return {
    units: normalized as FleetDashboard["units"],
    counters: { totalUnits: Number(counters.totalUnits) || normalized.length, onlineUnits: Number(counters.onlineUnits) || 0, offlineUnits: Number(counters.offlineUnits) || 0 },
    batteryZeroUnits: Number(counters.batteryZeroUnits) || normalized.filter((unit) => Number(unit.batteryVolts) === 0).length,
    lowBatteryUnits: Number(counters.lowBatteryUnits) || lowBatteryUnits,
    noDataUnits: Number(counters.noDataUnits) || noDataUnits,
  };
}
export async function loadMaintenance(query = "") {
  if (isDevelopmentJsonMode()) return developmentJsonProvider.loadMaintenanceRequests();
  const data = await request(`/api/maintenance/${query}`);
  const rows = Array.isArray(data.requests) ? data.requests : Array.isArray(data.data) ? data.data : null;
  if (!rows) throw new ReportApiError(0, "The service returned an unexpected maintenance response.");
  const requests = rows.map(maintenance);
  if (requests.some((value) => value === null)) throw new ReportApiError(0, "The service returned an incomplete maintenance request.");
  return requests.filter((value): value is MaintenanceRequest => value !== null);
}
export async function loadMaintenanceRequest(id: string) { if (isDevelopmentJsonMode()) return developmentJsonProvider.loadMaintenanceRequest(id); const data = await request(`/api/maintenance/${encodeURIComponent(id)}`); const result = maintenance(data.request ?? data.data ?? data); if (!result) throw new ReportApiError(0, "The request response is incomplete."); return result; }
export async function loadMaintenanceVehicles() { if (isDevelopmentJsonMode()) return developmentJsonProvider.loadMaintenanceVehicles(); const data = await request("/api/maintenance/vehicles"); return list<MaintenanceVehicle>(data, ["vehicles", "units"]); }
export async function createMaintenance(input: { vehicleIds: string[]; title: string; description: string; priority: string }) { if (isDevelopmentJsonMode()) throw unavailableFixtureMutation("Creating a maintenance request"); return request("/api/maintenance/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) }); }
export async function updateMaintenance(id: string, action: "reply" | "receive" | "assign" | "resolve" | "close", body?: Record<string, string>) { if (isDevelopmentJsonMode()) throw unavailableFixtureMutation("Updating a maintenance request"); return request(`/api/maintenance/${encodeURIComponent(id)}/${action}`, { method: action === "reply" ? "POST" : "PATCH", headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined }); }
export async function loadCompanies() { if (isDevelopmentJsonMode()) return developmentJsonProvider.loadInstallationCompanies(); const data = await request("/api/installations/companies"); return list<InstallationCompany>(data, ["companies"]); }
export async function loadInstallationReports(companyId = "", from = "", to = "") { if (isDevelopmentJsonMode()) return developmentJsonProvider.loadInstallationReports(companyId, from, to); const query = new URLSearchParams(); if (companyId) query.set("companyId", companyId); if (from) query.set("from", from); if (to) query.set("to", to); const data = await request(`/api/installations${query.size ? `?${query}` : ""}`); return list<InstallationReport>(data, ["reports"]); }
export async function loadInstallationUnits(companyId: string) { if (isDevelopmentJsonMode()) return developmentJsonProvider.loadInstallationUnits(companyId); const data = await request(`/api/installations/units?companyId=${encodeURIComponent(companyId)}`); return list<InstallationUnit>(data, ["units"]); }
// EDIT BY NADA: The confirmed legacy multipart contract is preserved; this function does not run until a user submits a validated form.
export async function createInstallation(form: FormData) { if (isDevelopmentJsonMode()) throw unavailableFixtureMutation("Creating an installation report"); return request("/api/installations", { method: "POST", body: form }); }
// EDIT BY NADA: Delete confirmed legacy installation report by ID.
export async function deleteInstallationReport(id: string) { if (isDevelopmentJsonMode()) throw unavailableFixtureMutation("Deleting an installation report"); return request(`/api/installations/${encodeURIComponent(id)}`, { method: "DELETE" }); }
export function installationPdfUrl(id: string, download = false) { if (isDevelopmentJsonMode()) return "/report-document.html?kind=installation&id=" + encodeURIComponent(id) + (download ? "&download=1" : ""); return `/api/installations/${encodeURIComponent(id)}/pdf${download ? "?download=1" : ""}`; }
// EDIT BY NADA: The existing admin-only maintenance export accepts status, priority and customer query filters; this helper performs no request itself.
export function maintenanceReportExportUrl(format: "pdf" | "xlsx", filters: { status?: string; priority?: string; customer?: string } = {}) { const query = new URLSearchParams({ format }); if (filters.status) query.set("status", filters.status); if (filters.priority) query.set("priority", filters.priority); if (filters.customer) query.set("customer", filters.customer); return `/api/maintenance/report/export?${query}`; }
