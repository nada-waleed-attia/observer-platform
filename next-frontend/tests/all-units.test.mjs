// EDIT BY NADA: Isolated tests for the All Units filter and export-query behavior.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/features/all-units/units-data.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const dataUrl = `data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`;
const { dashboardExportUrl, filteredUnits, initialUnitFilters } = await import(dataUrl);

const units = [
  { id: 1, name: "Alpha", accountGroup: "Nile", isOffline: false, batteryVolts: 12000 },
  { id: 2, name: "Bravo", accountGroup: "Delta", isOffline: true, batteryVolts: 0 },
  { id: 3, name: "Cairo", accountGroup: "Nile", isOffline: true, batteryVolts: 9000 },
];

test("filters connection, search and literal Battery Down rule together", () => {
  assert.deepEqual(filteredUnits(units, { ...initialUnitFilters, connection: "offline", battery: "down", search: "bravo" }).map((unit) => unit.id), [2]);
});

test("sorts unit names and preserves an empty result without inventing data", () => {
  assert.deepEqual(filteredUnits(units, { ...initialUnitFilters, sort: "name-desc" }).map((unit) => unit.name), ["Cairo", "Bravo", "Alpha"]);
  assert.equal(filteredUnits(units, { ...initialUnitFilters, search: "not present" }).length, 0);
});

test("uses the existing export endpoint and includes active filters", () => {
  const url = dashboardExportUrl("pdf", { ...initialUnitFilters, connection: "offline", battery: "down", search: "Nile", sort: "battery-asc" });
  assert.equal(url, "/api/reports/export?filter=all&format=pdf&connection=offline&battery=down&sort=battery-asc&search=Nile");
});
