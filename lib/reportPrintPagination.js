// Shared by standalone Express reports and React report viewers. Original rows stay untouched.
const { REPORT_ROWS_PER_PAGE, reportHeaderText, reportColumnWeights } = require('./reportTableLayout');
function installReportPrintPagination(root, { rowsPerPage = REPORT_ROWS_PER_PAGE, formatHeader = reportHeaderText, columnWeights = reportColumnWeights } = {}) {
    if (!root) return () => {};
    const cleanup = () => {
        root.querySelector(':scope > .observer-report-print-pages')?.remove();
        root.classList.remove('observer-report-printing');
    };
    const prepare = () => {
        cleanup();
        const tables = Array.from(root.querySelectorAll('table')).filter(table => !table.closest('.observer-report-print-pages'));
        if (!tables.length) return;
        const pages = document.createElement('div');
        pages.className = 'observer-report-print-pages';
        const title = root.querySelector('h1')?.textContent || 'Observer Report';
        const subtitle = root.querySelector('.subtitle')?.textContent || '';
        const summary = Array.from(root.querySelectorAll('.summary .stat')).map(item => item.textContent.trim().replace(/\s+/g, ' ')).join(' · ');
        for (const original of tables) {
            const rows = Array.from(original.tBodies).flatMap(body => Array.from(body.rows)).filter(row => !row.hidden && row.style.display !== 'none');
            for (let offset = 0; offset < Math.max(1, rows.length); offset += rowsPerPage) {
                const page = document.createElement('section');
                page.className = 'observer-report-print-page';
                const content = document.createElement('div');
                content.className = 'observer-report-print-content';
                const heading = document.createElement('h1');
                heading.textContent = title;
                content.append(heading);
                if (subtitle) { const line = document.createElement('p'); line.textContent = subtitle; content.append(line); }
                if (summary) { const line = document.createElement('p'); line.textContent = summary; content.append(line); }
                const table = original.cloneNode(false);
                table.removeAttribute('style');
                for (const child of original.children) if (['CAPTION', 'COLGROUP', 'THEAD'].includes(child.tagName)) table.append(child.cloneNode(true));
                table.querySelectorAll('colgroup').forEach(group => group.remove());
                const headings = Array.from(table.tHead?.rows[0]?.cells ?? []);
                const widths = columnWeights(headings.map(cell => cell.textContent.trim()));
                const totalWidth = widths.reduce((sum, width) => sum + width, 0);
                const group = document.createElement('colgroup');
                widths.forEach(width => { const col = document.createElement('col'); col.style.width = `${width / totalWidth * 100}%`; group.append(col); });
                table.prepend(group);
                const body = document.createElement('tbody');
                rows.slice(offset, offset + rowsPerPage).forEach(row => body.append(row.cloneNode(true)));
                table.append(body);
                if (offset + rowsPerPage >= rows.length && original.tFoot) table.append(original.tFoot.cloneNode(true));
                table.querySelectorAll('th').forEach(cell => { cell.textContent = formatHeader(cell.textContent.trim()); });
                body.querySelectorAll('td').forEach(cell => {
                    const text = document.createElement('div');
                    text.className = 'observer-report-print-cell';
                    while (cell.firstChild) text.append(cell.firstChild);
                    cell.append(text);
                });
                content.append(table);
                page.append(content);
                pages.append(page);
            }
        }
        const total = pages.children.length;
        for (const [index, page] of Array.from(pages.children).entries()) {
            const number = document.createElement('p');
            number.className = 'observer-report-print-number';
            number.textContent = `${index + 1} / ${total}`;
            page.append(number);
        }
        // Clones must not compete with application IDs or expose interactive controls in print.
        pages.querySelectorAll('[id]').forEach(element => element.removeAttribute('id'));
        root.append(pages);
        root.classList.add('observer-report-printing');
        // beforeprint fires before print media is active in some Chromium paths.
        // Measure an offscreen copy using the same dimensions and styles as the printed page.
        pages.setAttribute('data-preparing', '');
        for (const page of pages.children) {
            const content = page.firstElementChild;
            const table = content.querySelector('table');
            const body = table.tBodies[0];
            const tableTop = table.getBoundingClientRect().top - content.getBoundingClientRect().top;
            const headingHeight = table.tHead?.getBoundingClientRect().height ?? 0;
            const footerHeight = table.tFoot?.getBoundingClientRect().height ?? 0;
            const available = page.clientHeight - 22 - tableTop - headingHeight - footerHeight;
            const rowHeight = Math.floor(available / Math.max(1, body.rows.length) * 64) / 64;
            content.style.setProperty('--observer-print-row-height', `${Math.max(1, rowHeight)}px`);
            content.querySelectorAll('.observer-report-print-cell').forEach(cell => {
                let size = 7;
                while (cell.scrollHeight > rowHeight - 1 && size > 6.5) {
                    size -= 0.25;
                    cell.style.fontSize = `${size}pt`;
                }
            });
        }
        pages.removeAttribute('data-preparing');
    };
    window.addEventListener('beforeprint', prepare);
    window.addEventListener('afterprint', cleanup);
    return () => {
        window.removeEventListener('beforeprint', prepare);
        window.removeEventListener('afterprint', cleanup);
        cleanup();
    };
}

const reportPrintPaginationCss = `
.observer-report-print-pages { display:none; }
.observer-report-printing .observer-report-print-pages[data-preparing] { display:block!important; position:fixed; left:-10000px; top:0; width:273mm; visibility:hidden; pointer-events:none; }
  .observer-report-printing .observer-report-print-page { position:relative; display:block; width:273mm; height:123.5mm; padding:0; margin:0; border:0; break-after:page; break-inside:avoid; background:white; color:#243c30; }
  .observer-report-printing .observer-report-print-page:last-child { break-after:auto; }
  .observer-report-printing .observer-report-print-content { display:block; width:273mm; padding:0; margin:0; }
  .observer-report-printing .observer-report-print-content h1 { margin:0 0 2mm; padding:0; color:#294c35; font:700 12pt Arial,sans-serif; }
  .observer-report-printing .observer-report-print-content p { margin:0 0 1.5mm; color:#64725e; font:8pt Arial,sans-serif; }
  .observer-report-printing .observer-report-print-content table { display:table; width:100%!important; min-width:0!important; table-layout:fixed; border-collapse:collapse; font:var(--observer-print-font,7pt)/1.15 Arial,sans-serif!important; }
  .observer-report-printing .observer-report-print-content thead { display:table-header-group; }
  .observer-report-printing .observer-report-print-content th, .observer-report-printing .observer-report-print-content td { position:static!important; box-sizing:border-box; padding:1pt 2pt!important; white-space:normal!important; overflow-wrap:anywhere; font:inherit!important; color:#243c30; text-align:center!important; vertical-align:middle!important; border-bottom:0.4pt solid #dbe2d3; }
  .observer-report-printing .observer-report-print-content th { height:9mm; white-space:pre-line!important; font-weight:700!important; background:#eaf0df!important; print-color-adjust:exact; }
  .observer-report-printing .observer-report-print-content tbody tr { height:var(--observer-print-row-height)!important; }
  .observer-report-printing .observer-report-print-content tbody td { height:var(--observer-print-row-height)!important; }
  .observer-report-printing .observer-report-print-content tbody td { padding:0 2pt!important; }
  .observer-report-print-cell { max-height:calc(var(--observer-print-row-height) - 1px); overflow:hidden; text-align:center; line-height:1; }
  .observer-report-printing .observer-report-print-content tr { break-inside:avoid; }
  .observer-report-printing .observer-report-print-number { position:absolute; bottom:0; right:0; margin:0; color:#67746b; font:7pt Arial,sans-serif; }
@media print {
  html, body { background:white!important; color-scheme:light!important; }
  .observer-report-printing > :not(.observer-report-print-pages),
  html body .synthetic-report-page.observer-report-printing > :not(.observer-report-print-pages),
  html body #report-panel.observer-report-printing > :not(.observer-report-print-pages) { display:none!important; }
  .observer-report-printing .observer-report-print-pages { display:block!important; visibility:visible!important; }
}
`;

module.exports = { installReportPrintPagination, reportPrintPaginationCss };
