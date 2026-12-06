// EDIT BY NADA: Build the existing synthetic XLSX structure independently of when ExcelJS is loaded.
import ExcelJS from "exceljs";
import { applyReportExcelLayout } from "../../../../lib/reportExcelLayout.js";

export function createSyntheticExcelWorkbook(
  {
    headers,
    rows,
    grouped,
    columnWidths,
    reportTitle,
    count,
    language,
    logoBase64,
    logoWidth,
    logoHeight,
  }: {
    headers: string[];
    rows: string[][];
    grouped: boolean;
    columnWidths: number[];
    reportTitle: string;
    count: number;
    language: "en" | "ar";
    logoBase64: string;
    logoWidth: number;
    logoHeight: number;
  },
) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Observer Fleet";
  workbook.subject = reportTitle;
  const worksheet = workbook.addWorksheet("Fleet report", { views: [{ state: "frozen", ySplit: 4 }] });
  worksheet.columns = headers.map((header, index) => ({ header, key: `column-${index}`, width: Math.max(12, Math.round(columnWidths[index] / 7)) }));
  worksheet.mergeCells(1, 1, 2, Math.min(3, headers.length));
  worksheet.mergeCells(1, Math.min(4, headers.length), 2, headers.length);
  worksheet.getCell(1, Math.min(4, headers.length)).value = reportTitle;
  worksheet.getCell(1, Math.min(4, headers.length)).font = { bold: true, size: 18, color: { argb: "FF31553A" } };
  worksheet.getCell(1, Math.min(4, headers.length)).alignment = { vertical: "middle", horizontal: "left" };
  worksheet.getRow(1).height = 30;
  worksheet.getRow(2).height = 26;
  const imageId = workbook.addImage({ base64: logoBase64, extension: "png" });
  worksheet.addImage(imageId, { tl: { col: 0.1, row: 0.1 }, ext: { width: logoWidth, height: logoHeight } });
  worksheet.mergeCells(3, 1, 3, headers.length);
  worksheet.getCell(3, 1).value = `${count} ${language === "en" ? "records" : "سجل"}`;
  worksheet.getCell(3, 1).font = { italic: true, color: { argb: "FF71816D" } };
  worksheet.addRow(headers);
  const headerRow = worksheet.getRow(4);
  headerRow.height = 34;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FF31553A" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE7F0DF" } };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    cell.border = { bottom: { style: "thin", color: { argb: "FFC9D8C2" } } };
  });
  const numericColumns = grouped ? [1, 2, 3, 4] : [0, 6, 7, 8, 9, 10, 11, 12, 14];
  for (const row of rows) {
    const excelRow = row.map((value, index) => {
      if (!numericColumns.includes(index) || value === "—") return value;
      const number = Number(String(value).replace(/ h$/, ""));
      return Number.isFinite(number) ? number : value;
    });
    const dataRow = worksheet.addRow(excelRow);
    dataRow.eachCell((cell, columnNumber) => {
      cell.alignment = { horizontal: "center", vertical: "middle" };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: dataRow.number % 2 ? "FFF6F9F2" : "FFFFFEFB" } };
      cell.border = { bottom: { style: "hair", color: { argb: "FFE0E9DA" } } };
      if (columnNumber === 1) cell.numFmt = "@";
    });
  }
  worksheet.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4 + rows.length, column: headers.length } };
  return applyReportExcelLayout(workbook) as ExcelJS.Workbook;
}
