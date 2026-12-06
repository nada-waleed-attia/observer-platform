// EDIT BY NADA: Preserve the production report endpoint contracts and query order.
export type FleetReportFilter = "all" | "battery0" | "offline";
export type ReportMode = "unit" | "group";
export type ReportFormat = "xlsx" | "pdf";
// EDIT BY NADA: These three ranges already exist in the backend battery contract.
export type BatteryRange = "down" | "zero" | "low";

function withMode(url: string, mode: ReportMode): string {
  const query = `${url}&view=${encodeURIComponent(mode)}`;
  return mode === "group" ? `${query}&groupBy=account` : query;
}

export function fleetViewUrl(filter: FleetReportFilter, mode: ReportMode): string {
  return withMode(`/api/reports/view?filter=${encodeURIComponent(filter)}`, mode);
}

export function fleetExportUrl(
  filter: FleetReportFilter,
  format: ReportFormat,
  mode: ReportMode,
): string {
  return withMode(
    `/api/reports/export?filter=${encodeURIComponent(filter)}&format=${format}`,
    mode,
  );
}

export function nextReportMode(mode: ReportMode): ReportMode {
  return mode === "unit" ? "group" : "unit";
}

export const sensorViewUrl = "/api/reports/view-sensors";

export function sensorExportUrl(format: ReportFormat): string {
  return `/api/reports/export-sensors?format=${encodeURIComponent(format)}`;
}

// EDIT BY NADA: Match Preview's view-first actions without changing the existing API.
// The original helpers above remain for historical contract checks, not visual acceptance.
export function approvedFleetViewUrl(
  filter: FleetReportFilter,
  mode: ReportMode,
  battery: BatteryRange = "down",
  action: "view" | "export" = "view",
): string {
  if (filter !== "battery0" && action === "view") return fleetViewUrl(filter, mode);
  const query = new URLSearchParams({ filter: filter === "battery0" ? "battery" : filter, view: mode });
  if (filter === "battery0") query.set("battery", battery);
  return `/api/reports/view?${query}`;
}

// EDIT BY NADA: Actual exports keep real XLSX/PDF endpoints; never substitute Preview CSV.
export function approvedFleetExportUrl(filter: FleetReportFilter, format: ReportFormat, mode: ReportMode, battery: BatteryRange): string {
  const query = new URLSearchParams({ filter: filter === "battery0" ? "battery" : filter, format, view: mode });
  if (mode === "group") query.set("groupBy", "account");
  if (filter === "battery0") query.set("battery", battery);
  return `/api/reports/export?${query}`;
}
