// Shared Observer stationery for every PDF export. No database or network dependencies.
const fs = require('node:fs');
const path = require('node:path');
const { PassThrough } = require('node:stream');
const PDFDocument = require('pdfkit');
const { REPORT_ROWS_PER_PAGE, reportHeaderText, reportColumnWeights, reportRowHeight } = require('./reportTableLayout');

const projectRoot = fs.existsSync(path.join(process.cwd(), 'lib', 'fonts')) ? process.cwd() : path.resolve(process.cwd(), '..');
const letterheadPath = path.join(projectRoot, 'next-frontend', 'public', 'assets', 'observer-letterhead.png');
const landscapeHeaderPath = path.join(projectRoot, 'next-frontend', 'public', 'assets', 'observer-letterhead-header.png');
const footerPath = path.join(projectRoot, 'next-frontend', 'public', 'assets', 'observer-letterhead-footer.png');
const registeredDocuments = new WeakSet();

function prepareFonts(doc) {
    if (registeredDocuments.has(doc)) return;
    doc.registerFont('ObserverArabic', path.join(projectRoot, 'lib', 'fonts', 'NotoNaskhArabic-Regular.ttf'));
    doc.registerFont('ObserverArabicBold', path.join(projectRoot, 'lib', 'fonts', 'NotoNaskhArabic-Bold.ttf'));
    registeredDocuments.add(doc);
}

function textFont(doc, text, bold) {
    prepareFonts(doc);
    return /[\u0600-\u06ff\u0750-\u077f]/.test(String(text)) ? (bold ? 'ObserverArabicBold' : 'ObserverArabic') : (bold ? 'Helvetica-Bold' : 'Helvetica');
}

function drawAutoText(doc, value, x, y, options = {}) {
    const text = String(value ?? '');
    const { fontSize = 10, bold = false, color = '#273d32', ...settings } = options;
    doc.font(textFont(doc, text, bold)).fontSize(fontSize).fillColor(color);
    // Shape complete Arabic lines instead of caching and reversing each word separately.
    doc.text(text, x, y, { lineBreak: false, ...(/[\u0600-\u06ff]/.test(text) ? { features: [] } : {}), ...settings });
}

function reportPageLayout(doc) {
    const footerTop = doc.page.height - doc.page.width * 0.1;
    return { left: 32, right: 32, top: Math.ceil(doc.page.width * 200 / 1240) + 6, bottom: footerTop - 24, pageNumberY: footerTop - 12 };
}

function drawLetterheadBackground(doc) {
    const width = doc.page.width, height = doc.page.height;
    doc.save();
    doc.rect(0, 0, width, height).fill('#ffffff');
    doc.rect(0, 0, width, height).clip();
    // EDIT BY NADA: Use the wide header crop for landscape pages and the full artwork for portrait pages.
    const landscape = width > height;
    doc.image(landscape ? landscapeHeaderPath : letterheadPath, 0, 0, { width });
    doc.image(footerPath, 0, height - width * 0.1, { width });
    doc.restore();
}

function addReportPageNumbers(doc, label = (page, count) => `Page ${page} of ${count}`) {
    const range = doc.bufferedPageRange();
    for (let index = 0; index < range.count; index++) {
        doc.switchToPage(range.start + index);
        drawAutoText(doc, label(index + 1, range.count), 32, reportPageLayout(doc).pageNumberY, { width: doc.page.width - 64, align: 'center', fontSize: 8, color: '#67746b' });
    }
}

function valueText(value) {
    if (value === null || value === undefined || value === '') return '—';
    if (Array.isArray(value)) return value.map(valueText).join(', ');
    if (typeof value === 'object') return String(value.text ?? value.t ?? value.value ?? '—');
    return String(value);
}

/** @param {{title?: string, subtitle?: string, sections?: Array<{title?: string, headers: string[], rows: unknown[][]}>, headers?: string[], rows?: unknown[][], lang?: string, landscape?: boolean}} options */
function buildGenericReportPdf(options, stream) {
    const { title = 'Observer Report', subtitle = '', lang = 'en' } = options;
    const sections = options.sections ?? [{ headers: options.headers ?? [], rows: options.rows ?? [] }];
    const landscape = options.landscape ?? sections.some(section => section.headers.length > 7);
    const doc = new PDFDocument({ size: 'A4', layout: landscape ? 'landscape' : 'portrait', margin: 0, autoFirstPage: false, bufferPages: true });
    doc.info.Title = title;
    doc.info.Author = 'Observer Fleet';
    doc.pipe(stream);
    const align = lang === 'ar' ? 'right' : 'left';
    let y;
    function newPage() {
        doc.addPage();
        drawLetterheadBackground(doc);
        const layout = reportPageLayout(doc);
        y = layout.top;
        drawAutoText(doc, title, layout.left, y, { width: doc.page.width - 64, fontSize: 15, bold: true, align });
        y += 22;
        if (subtitle) {
            drawAutoText(doc, subtitle, layout.left, y, { width: doc.page.width - 64, height: 14, ellipsis: true, fontSize: 9, color: '#64725e', align });
            y += 18;
        }
    }
    newPage();
    for (const [sectionIndex, section] of sections.entries()) {
        if (sectionIndex > 0) newPage();
        if (y + 65 > reportPageLayout(doc).bottom) newPage();
        if (section.title) {
            drawAutoText(doc, section.title, 32, y, { width: doc.page.width - 64, height: 24, ellipsis: true, fontSize: 11, bold: true, align });
            y += 20;
        }
        const headers = section.headers.map(header => reportHeaderText(valueText(header)));
        if (!headers.length) continue;
        const weights = reportColumnWeights(headers), totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
        const widths = weights.map(weight => (doc.page.width - 64) * weight / totalWeight);
        const positions = widths.map((_, index) => 32 + widths.slice(0, index).reduce((sum, width) => sum + width, 0));
        const fontSize = headers.length > 10 ? 7.25 : headers.length > 7 ? 8 : 9;
        function tableHeader() {
            const height = 29;
            doc.rect(32, y, doc.page.width - 64, height).fill('#eaf0df');
            headers.forEach((header, index) => {
                doc.font(textFont(doc, header, true)).fontSize(fontSize);
                const textHeight = Math.min(height - 6, doc.heightOfString(header, { width: widths[index] - 6 }));
                drawAutoText(doc, header, positions[index] + 3, y + (height - textHeight) / 2, { width: widths[index] - 6, height: height - 6, ellipsis: true, fontSize, bold: true, align: 'center', lineBreak: true });
            });
            y += height;
        }
        tableHeader();
        let pageRows = 0;
        let rowHeight = reportRowHeight(reportPageLayout(doc).bottom - y, section.rows.length);
        for (const [rowIndex, row] of section.rows.entries()) {
            if (pageRows === REPORT_ROWS_PER_PAGE) {
                newPage();
                if (section.title) {
                    drawAutoText(doc, section.title, 32, y, { width: doc.page.width - 64, height: 24, ellipsis: true, fontSize: 11, bold: true, align });
                    y += 20;
                }
                tableHeader();
                pageRows = 0;
                rowHeight = reportRowHeight(reportPageLayout(doc).bottom - y, section.rows.length, rowIndex);
            }
            const values = headers.map((_, index) => valueText(row[index]));
            if (rowIndex % 2) doc.rect(32, y, doc.page.width - 64, rowHeight).fill('#f7f9f3');
            values.forEach((text, index) => {
                let cellFontSize = fontSize;
                doc.font(textFont(doc, text, false)).fontSize(cellFontSize);
                while (cellFontSize > 6.25 && doc.heightOfString(text, { width: widths[index] - 6 }) > rowHeight - 4) {
                    cellFontSize = Math.max(6.25, cellFontSize - 0.25);
                    doc.fontSize(cellFontSize);
                }
                const textHeight = Math.min(rowHeight - 4, doc.heightOfString(text, { width: widths[index] - 6 }));
                drawAutoText(doc, text, positions[index] + 3, y + (rowHeight - textHeight) / 2, { width: widths[index] - 6, height: rowHeight - 4, ellipsis: true, fontSize: cellFontSize, align: 'center', lineBreak: true });
            });
            doc.moveTo(32, y + rowHeight).lineTo(doc.page.width - 32, y + rowHeight).lineWidth(0.4).strokeColor('#dbe2d3').stroke();
            y += rowHeight;
            pageRows++;
        }
        if (!section.rows.length) {
            drawAutoText(doc, lang === 'ar' ? 'لا توجد بيانات' : 'No report rows.', 37, y + 8, { width: doc.page.width - 74, fontSize: 9, align });
            y += 28;
        }
        y += 22;
    }
    addReportPageNumbers(doc);
    doc.end();
    return doc;
}

function buildSmsReportPdf({ logs = [], totalSent = 0, totalFailed = 0, total = 0, periodLabel = '', lang = 'en' }, stream) {
    return buildGenericReportPdf({
        title: lang === 'ar' ? 'تقرير الرسائل' : 'Messages Report',
        subtitle: `${periodLabel} · Total: ${total} · Sent: ${totalSent} · Failed: ${totalFailed}`,
        lang,
        headers: lang === 'ar' ? ['م', 'رقم الهاتف', 'الوحدة', 'العميل', 'القناة', 'المصدر', 'الحالة', 'التاريخ', 'الخطأ'] : ['#', 'Phone number', 'Unit', 'Customer', 'Channel', 'Source', 'Status', 'Date', 'Error'],
        rows: logs.map((log, index) => [index + 1, log.receiverMSISDN ?? log.phoneNumber ?? log.phone ?? log.to, log.unitName ?? log.unit, log.customerName, log.channel === 'whatsapp' ? 'WhatsApp' : 'SMS', log.source === 'alert' ? 'Auto alert (Wialon)' : 'Manual', log.status === 'failed' ? 'Failed' : 'Submitted', log.createdAt ? new Date(log.createdAt).toLocaleString('en-GB', { timeZone: 'Africa/Cairo' }) : log.date, log.errorMessage]),
    }, stream);
}

function buildReportBuffer(options) {
    return new Promise((resolve, reject) => {
        const stream = new PassThrough(), chunks = [];
        stream.on('data', chunk => chunks.push(chunk));
        stream.on('error', reject);
        stream.on('end', () => resolve(Buffer.concat(chunks)));
        try { buildGenericReportPdf(options, stream).on('error', reject); } catch (error) { reject(error); }
    });
}

module.exports = { drawAutoText, drawLetterheadBackground, reportPageLayout, addReportPageNumbers, buildGenericReportPdf, buildSmsReportPdf, buildReportBuffer };
