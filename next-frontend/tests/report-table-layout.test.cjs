const test = require('node:test');
const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');
const { reportHeaderText, reportRowHeight } = require('../../lib/reportTableLayout');
const { applyReportExcelLayout } = require('../../lib/reportExcelLayout');

test('long fuel headings use two lines without altering their words or units', () => {
    for (const [source, formatted] of [['Total Fuel', 'Total\nFuel'], ['Total Fuel (L)', 'Total\nFuel (L)'], ['Fuel Detection', 'Fuel\nDetection'], ['Tank Capacity', 'Tank\nCapacity'], ['إجمالي الوقود', 'إجمالي\nالوقود']]) assert.equal(reportHeaderText(source), formatted);
    assert.equal(reportHeaderText('Unit Name'), 'Unit Name');
    assert.equal(reportRowHeight(300, 20), 15);
    assert.equal(reportRowHeight(300, 5), 60);
    assert.equal(reportRowHeight(300, 45, 40), 60);
});

test('Excel has centered cells, readable wrapped headings and explicit twenty-row page breaks with expanded remainders', async () => {
    for (const count of [0, 5, 20, 21, 45]) {
        const workbook = new ExcelJS.Workbook(), sheet = workbook.addWorksheet('Report');
        sheet.addRow(['ID', 'Unit Name', 'Total Fuel', 'Fuel Detection', 'Tank Capacity']);
        for (let index = 0; index < count; index++) sheet.addRow([index + 1, `UNIT-${index}`, { formula: '1+2', result: 3 }, 20, 60]);
        sheet.autoFilter = `A1:E${count + 1}`;
        sheet.views = [{ state: 'frozen', ySplit: 1 }];
        applyReportExcelLayout(workbook);
        applyReportExcelLayout(workbook); // Re-exporting must not duplicate page breaks.
        assert.equal(sheet.getCell('C1').value, 'Total\nFuel');
        assert.deepEqual(sheet.rowBreaks.map(item => item.id), Array.from({ length: Math.max(0, Math.ceil(count / 20) - 1) }, (_, index) => 21 + index * 20));
        assert.equal(sheet.pageSetup.printTitlesRow, '1:1');
        for (let offset = 0; offset < count; offset += 20) {
            const rows = Array.from({ length: Math.min(20, count - offset) }, (_, index) => sheet.getRow(2 + offset + index));
            assert.ok(rows.every(row => row.height === rows[0].height));
            assert.ok(Math.abs(rows.length * rows[0].height - Math.min(20, count) * sheet.getRow(2).height) < 0.21);
        }
        const restored = new ExcelJS.Workbook(); await restored.xlsx.load(await workbook.xlsx.writeBuffer());
        assert.equal(restored.worksheets[0].autoFilter, `A1:E${count + 1}`);
        if (count) {
            assert.deepEqual(restored.worksheets[0].getCell('C2').value, { formula: '1+2', result: 3 });
            assert.equal(restored.worksheets[0].getCell('B2').alignment.horizontal, 'center');
            assert.equal(restored.worksheets[0].getCell('B2').alignment.vertical, 'middle');
        }
    }
});
