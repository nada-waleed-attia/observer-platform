// EDIT BY NADA: Source-derived unit-detail contracts; no Wialon connection, invented fields, or runtime fixture fallback.
import type { SessionUser } from "@/features/observer-reports/report-api";
export { formatOfflineDuration } from "../../../../lib/offlineDuration.js";

export type Unit = {
  id?: string;
  deviceType?: string | null;
  signalStrength?: string | number | null;
  noData?: boolean | null;
  name?: string | null;
  accountGroup?: string | null;
  status?: string | null;
  isOffline?: boolean | null;
  lastMessageTime?: string | null;
  lastMessageAt?: string | null;
  offlineDays?: string | number | null;
  offlineDurationHours?: string | number | null;
  offlineSince?: string | null;
  location?: string | null;
  batteryVolts?: string | number | null;
  deviceBatteryVolts?: string | number | null;
  batterySource?: string | null;
  batteryStatus?: string | null;
  hasMileage?: boolean | null;
  hasFuel?: boolean | null;
};
export type UnitResult = { kind: "unit"; unit: Unit } | { kind: "error"; error: string } | { kind: "redirect"; destination: "/login.html" };
export type AccessResult = { kind: "allowed"; user: SessionUser } | { kind: "redirect"; destination: "/login.html" | "/index.html" };
export const unitIdFromSearch = (search: string) => new URLSearchParams(search).get("id");
export const unitUrl = (id: string) => `/api/units/${encodeURIComponent(id)}`;
export const unitExportUrl = (id: string | null) => id ? `/api/reports/export-unit/${encodeURIComponent(id)}` : null;

export async function readUnitAccess(): Promise<AccessResult> {
  const response = await fetch("/api/me", { credentials: "same-origin", cache: "no-store", redirect: "error" });
  // EDIT BY NADA: The original checkAuth redirects for every non-OK session response, not only 401.
  if (!response.ok) return { kind: "redirect", destination: "/login.html" };
  const data: { user?: SessionUser } = await response.json();
  if (!data.user || typeof data.user.role !== "string") throw new Error("Error loading unit data");
  // EDIT BY NADA: Mirror FMS's page-level requirePermission('units') without changing the scoped detail API's existing authorization.
  if (data.user.role !== "admin" && !data.user.permissions?.units) return { kind: "redirect", destination: "/index.html" };
  return { kind: "allowed", user: data.user };
}

export async function loadUnit(id: string | null): Promise<UnitResult> {
  if (!id) return { kind: "error", error: "No unit id provided in URL (?id=...)" };
  try {
    const response = await fetch(unitUrl(id), { credentials: "same-origin", cache: "no-store", redirect: "error" });
    if (response.status === 401) return { kind: "redirect", destination: "/login.html" };
    const data = await response.json();
    if (!data.success) return { kind: "error", error: typeof data.error === "string" && data.error ? data.error : "Failed to load unit" };
    if (!data.unit || typeof data.unit !== "object" || Array.isArray(data.unit)) return { kind: "error", error: "Error loading unit data" };
    return { kind: "unit", unit: data.unit as Unit };
  } catch { return { kind: "error", error: "Error loading unit data" }; }
}

// EDIT BY NADA: Match the original direct innerText assignments and voltage interpolation; do not apply Preview's replacement values.
export function unitFields(unit: Unit) {
  // EDIT BY NADA: HTMLElement.innerText converts null to empty text; undefined and voltage template literals retain normal string conversion.
  const innerText = (value: unknown) => value === null ? "" : String(value);
  return {
    name: innerText(unit.name), account: innerText(unit.accountGroup), status: innerText(unit.status),
    statusClass: unit.isOffline ? "offline" : "online", lastMessage: innerText(unit.lastMessageTime),
    offlineDays: innerText(unit.offlineDays), location: innerText(unit.location),
    battery: `${unit.batteryVolts} V`, deviceBattery: `${unit.deviceBatteryVolts} V`,
    batterySource: unit.batterySource || "none", batteryZero: unit.batteryStatus === "zero",
    mileage: unit.hasMileage ? "Yes" : "No", fuel: unit.hasFuel ? "Yes" : "No",
  };
}
