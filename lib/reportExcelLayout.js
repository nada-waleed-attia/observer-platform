const { REPORT_ROWS_PER_PAGE, reportHeaderText, reportColumnWeights, reportRowHeight } = require('./reportTableLayout');

// Work on the generated workbook before serialization, preserving cell types, formulas and filters.
function applyReportExcelLayout(workbook) {
    for (const sheet of workbook.worksheets) {
        if (!sheet.rowCount || !sheet.columnCount) continue;
        const filter = sheet.autoFilter;
        const filterHeader = typeof filter === 'string' ? Number(/\d+/.exec(filter)?.[0]) : typeof filter?.from === 'string' ? Number(/\d+/.exec(filter.from)?.[0]) : filter?.from?.row;
        const titleRange = sheet.pageSetup.printTitlesRow;
        const frozen = sheet.views?.find(view => view.state === 'frozen')?.ySplit;
        const candidates = [];
        sheet.eachRow(row => { if (row.number <= 12 && row.cellCount > 1 && row.values.filter(Boolean).length > 1 && row.hasValues) candidates.push(row); });
        const styledHeader = candidates.find(row => {
            let styled = 0;
            row.eachCell(cell => { if (!cell.isMerged && (cell.fill?.type === 'pattern' && cell.fill.pattern === 'solid' || cell.font?.bold)) styled++; });
            return styled > 1;
        });
        const headerNumber = filterHeader || (titleRange ? Number(titleRange.split(':').pop()) : 0) || frozen || styledHeader?.number || 1;
        const header = sheet.getRow(headerNumber);
        const columns = sheet.columnCount;
        const headers = Array.from({ length: columns }, (_, index) => header.getCell(index + 1).text);
        const landscape = columns > 7, pageWidth = landscape ? 841.89 : 595.28, pageHeight = landscape ? 595.28 : 841.89;
        const weights = reportColumnWeights(headers), totalWeight = weights.reduce((sum, value) => sum + value, 0);
        // Excel's column widths are character units; allow for its five-pixel cell inset.
        const characterWidth = ((pageWidth - 56.74) / 0.75 - columns * 5) / 7;
        sheet.columns.forEach((column, index) => { column.width = Math.max(3, characterWidth * weights[index] / totalWeight); });
        header.height = 30;
        header.eachCell({ includeEmpty: true }, cell => {
            if (typeof cell.value === 'string') cell.value = reportHeaderText(cell.value);
            cell.alignment = { ...cell.alignment, horizontal: 'center', vertical: 'middle', wrapText: true };
            cell.font = { ...cell.font, size: columns > 10 ? 8 : 9, bold: true };
        });
        let repeatedHeight = 0;
        for (let number = 1; number <= headerNumber; number++) {
            const row = sheet.getRow(number);
            if (number !== headerNumber) row.height = Math.min(row.height || 15, 20);
            repeatedHeight += row.height || 15;
        }
        const available = pageHeight - pageWidth * 200 / 1240 - 6 - pageWidth * 0.1 - 18 - repeatedHeight - 4;
        const total = Math.max(0, sheet.rowCount - headerNumber);
        sheet.rowBreaks = [];
        for (let offset = 0; offset < total; offset++) {
            const row = sheet.getRow(headerNumber + 1 + offset);
            row.height = Math.floor(reportRowHeight(available, total, Math.floor(offset / REPORT_ROWS_PER_PAGE) * REPORT_ROWS_PER_PAGE) * 100) / 100;
            row.eachCell({ includeEmpty: true }, cell => {
                cell.alignment = { ...cell.alignment, horizontal: 'center', vertical: 'middle', wrapText: true };
                cell.font = { ...cell.font, size: columns > 10 ? 7 : 9 };
            });
            if (offset > 0 && offset % REPORT_ROWS_PER_PAGE === 0) sheet.getRow(headerNumber + offset).addPageBreak();
        }
        sheet.pageSetup = { ...sheet.pageSetup, paperSize: 9, orientation: landscape ? 'landscape' : 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: `1:${headerNumber}`, printArea: `A1:${sheet.getColumn(columns).letter}${sheet.rowCount}` };
    }
    return workbook;
}

module.exports = { applyReportExcelLayout };
