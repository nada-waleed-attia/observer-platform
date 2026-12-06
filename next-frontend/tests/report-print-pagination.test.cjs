const test = require('node:test');
const assert = require('node:assert/strict');
const PDFDocument = require('pdfkit');
const { buildReportBuffer, reportPageLayout } = require('../../lib/reportDocument');

test('PDF reports print twenty complete rows per page in portrait and landscape, including the last remainder', async () => {
    const originalText = PDFDocument.prototype.text;
    const originalAddPage = PDFDocument.prototype.addPage;
    let active = false, page = 0, calls = [];
    PDFDocument.prototype.addPage = function (...args) { if (active) page++; return originalAddPage.apply(this, args); };
    PDFDocument.prototype.text = function (value, x, y, options) {
        if (active && /^UNIT-\d{3}$/.test(String(value))) calls.push({ page, value, y, rowHeight: options.height + 4, align: options.align, fontSize: this._fontSize, bottom: reportPageLayout(this).bottom });
        return originalText.call(this, value, x, y, options);
    };
    try {
        for (const columns of [3, 15]) for (const count of [5, 20, 21, 45]) {
            page = 0; calls = []; active = true;
            const pdf = await buildReportBuffer({ title: 'Twenty-row report', subtitle: 'Print pagination', headers: Array.from({ length: columns }, (_, i) => `Field ${i}`), rows: Array.from({ length: count }, (_, i) => [`UNIT-${String(i).padStart(3, '0')}`, ...Array.from({ length: columns - 1 }, () => 'Nada Offline Unit 123 · DEVICE-123456789')]) });
            active = false;
            const pages = Math.ceil(count / 20);
            assert.equal((pdf.toString('latin1').match(/\/Type \/Page\b/g) ?? []).length, pages);
            assert.deepEqual(Array.from({ length: pages }, (_, index) => calls.filter(call => call.page === index + 1).length), Array.from({ length: pages }, (_, index) => Math.min(20, count - index * 20)));
            assert.equal(new Set(calls.map(call => call.value)).size, count);
            assert.ok(calls.every(call => call.y + 1 < call.bottom));
            assert.ok(calls.every(call => call.align === 'center' && call.fontSize >= 6.25));
            for (let pageNumber = 1; pageNumber <= pages; pageNumber++) {
                const onPage = calls.filter(call => call.page === pageNumber);
                assert.ok(onPage.every(row => Math.abs(row.rowHeight - onPage[0].rowHeight) < 0.01));
                assert.ok(Math.abs(onPage[0].rowHeight * onPage.length - calls[0].rowHeight * Math.min(20, count)) < 0.01, 'each page distributes its actual rows over the same available height');
            }
        }
    } finally { PDFDocument.prototype.text = originalText; PDFDocument.prototype.addPage = originalAddPage; }
});
