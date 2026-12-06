import assert from 'node:assert/strict';
import path from 'node:path';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), { BrowserPipe } = require('./helpers/sms-cdp-pipe.cjs');
const { formatOfflineDuration, offlineDurationHours } = require('../../lib/offlineDuration.js');
const out = path.resolve('.next/diagnostics/units-ticket-auth');
await mkdir(path.join(out, 'tmp'), { recursive: true }); process.env.TEMP = path.join(out, 'tmp'); process.env.TMP = path.join(out, 'tmp');
const entities = JSON.parse(await readFile('integration/json/fixture-entities.json', 'utf8'));
const fixture = entities.units.find(unit => unit.isOffline && unit.lastMessageTime && unit.id === 'SYN-UNIT-001');
const browser = new BrowserPipe(path.join(out, 'profile')), errors = [], loginRequests = [];
let sid;
const evaluate = expression => browser.evaluate(sid, expression);
async function wait(expression) { for (let i = 0; i < 120; i++) { if (await evaluate(`Boolean(${expression})`)) return; await new Promise(resolve => setTimeout(resolve, 250)); } throw Error(`Timeout: ${expression}\n${await evaluate('document.body.innerText.slice(-1200)')}`); }
async function field(selector, value) { await evaluate(`(()=>{const field=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field),'value').set.call(field,${JSON.stringify(value)});field.dispatchEvent(new Event('input',{bubbles:true}));})()`); }
async function shot(name) { await writeFile(path.join(out, name + '.png'), Buffer.from((await browser.send('Page.captureScreenshot', { format: 'png' }, sid)).data, 'base64')); }
try {
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' }); sid = (await browser.send('Target.attachToTarget', { targetId, flatten: true })).sessionId;
  await browser.send('Page.enable', {}, sid); await browser.send('Runtime.enable', {}, sid); await browser.send('Network.enable', {}, sid);
  browser.on(event => {
    if (event.method === 'Runtime.exceptionThrown') errors.push(event.params.exceptionDetails.text);
    if (event.method === 'Network.requestWillBeSent' && event.params.request.url.endsWith('/api/development/session') && event.params.request.method === 'POST') loginRequests.push(JSON.parse(event.params.request.postData));
  });
  await browser.send('Page.addScriptToEvaluateOnNewDocument', { source: `(()=>{const now=Date.now;window.__clockOffset=0;Date.now=()=>now()+window.__clockOffset;const interval=window.setInterval;window.__minuteCallbacks=[];window.setInterval=(callback,delay,...args)=>{if(delay===60000)window.__minuteCallbacks.push(callback);return interval(callback,delay,...args);};})()` }, sid);
  await browser.send('Page.navigate', { url: 'http://127.0.0.1:3001/employee-login.html' }, sid);
  await wait('document.querySelector("#development-email")');
  assert.equal(await evaluate('document.querySelectorAll("select,[name=employeeRole]").length'), 0);
  await field('#development-email', 'admin@gmail.com'); await field('#development-password', 'nada12'); await shot('employee-login');
  await evaluate('document.querySelector(".auth-login-submit").click()');
  await wait('location.pathname === "/index.html" && !document.body.innerText.includes("Verifying Development account")');
  assert.equal(loginRequests.length, 1); assert.equal(loginRequests[0].accountType, 'employee'); assert.equal('employeeRole' in loginRequests[0], false);
  const savedIdentity = await evaluate("fetch('/api/development/session').then(r=>r.json()).then(r=>r.user)");
  assert.equal(savedIdentity.employeeRole, 'technical_support');
  const forged = await evaluate("fetch('/api/development/session',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'admin@gmail.com',password:'nada12',accountType:'employee',employeeRole:'hr'})}).then(r=>r.json())");
  assert.equal(forged.user.employeeRole, 'technical_support');
  const rejectedCustomer = await evaluate("fetch('/api/development/session',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'nada@gmail.com',password:'nada12',accountType:'employee'})}).then(r=>r.status)");
  assert.equal(rejectedCustomer, 403);
  await browser.send('Page.navigate', { url: 'http://127.0.0.1:3001/units.html' }, sid);
  await wait('document.querySelectorAll(".fleet-directory tbody tr").length>3');
  assert.equal(await evaluate('[...document.querySelectorAll(".fleet-directory th")].some(cell=>/signal/i.test(cell.textContent))'), false);
  assert.equal(await evaluate('document.querySelector(".fleet-directory thead").textContent.includes("Offline duration")'), true);
  const firstRow = await evaluate(`(()=>{const row=[...document.querySelectorAll('.fleet-directory tbody tr')].find(row=>row.textContent.includes(${JSON.stringify(fixture.name)}));return {text:row.children[7].innerText,now:Date.now()};})()`);
  assert.equal(firstRow.text, formatOfflineDuration(fixture, firstRow.now)); await shot('units');
  await browser.send('Page.navigate', { url: 'http://127.0.0.1:3001/unit.html?id=' + fixture.id }, sid);
  await wait('document.querySelectorAll(".unit-detail-metric").length>3');
  assert.equal(await evaluate('document.body.innerText.includes("Signal strength")'), false);
  const metric = `(()=>{const card=[...document.querySelectorAll('.unit-detail-metric')].find(card=>card.querySelector('p')?.textContent==='Offline duration');return {text:card.querySelector('strong').textContent,now:Date.now()};})()`;
  const before = await evaluate(metric); assert.equal(before.text, formatOfflineDuration(fixture, before.now));
  await evaluate('window.__clockOffset=60000;window.__minuteCallbacks.forEach(callback=>callback())');
  await wait(`(${metric}).text!==${JSON.stringify(before.text)}`);
  const after = await evaluate(metric); assert.equal(after.text, formatOfflineDuration(fixture, after.now)); await shot('unit-duration');
  await browser.send('Page.navigate', { url: 'http://127.0.0.1:3001/observer-reports.html' }, sid);
  await wait('document.querySelector(`[data-report="all"] .btn-view`)'); await evaluate('document.querySelector(`[data-report="all"] .btn-view`).click()');
  await wait('document.querySelector(".synthetic-report-table-wrap tbody tr")');
  const reportRow = await evaluate(`(()=>{const row=[...document.querySelectorAll('.synthetic-report-table-wrap tbody tr')].find(row=>row.children[1].textContent===${JSON.stringify(fixture.name)});return {duration:parseFloat(row.children[6].textContent),now:Date.now()};})()`);
  assert.ok(Math.abs(reportRow.duration - offlineDurationHours(fixture, reportRow.now)) < 1 / 60);
  assert.deepEqual(errors, []);
  console.log('PASS: Role-free employee form, saved department enforced, customer portal separation, Signal removed, live minute updates and report duration calculated from last message.');
} finally {
  if (sid) await evaluate("fetch('/api/development/session',{method:'DELETE'})").catch(() => {});
  await browser.close();
}
