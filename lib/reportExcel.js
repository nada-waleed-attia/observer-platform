const fs = require('node:fs');
const path = require('node:path');
const { PassThrough } = require('node:stream');
const { brandExcelBuffer } = require('./excelLetterhead');
const { applyReportExcelLayout } = require('./reportExcelLayout');

// Keep every backend XLSX route, including emailed workbooks, on the common stationery.
function withLetterhead(workbook) {
    const originalWrite = workbook.xlsx.write.bind(workbook.xlsx);
    async function writeBuffer(options) {
        applyReportExcelLayout(workbook);
        const chunks = [], stream = new PassThrough();
        stream.on('data', chunk => chunks.push(chunk));
        const finished = new Promise((resolve, reject) => { stream.on('end', resolve); stream.on('error', reject); });
        await originalWrite(stream, options);
        await finished;
        const assets = path.join(__dirname, '..', 'next-frontend', 'public', 'assets');
        return Buffer.from(await brandExcelBuffer(Buffer.concat(chunks), fs.readFileSync(path.join(assets, 'observer-letterhead-header.png')), fs.readFileSync(path.join(assets, 'observer-letterhead-footer.png'))));
    }
    workbook.xlsx.writeBuffer = writeBuffer;
    workbook.xlsx.write = async (stream, options) => {
        const bytes = await writeBuffer(options);
        await new Promise((resolve, reject) => { stream.once('error', reject); stream.end(bytes, resolve); });
    };
    return workbook;
}

module.exports = { withLetterhead };
