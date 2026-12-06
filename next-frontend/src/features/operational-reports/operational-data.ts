// EDIT BY NADA: Shared real-data-only filters for Offline, Battery, and Sensor report routes.
import type { FleetUnit } from "@/features/observer-reports/report-api";

export type OperationalKind = "offline" | "battery" | "sensors";
export type OperationalFilters = { search: string; account: string; deviceType: string; sort: "name" | "account" | "battery" };
export const initialOperationalFilters: OperationalFilters = { search: "", account: "all", deviceType: "all", sort: "name" };

export function batteryReading(unit: FleetUnit): number | null {
  if (unit.batteryStatus === "no_data" || unit.batteryVolts === null || unit.batteryVolts === undefined || unit.batteryVolts === "") return null;
  const value = Number(unit.batteryVolts); return Number.isFinite(value) && value >= 0 ? value : null;
}
// EDIT BY NADA: This is the existing approved Battery Down rule, not a new threshold.
export function isBatteryDown(unit: FleetUnit) { const value = batteryReading(unit); return value !== null && (value === 0 || (value > 0 && value < 8000)); }
export function filteredOperationalUnits(units: FleetUnit[], kind: OperationalKind, filters: OperationalFilters) {
  const term = filters.search.trim().toLowerCase();
  return units.filter((unit) => {
    if (kind === "offline" && !unit.isOffline) return false;
    if (kind === "battery" && !isBatteryDown(unit)) return false;
    if (filters.account !== "all" && unit.accountGroup !== filters.account) return false;
    if (filters.deviceType !== "all" && unit.deviceType !== filters.deviceType) return false;
    return !term || [unit.name, unit.accountGroup, unit.deviceType, unit.location].filter(Boolean).join(" ").toLowerCase().includes(term);
  }).sort((left, right) => filters.sort === "account" ? String(left.accountGroup || "").localeCompare(String(right.accountGroup || "")) || left.name.localeCompare(right.name) : filters.sort === "battery" ? (batteryReading(left) ?? Infinity) - (batteryReading(right) ?? Infinity) : left.name.localeCompare(right.name));
}
export const values = (units: FleetUnit[], field: "accountGroup" | "deviceType") => [...new Set(units.map((unit) => unit[field]).filter((value): value is string => Boolean(value)))].sort();
