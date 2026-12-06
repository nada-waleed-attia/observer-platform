// EDIT BY NADA: Pure filtering mirrors the existing dashboard/report query semantics without creating a second API contract.
import type { FleetUnit } from "@/features/observer-reports/report-api";

export type UnitConnection = "all" | "online" | "offline";
export type UnitBattery = "all" | "down";
export type UnitSort = "name-asc" | "name-desc" | "battery-asc" | "battery-desc";
export type UnitFilters = { search: string; connection: UnitConnection; battery: UnitBattery; sort: UnitSort };

export const initialUnitFilters: UnitFilters = { search: "", connection: "all", battery: "all", sort: "name-asc" };

function reading(value: FleetUnit["batteryVolts"]): number | null {
  const result = Number(value);
  return Number.isFinite(result) ? result : null;
}

// EDIT BY NADA: Preserve the approved Battery Down rule: 0 V or any positive reading below 8000 V.
export function isBatteryDown(unit: FleetUnit): boolean {
  const value = reading(unit.batteryVolts);
  return value !== null && (value === 0 || (value > 0 && value < 8000));
}

export function filteredUnits(units: FleetUnit[], filters: UnitFilters): FleetUnit[] {
  const term = filters.search.trim().toLowerCase();
  const result = units.filter(unit => {
    if (filters.connection === "offline" && !unit.isOffline) return false;
    if (filters.connection === "online" && unit.isOffline) return false;
    if (filters.battery === "down" && !isBatteryDown(unit)) return false;
    if (!term) return true;
    return [unit.name, unit.accountGroup, unit.location, unit.lastMessageTime, unit.isOffline ? "offline" : "online"]
      .filter(Boolean).join(" ").toLowerCase().includes(term);
  });
  const direction = filters.sort.endsWith("desc") ? -1 : 1;
  return [...result].sort((left, right) => {
    if (filters.sort.startsWith("battery")) return direction * ((reading(left.batteryVolts) || 0) - (reading(right.batteryVolts) || 0));
    return direction * String(left.name || "").localeCompare(String(right.name || ""));
  });
}

export function dashboardExportUrl(format: "pdf" | "xlsx", filters: UnitFilters): string {
  const query = new URLSearchParams({ filter: "all", format, connection: filters.connection, battery: filters.battery, sort: filters.sort });
  if (filters.search.trim()) query.set("search", filters.search.trim());
  return `/api/reports/export?${query}`;
}

export function formatUnitValue(value: unknown, suffix = ""): string {
  if (value === null || value === undefined || value === "" || value === "null" || value === "undefined") return "—";
  return `${String(value)}${suffix}`;
}
