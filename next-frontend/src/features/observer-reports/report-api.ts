// EDIT BY NADA: Browser-only, same-origin adapters for the existing Express contracts; no proxy, tokens or demo fallback.
// EDIT BY NADA: Keep optional identity fields returned by the existing session contract available to shared account presentation without inventing values.
export type SessionUser = { id?: string; username?: string; email?: string; role: string; employeeRole?: import("@/features/auth/employee-roles").EmployeeRole; displayName?: string; permissions?: Record<string, unknown> };
export type SessionResponse = { success: true; user: SessionUser };
// EDIT BY NADA: Keep the dashboard fields already returned by Express so All Units can render the real scoped directory.
export type FleetUnit = {
  id: number | string;
  name: string;
  identifier?: string;
  accountGroup?: string;
  deviceType?: string;
  isOffline?: boolean;
  lastMessageTime?: string;
  lastMessageAt?: string;
  location?: string;
  offlineDays?: number | string;
  offlineDurationHours?: number | string;
  batteryVolts?: number | string;
  deviceBatteryVolts?: number | string;
  batteryStatus?: string;
  signalStrength?: number | string | null;
  noData?: boolean;
  mobileNumber?: string;
  mileageSensor?: number | string;
  totalFuel?: number | string;
  fuelPercentage?: number | string;
  tankCapacity?: number | string;
};
export type FleetDashboard = { units: FleetUnit[]; counters: { totalUnits: number; onlineUnits: number; offlineUnits: number } };
export class ReportApiError extends Error {
  constructor(public status: number, message: string) { super(message); this.name = "ReportApiError"; }
}

// EDIT BY NADA: Share only this page's session read; failures remain retryable and never imply authorization.
let sessionRead: Promise<SessionResponse> | undefined;
export function canReadReports(user: SessionUser): boolean {
  return user.role === "admin" || Boolean(user.permissions?.units);
}
// EDIT BY NADA: All Units has the same existing Express `units` permission as Observer Reports.
export const canAccessUnits = canReadReports;
// EDIT BY NADA: An offline viewer shell is safe to open; protected data and exports still require a confirmed session.
export function reportAccess(user: SessionUser | null, loading: boolean) {
  const permitted=Boolean(user && canReadReports(user));
  return { openViewer: loading || !user || permitted, readData: !loading && permitted };
}
async function responseFor(url: string, signal?: AbortSignal): Promise<Response> {
  if (!/^\/api\/(?:me|dashboard|reports\/(?:view|view-sensors|export|export-sensors))(?:\?|$)/.test(url)) throw new ReportApiError(0, "Unsupported report address.");
  let response: Response;
  try { response = await fetch(url, { credentials: "same-origin", redirect: "error", cache: "no-store", signal }); }
  catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error;
    throw new ReportApiError(0, "The report service could not be reached. Please try again.");
  }
  if (!response.ok) {
    if (response.status === 401) sessionRead = undefined;
    const messages: Record<number, string> = {
      // EDIT BY NADA: Keep unavailable-session/service copy brief and avoid directing users to an unconnected local login route.
      401: "Your session has expired. Reopen Observer to continue.",
      403: "You do not have permission to view these reports.",
      404: "Reports are temporarily unavailable. Please retry.",
    };
    throw new ReportApiError(response.status, messages[response.status] || "The report service could not complete this request. Please try again.");
  }
  return response;
}
async function jsonFor(url: string, signal?: AbortSignal) {
  const response = await responseFor(url, signal);
  if (!response.headers.get("content-type")?.includes("application/json")) throw new ReportApiError(0, "The service returned an unexpected response.");
  // EDIT BY NADA: Do not expose raw response snippets if a service/proxy returns malformed JSON.
  let data;
  try { data = await response.json(); } catch { throw new ReportApiError(0, "The service returned an unexpected response."); }
  if (data?.success !== true) throw new ReportApiError(0, "The service did not confirm this request.");
  return data;
}
export function readReportSession(refresh = false): Promise<SessionResponse> {
  if (refresh) sessionRead = undefined;
  sessionRead ??= jsonFor("/api/me").then(data => {
    if (!data.user || typeof data.user.role !== "string") throw new ReportApiError(0, "The session response is incomplete.");
    return data as SessionResponse;
  }).catch(error => { sessionRead = undefined; throw error; });
  return sessionRead;
}
function textField(value: unknown): string | undefined { return typeof value === "string" ? value : undefined; }
function numberOrText(value: unknown): number | string | undefined { return typeof value === "number" || typeof value === "string" ? value : undefined; }
function dashboardUnit(unit: FleetUnit): FleetUnit {
  return {
    id: unit.id,
    name: unit.name,
    identifier: textField(unit.identifier),
    accountGroup: textField(unit.accountGroup),
    deviceType: textField(unit.deviceType),
    isOffline: typeof unit.isOffline === "boolean" ? unit.isOffline : undefined,
    lastMessageTime: textField(unit.lastMessageTime),
    lastMessageAt: textField(unit.lastMessageAt),
    location: textField(unit.location),
    offlineDays: numberOrText(unit.offlineDays),
    batteryVolts: numberOrText(unit.batteryVolts),
    deviceBatteryVolts: numberOrText(unit.deviceBatteryVolts),
    batteryStatus: textField(unit.batteryStatus),
    signalStrength: numberOrText(unit.signalStrength),
    noData: typeof unit.noData === "boolean" ? unit.noData : undefined,
    mobileNumber: textField(unit.mobileNumber),
    mileageSensor: numberOrText(unit.mileageSensor),
    totalFuel: numberOrText(unit.totalFuel),
    fuelPercentage: numberOrText(unit.fuelPercentage),
    tankCapacity: numberOrText(unit.tankCapacity),
  };
}
// EDIT BY NADA: Reuse the unchanged /api/dashboard contract and retain only its documented presentation fields.
export async function loadFleetDashboard(signal?: AbortSignal): Promise<FleetDashboard> {
  const data = await jsonFor("/api/dashboard", signal);
  if (!Array.isArray(data.units) || data.units.some((unit: FleetUnit) => !unit || !["number", "string"].includes(typeof unit.id) || typeof unit.name !== "string")) throw new ReportApiError(0, "The unit response is incomplete.");
  const counters = data.counters || {};
  return {
    units: data.units.map(dashboardUnit),
    counters: {
      totalUnits: Number.isFinite(Number(counters.totalUnits)) ? Number(counters.totalUnits) : data.units.length,
      onlineUnits: Number.isFinite(Number(counters.onlineUnits)) ? Number(counters.onlineUnits) : data.units.filter((unit: FleetUnit) => !unit.isOffline).length,
      offlineUnits: Number.isFinite(Number(counters.offlineUnits)) ? Number(counters.offlineUnits) : data.units.filter((unit: FleetUnit) => Boolean(unit.isOffline)).length,
    },
  };
}
export async function loadFleetUnits(signal?: AbortSignal): Promise<FleetUnit[]> {
  return (await loadFleetDashboard(signal)).units;
}
export async function loadReportHtml(url: string, signal?: AbortSignal): Promise<string> {
  const response = await responseFor(url, signal);
  if (!response.headers.get("content-type")?.includes("text/html")) throw new ReportApiError(0, "The service did not return a report.");
  return response.text();
}

// EDIT BY NADA: Validate the real response before handing it to the browser; HTML/errors must never be saved as PDF/XLSX.
export async function fetchReportFile(url: string, format: "pdf" | "xlsx", signal?: AbortSignal) {
  const response = await responseFor(url, signal);
  const type = response.headers.get("content-type") || "";
  const expected = format === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  if (!type.includes(expected)) throw new ReportApiError(0, "The service did not return the requested file type. Nothing was downloaded.");
  const blob = await response.blob();
  const bytes = new Uint8Array(await blob.slice(0,5).arrayBuffer());
  const valid = format === "pdf" ? String.fromCharCode(...bytes) === "%PDF-" : bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 3 && bytes[3] === 4;
  if (!valid) throw new ReportApiError(0, "The downloaded response is not the requested document. Nothing was saved.");
  const disposition = response.headers.get("content-disposition") || "";
  let filename = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1] || disposition.match(/filename="([^"]+)"/i)?.[1] || disposition.match(/filename=([^;]+)/i)?.[1] || `observer-report.${format}`;
  try { filename = decodeURIComponent(filename); } catch { filename = `observer-report.${format}`; }
  filename = filename.split(/[\\/]/).at(-1)?.replace(/[<>:"|?*\u0000-\u001f]/g, "_") || `observer-report.${format}`;
  if (!filename.toLowerCase().endsWith(`.${format}`)) filename = `observer-report.${format}`;
  return { blob, filename };
}
