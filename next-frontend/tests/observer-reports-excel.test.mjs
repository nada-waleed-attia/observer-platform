// EDIT BY NADA: Verify XLSX loading boundaries, export error state, and workbook structure.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import ts from "typescript";

const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");
const observerReports = read("../src/features/observer-reports/ObserverReports.tsx");
const exportSource = read("../src/features/observer-reports/synthetic-excel-export.ts");
const require = createRequire(import.meta.url);
const compiled = ts.transpileModule(exportSource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText;
const compiledModule = { exports: {} };
new Function("require", "module", "exports", compiled)(require, compiledModule, compiledModule.exports);
const { createSyntheticExcelWorkbook } = compiledModule.exports;

test("ExcelJS is absent from initial module imports and loads only in the XLSX export handler", () => {
  assert.doesNotMatch(observerReports, /import\s+ExcelJS\s+from\s+["']exceljs["']/);
  const handler = observerReports.slice(observerReports.indexOf("const downloadExcel = async"), observerReports.indexOf("const downloadCsv ="));
  assert.match(handler, /await import\("\.\/synthetic-excel-export"\)/);
  assert.match(exportSource, /import ExcelJS from ["']exceljs["']/);
  assert.match(handler, /exportInProgress\.current/);
  assert.match(observerReports, /disabled=\{exportingExcel\} aria-busy=\{exportingExcel\}/);
  assert.match(observerReports, /\{exportingExcel \? "Preparing Excel…" : "Excel"\}/);
});

test("ExcelJS loading and workbook errors are surfaced and the export button is always released", () => {
  const handler = observerReports.slice(observerReports.indexOf("const downloadExcel = async"), observerReports.indexOf("const downloadCsv ="));
  assert.match(handler, /catch \(cause\) \{\s*setExportError\(cause instanceof Error \? cause\.message : "The Excel report could not be created\."\);/);
  assert.match(handler, /finally \{\s*exportInProgress\.current = false;\s*setExportingExcel\(false\);/);
  assert.match(observerReports, /role="alert"\>\{exportError\}/);
});

test("workbook preserves worksheet, headers, rows, formatting, filter, freeze panes, and logo placement", () => {
  const headers = ["ID", "Unit Name", "IMEI", "Mobile Number", "Account", "Status", "Offline duration (hours)", "Battery (V)", "Internal Battery", "Mileage", "Total Fuel", "Fuel (L)", "Fuel %", "Fuel Detection", "Tank Capacity"];
  const reportTitle = "Fleet report";
  const workbook = createSyntheticExcelWorkbook({
    headers,
    rows: [["1", "Unit A", "IMEI-A", "0100", "Account A", "Offline", "48 h", "7.5", "—", "120", "40", "12", "80", "CAN", "60"]],
    grouped: false,
    columnWidths: [50, 120, 130, 135, 180, 100, 150, 100, 120, 105, 105, 90, 80, 130, 110],
    reportTitle,
    count: 1,
    language: "en",
    logoBase64: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p8sAAAAASUVORK5CYII=",
    logoWidth: 90,
    logoHeight: 36,
  });
  const sheet = workbook.getWorksheet("Fleet report");
  assert.ok(sheet);
  assert.deepEqual(sheet.columns.map((column) => column.header), headers);
  assert.deepEqual(sheet.views, [{ state: "frozen", ySplit: 4 }]);
  assert.equal(sheet.getCell("D1").value, reportTitle);
  assert.deepEqual(sheet.getCell("D1").font, { bold: true, size: 18, color: { argb: "FF31553A" } });
  assert.equal(sheet.getCell("A3").value, "1 records");
  assert.deepEqual(sheet.getRow(4).values.slice(1), headers);
  assert.equal(sheet.getRow(5).getCell(1).value, 1);
  assert.equal(sheet.getRow(5).getCell(4).value, "0100");
  assert.equal(sheet.getRow(5).getCell(7).value, 48);
  assert.equal(sheet.getRow(5).getCell(1).numFmt, "@");
  assert.deepEqual(sheet.getRow(4).getCell(1).fill, { type: "pattern", pattern: "solid", fgColor: { argb: "FFE7F0DF" } });
  assert.deepEqual(sheet.autoFilter, { from: { row: 4, column: 1 }, to: { row: 5, column: 15 } });
  assert.deepEqual(sheet.getImages()[0].range.ext, { width: 90, height: 36 });
});
