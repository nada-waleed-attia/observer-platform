import assert from 'node:assert/strict';
import path from 'node:path';
import { mkdir, readFile, writeFile, readdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), { BrowserPipe } = require('./helpers/sms-cdp-pipe.cjs');
const { withReportPrintLetterhead } = require('../../lib/reportPrint.js');
const out = path.resolve('.next/diagnostics/report-table-layout');
await mkdir(path.join(out, 'tmp'), { recursive: true }); process.env.TEMP = path.join(out, 'tmp'); process.env.TMP = path.join(out, 'tmp');
const entities = JSON.parse(await readFile('integration/json/fixture-entities.json', 'utf8'));
const headers = ['ID', 'Unit Name', 'IMEI', 'Mobile Number', 'Account', 'Status', 'Offline duration (hours)', 'Battery (V)', 'Internal Battery', 'Mileage', 'Total Fuel', 'Fuel (L)', 'Fuel %', 'Fuel Detection', 'Tank Capacity'];
const requests = [], responses = [], consoleErrors = [];
const browser = new BrowserPipe(path.join(out, 'profile')), exceptions = [];
let appSession, printSession;
async function tab(url) { const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' }); const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true }); await browser.send('Runtime.enable', {}, sessionId); await browser.send('Page.enable', {}, sessionId); if (url) await browser.send('Page.navigate', { url }, sessionId); return sessionId; }
async function wait(sid, expression) { for (let i = 0; i < 120; i++) { if (await browser.evaluate(sid, expression)) return; await new Promise(resolve => setTimeout(resolve, 250)); } throw Error('Timed out: ' + expression); }
const escape = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
try {
  browser.on(event => { if (event.method === 'Runtime.exceptionThrown') exceptions.push(event.params.exceptionDetails); if(event.method === 'Network.requestWillBeSent') requests.push({id:event.params.requestId,url:event.params.request.url}); if(event.method==='Network.responseReceived') responses.push(event.params.requestId); if(event.method==='Runtime.consoleAPICalled'&&event.params.type==='error') consoleErrors.push(event.params.args.map(x=>x.description||x.value)); });
  appSession = await tab('http://127.0.0.1:3001/login.html'); await wait(appSession, 'document.readyState === "complete"');
  await browser.send('Network.enable', {}, appSession);
  await browser.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: out, eventsEnabled: true });
  assert.equal(await browser.evaluate(appSession, `fetch('/api/development/session',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'admin@gmail.com',password:'nada12',accountType:'employee',employeeRole:'technical_support'})}).then(r=>r.ok)`), true);
  printSession = await tab();
  const measurements = [];
  for (const count of [5, 20, 21, 45]) {
    const rows = Array.from({ length: count }, (_, index) => { const unit = entities.units[index % entities.units.length]; return [String(index + 1), unit.name, unit.identifier, '+1 202-555-0100', entities.accounts.find(account => account.id === unit.accountId)?.name ?? '', unit.isOffline ? 'Offline' : 'Online', '24 h', '12.2', '3.7', '12400', '130', '50', '72', 'Available', '150']; });
    const report = { title: 'Fleet report', subtitle: `${count} records`, headers, rows };
    const result = await browser.evaluate(appSession, `(async()=>{const r=await fetch('/api/development/report-export',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(${JSON.stringify(report)})});const bytes=new Uint8Array(await r.arrayBuffer());return {status:r.status,data:btoa(Array.from(bytes,b=>String.fromCharCode(b)).join(''))};})()`);
    assert.equal(result.status, 200);
    const downloaded = Buffer.from(result.data, 'base64'); await writeFile(path.join(out, `download-${count}.pdf`), downloaded);
    assert.equal((downloaded.toString('latin1').match(/\/Type \/Page\b/g) ?? []).length, Math.ceil(count / 20));
    const html = withReportPrintLetterhead(`<html><head><style>body{margin:0;font-family:Arial,sans-serif}.container{margin:0}table{width:100%;border-collapse:collapse}td,th{text-align:left}</style></head><body><main class="container"><h1>Fleet report</h1><p class="subtitle">${count} records</p><table><thead><tr>${headers.map(header => `<th>${escape(header)}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${row.map(cell => `<td>${escape(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></main></body></html>`);
    const { frameTree } = await browser.send('Page.getFrameTree', {}, printSession);
    await browser.send('Page.setDocumentContent', { frameId: frameTree.frame.id, html }, printSession);
    await browser.send('Emulation.setEmulatedMedia', { media: 'print' }, printSession);
    await browser.evaluate(printSession, 'window.dispatchEvent(new Event("beforeprint"))');
    const pages = await browser.evaluate(printSession, `[...document.querySelectorAll('.observer-report-print-page')].map(page=>{const table=page.querySelector('table');return {count:table.tBodies[0].rows.length, heights:[...table.tBodies[0].rows].map(row=>row.getBoundingClientRect().height),bottomGap:page.getBoundingClientRect().bottom-table.getBoundingClientRect().bottom,headers:[...table.querySelectorAll('th')].map(th=>th.textContent),centered:[...table.querySelectorAll('td,th')].every(cell=>getComputedStyle(cell).textAlign==='center'&&getComputedStyle(cell).verticalAlign==='middle'),font:getComputedStyle(table).fontSize,zoom:getComputedStyle(page.firstElementChild).zoom};})`);
    assert.deepEqual(pages.map(page => page.count), Array.from({ length: Math.ceil(count / 20) }, (_, index) => Math.min(20, count - index * 20)));
    for (const page of pages) {
      assert.ok(page.centered); assert.ok(page.heights.every(height => Math.abs(height - page.heights[0]) < 0.05));
      assert.ok(page.bottomGap > 15 && page.bottomGap < 28, JSON.stringify(page));
      assert.ok(page.headers.includes('Total\nFuel')); assert.ok(page.headers.includes('Fuel\nDetection')); assert.ok(page.headers.includes('Tank\nCapacity'));
      assert.ok(parseFloat(page.font) >= 9.3); assert.equal(page.zoom, '1');
    }
    measurements.push({ count, pages });
    await writeFile(path.join(out, `table-${count}.png`), Buffer.from((await browser.send('Page.captureScreenshot', { format: 'png' }, printSession)).data, 'base64'));
    const printed = Buffer.from((await browser.send('Page.printToPDF', { preferCSSPageSize: true, printBackground: true, displayHeaderFooter: false }, printSession)).data, 'base64');
    await writeFile(path.join(out, `print-${count}.pdf`), printed);
    assert.equal((printed.toString('latin1').match(/\/Type \/Page\b/g) ?? []).length, Math.ceil(count / 20), `Printed ${count} rows should not add blank pages`);
  }
  await writeFile(path.join(out, 'measurements.json'), JSON.stringify(measurements, null, 2));
  // Exercise the real React report viewer as well as the shared standalone print renderer.
  await browser.send('Page.navigate', { url: 'http://127.0.0.1:3001/observer-reports.html' }, appSession);
  await wait(appSession, 'Boolean(document.querySelector(`[data-report="all"] .btn-view`))');
  await browser.evaluate(appSession, 'document.querySelector(`[data-report="all"] .btn-view`).click()');
  await wait(appSession, 'Boolean(document.querySelector(".synthetic-report-page table tbody tr"))');
  const visibleCount = await browser.evaluate(appSession, 'document.querySelectorAll(".synthetic-report-page table tbody tr").length');
  await browser.send('Emulation.setEmulatedMedia', { media: 'print' }, appSession);
  await browser.evaluate(appSession, 'window.dispatchEvent(new Event("beforeprint"))');
  const actualPages = await browser.evaluate(appSession, '[...document.querySelectorAll(".observer-report-print-page")].map(page=>({count:page.querySelector("tbody").rows.length, gap:page.getBoundingClientRect().bottom-page.querySelector("table").getBoundingClientRect().bottom}))');
  assert.deepEqual(actualPages.map(page=>page.count), Array.from({ length: Math.ceil(visibleCount / 20) }, (_, index)=>Math.min(20,visibleCount-index*20)));
  assert.ok(actualPages.every(page=>page.gap>15 && page.gap<28), JSON.stringify(actualPages));
  const actualPdf = Buffer.from((await browser.send('Page.printToPDF', { preferCSSPageSize: true, printBackground: true, displayHeaderFooter: false }, appSession)).data, 'base64');
  await writeFile(path.join(out, 'fleet-viewer-print.pdf'), actualPdf);
  assert.equal((actualPdf.toString('latin1').match(/\/Type \/Page\b/g) ?? []).length, Math.ceil(visibleCount / 20));
  await browser.send('Emulation.setEmulatedMedia', { media: '' }, appSession);
  await browser.send('Page.bringToFront', {}, appSession);
  await browser.evaluate(appSession, 'window.dispatchEvent(new Event("afterprint"));document.querySelector(".synthetic-report-download-excel").click()');
  for (let i=0;i<120 && !(await readdir(out)).includes('observer-all.xlsx');i++) await new Promise(resolve=>setTimeout(resolve,250));
  assert.ok((await readdir(out)).includes('observer-all.xlsx'), await browser.evaluate(appSession, 'JSON.stringify({error:document.querySelector(".synthetic-report-error")?.innerText,button:document.querySelector(".synthetic-report-download-excel")?.outerHTML})'));
  const { default: ExcelJS } = await import('exceljs'); const excel = new ExcelJS.Workbook(); await excel.xlsx.load(await readFile(path.join(out,'observer-all.xlsx')));
  const sheet = excel.worksheets[0]; assert.equal(sheet.getCell('K4').value, 'Total\nFuel'); assert.equal(sheet.getCell('N4').value, 'Fuel\nDetection'); assert.equal(sheet.getCell('O4').value, 'Tank\nCapacity');
  assert.equal(sheet.getCell('B5').alignment.horizontal, 'center'); assert.equal(sheet.getCell('B5').alignment.vertical, 'middle');
  assert.equal(sheet.getRow(5).height, sheet.getRow(24).height); assert.ok(sheet.getRow(25).height > sheet.getRow(5).height);
  assert.deepEqual(exceptions, []);
  console.log('PASS: PDF and print for 5/20/21/45 rows; actual Fleet viewer printing and Excel download. Equal dynamic heights, centered cells, two-line fuel headings, repeated letterhead, no blank pages or global font scaling.');
} catch(error) { await writeFile(path.join(out, 'failure.json'),JSON.stringify({error:String(error),exceptions,consoleErrors,pending:requests.filter(r=>!responses.includes(r.id)),stages:await browser.evaluate(appSession,'window.__excelStages').catch(()=>null),state:await browser.evaluate(appSession,'document.body.innerText.slice(-800)').catch(()=>null)},null,2)); throw error;
} finally {
  if (appSession) await browser.evaluate(appSession, "fetch('/api/development/session',{method:'DELETE'})").catch(() => {});
  await browser.close();
}
