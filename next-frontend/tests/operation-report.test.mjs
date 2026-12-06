// EDIT BY NADA: Focused Operation Report route and visible-label regression coverage; no report data is mutated.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");
const report = read("../src/features/maintenance-report/MaintenanceReport.tsx");
const activeRoute = read("../src/app/operation-report.html/page.tsx");
const legacyRoute = read("../src/app/maintenance-report.html/page.tsx");
const sidebar = read("../src/features/all-units/AllUnitsSidebar.tsx");

test("Operation Report is the active route and the former URL remains a compatibility redirect", () => {
  assert.match(activeRoute, /EDIT BY NADA/);
  assert.match(activeRoute, /MaintenanceReport/);
  assert.match(legacyRoute, /redirect\("\/operation-report\.html"\)/);
});

test("Operation Report exposes the screenshot-aligned report, filter, vehicle, and technician controls", () => {
  for (const label of [
    "Operation Report", "New Operation Report", "Operation history", "Company shown on the report *",
    "Operation date *", "Removed device", "Replacement device", "Vehicle operation photos",
    "Technician details", "Save report", "Search reports", "Refresh reports", "Select a simulated device identifier", "Use simulated identifier",
  ]) assert.match(report, new RegExp(label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.match(report, /type="file"/);
  assert.match(report, /type="date"/);
  assert.match(report, /type="submit"/);
  assert.match(report, /changeFilter/);
});

test("the active shared sidebar navigates to Operation Report", () => {
  assert.match(sidebar, /operation-report\.html/);
  assert.match(sidebar, /Operation Report/);
});
