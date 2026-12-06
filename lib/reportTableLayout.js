// Shared table geometry for downloaded PDFs, Excel workbooks and printed pages.
const REPORT_ROWS_PER_PAGE = 20;

function reportHeaderText(value) {
    return String(value ?? '').replace(/\bTotal\s+Fuel\b/gi, 'Total\nFuel')
        .replace(/\bFuel\s+(Detection|Det\.)/gi, 'Fuel\n$1')
        .replace(/\bTank\s+(Capacity|Cap\.)/gi, 'Tank\n$1')
        .replace(/إجمالي\s+الوقود/g, 'إجمالي\nالوقود').replace(/اكتشاف\s+الوقود/g, 'اكتشاف\nالوقود').replace(/سعة\s+الخزان/g, 'سعة\nالخزان');
}

function reportColumnWeights(headers) {
    return headers.map(header => {
        const label = String(header).replace(/\s+/g, ' ').trim().toLowerCase();
        if (/^(id|#|م)$/.test(label)) return 0.4;
        if (/account|customer|الحساب|العميل/.test(label)) return 1.65;
        if (/unit name|vehicle|اسم الوحدة|المركبة/.test(label)) return 1.55;
        if (/imei|serial|mobile|phone|الهاتف/.test(label)) return 1.3;
        if (/date|time|التاريخ/.test(label)) return 1.35;
        if (/notes|description|ملاحظات/.test(label)) return 1.8;
        return 1;
    });
}

function reportRowsOnPage(total, offset = 0) { return Math.max(1, Math.min(REPORT_ROWS_PER_PAGE, total - offset)); }
function reportRowHeight(available, total, offset = 0) { return Math.max(0, available) / reportRowsOnPage(total, offset); }

module.exports = { REPORT_ROWS_PER_PAGE, reportHeaderText, reportColumnWeights, reportRowsOnPage, reportRowHeight };
