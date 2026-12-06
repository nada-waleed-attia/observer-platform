const fs = require('node:fs');
const path = require('node:path');
const { installReportPrintPagination, reportPrintPaginationCss } = require('./reportPrintPagination');
const { REPORT_ROWS_PER_PAGE, reportHeaderText, reportColumnWeights } = require('./reportTableLayout');

// Inline stationery so standalone report views can print without another asset request.
function withReportPrintLetterhead(html) {
    const assets = path.join(__dirname, '..', 'next-frontend', 'public', 'assets');
    const image = (file, mime) => `data:${mime};base64,${fs.readFileSync(path.join(assets, file)).toString('base64')}`;
    const header = image('observer-letterhead-print-header.svg', 'image/svg+xml');
    const footer = image('observer-letterhead-print-footer.svg', 'image/svg+xml');
    const stationery = `<div class="observer-print-letterhead" aria-hidden="true"><img src="${header}" alt=""><img src="${footer}" alt=""></div>`;
    const styles = `<style>
.observer-print-letterhead { display:none; }
/* EDIT BY NADA: Reserve the exact header and footer artwork area on every printed page. */
@page { size:A4 landscape; margin:50mm 12mm 36mm;
  @top-center { content:url("${header}"); width:297mm; vertical-align:middle; }
  @bottom-center { content:url("${footer}"); width:297mm; vertical-align:middle; }
}
@media print {
  html, body { overflow:visible; background:transparent!important; color:#243c30!important; padding:0!important; }
  .container { max-width:none; }
  .header { margin:0 0 12pt; padding:0; border:0; border-radius:0; background:transparent!important; }
  .brand .logo, .actions { display:none; }
  .summary { gap:6pt; margin-bottom:12pt; }
  .stat { background:transparent; border-color:#dbe2d3; padding:8pt; }
  .subtitle, .stat-label, .footer { color:#64725e; }
  .table-wrap { overflow:visible; border:0; border-radius:0; background:transparent; }
  table { min-width:0; table-layout:fixed; }
  thead { display:table-header-group; background:#eaf0df!important; print-color-adjust:exact; }
  th, td { padding:5pt 3pt; font-size:7pt; white-space:normal; overflow-wrap:anywhere; color:#243c30; border-bottom:1px solid #dbe2d3; }
  .unit { color:#243c30; }
  tbody tr:nth-child(even) { background:#f7f9f3; }
  tr { break-inside:avoid; }
}
${reportPrintPaginationCss}
</style>`;
    const pagination = `<script>(${installReportPrintPagination.toString()})(document.querySelector('.container') || document.body, {rowsPerPage:${REPORT_ROWS_PER_PAGE}, formatHeader:(${reportHeaderText.toString()}), columnWeights:(${reportColumnWeights.toString()})});</script>`;
    return html.replace('</head>', styles + '</head>').replace('<body>', '<body>' + stationery).replace('</body>', pagination + '</body>');
}

module.exports = { withReportPrintLetterhead };
