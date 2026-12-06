import assert from "node:assert/strict";
import path from "node:path";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { typescriptLoader } from "./helpers/typescript-loader.mjs";
const require = createRequire(import.meta.url), { BrowserPipe } = require("./helpers/sms-cdp-pipe.cjs");
const entities = JSON.parse(await readFile(new URL("../integration/json/fixture-entities.json", import.meta.url), "utf8"));
const employees = JSON.parse(await readFile(new URL("../integration/json/fixture-auth-users.json", import.meta.url), "utf8")).users.map(({ id, displayName, role }) => ({ id, displayName, role }));
const load = typescriptLoader(), { applyTicketLifecycle, finishApprovedRepairs } = load("src/features/technical-support/ticket-lifecycle.ts"), { applyTicketSimulation, ticketUnitStatuses } = load("src/features/technical-support/ticket-simulation.ts"), { refreshTicketRecovery, finishRecoveredTicket } = load("src/features/technical-support/ticket-recovery.ts"), { cairoDateTime } = load("src/features/technical-support/cairo-time.ts");
const out = path.resolve(".next/diagnostics/workflow-training"); await mkdir(out, { recursive: true });
const browser = new BrowserPipe(path.join(out, "profile")); let sid, user, ticket;
const requests = [], exceptions = [];
const evaluate = expression => browser.evaluate(sid, expression);
async function wait(expression) { for (let attempt = 0; attempt < 140; attempt++) { if (await evaluate(`Boolean(${expression})`)) return; await new Promise(resolve => setTimeout(resolve, 250)); } throw Error(`Timeout ${expression}\n${await evaluate("document.body.innerText.slice(-1600)")}`); }
async function field(selector, value) { await evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});if(!el)throw Error('Missing '+${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));})()`); }
async function click(selector) { await evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`); }
async function tab(index) { await evaluate(`document.querySelectorAll('.ts-workflow-tabs [role=tab]')[${index}].click()`); await wait(`document.querySelector('.ts-workflow-step h3')?.textContent.includes('Step ${index + 1}')`); }
async function page() { await browser.send("Page.navigate", { url: `http://127.0.0.1:3001/technical-support.html?ticket=${ticket.id}` }, sid); await wait('document.querySelectorAll(".ts-workflow-tabs [role=tab]").length===4'); }
async function login(email, password) {
  user = await evaluate(`(async()=>{await fetch('/api/development/session',{method:'DELETE'});const r=await fetch('/api/development/session',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:${JSON.stringify(email)},password:${JSON.stringify(password)},accountType:'employee',employeeRole:'technical_support'})});if(!r.ok)throw Error('Employee login failed');return (await r.json()).user;})()`);
}
async function confirm(response, followUp = false) {
  await field('.ts-customer-confirmation-form select', 'phone'); await field('.ts-customer-confirmation-form input[type=tel]', '01000000000');
  await field('.ts-customer-confirmation-form label:nth-child(3) select', response);
  await field('.ts-customer-confirmation-form textarea', 'Customer confirmed the actual condition');
  if (followUp) { await click('.ts-unit-exceptions summary'); await field('.ts-unit-exceptions-scroll select', 'no_reply'); await field('.ts-customer-confirmation-form input[type=datetime-local]', cairoDateTime(new Date(Date.now() + 86400000).toISOString())); }
  await click('.ts-customer-confirmation-form button[type=submit]'); await wait('document.querySelector(".ts-customer-confirmation-form")===null');
}
const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jO2sAAAAASUVORK5CYII=";
async function verifyWorkspace() {
try {
  const { targetId } = await browser.send("Target.createTarget", { url: "about:blank" }); sid = (await browser.send("Target.attachToTarget", { targetId, flatten: true })).sessionId;
  await browser.send("Page.enable", {}, sid); await browser.send("Runtime.enable", {}, sid);
  browser.on(event => {
    if (event.method === "Runtime.exceptionThrown") exceptions.push(event.params.exceptionDetails.text);
    if (event.method !== "Fetch.requestPaused") return;
    const { requestId, request } = event.params;
    const fulfill = (code, value) => browser.send("Fetch.fulfillRequest", { requestId, responseCode: code, responseHeaders: [{ name: "content-type", value: "application/json" }], body: Buffer.from(JSON.stringify(value)).toString("base64") }, event.sessionId);
    void (async () => {
      const url = new URL(request.url);
      if (url.pathname.endsWith("/support-tickets/photo")) {
        if (request.method === "POST") return fulfill(200, { photoUrl: `/api/development/support-tickets/photo?ticketId=${ticket.id}&file=00000000-0000-4000-8000-000000000001.png` });
        return browser.send("Fetch.fulfillRequest", { requestId, responseCode: 200, responseHeaders: [{ name: "content-type", value: "image/png" }], body: png }, event.sessionId);
      }
      if (url.pathname !== "/api/development/support-tickets") return browser.send("Fetch.continueRequest", { requestId }, event.sessionId);
      if (request.method === "GET") return fulfill(200, { tickets: ticket ? [ticket] : [], workflowSkips: {} });
      const input = JSON.parse(request.postData || "{}"); requests.push(input);
      if (input.action === "create_simulation_ticket") {
        const units = entities.units.filter(unit => unit.accountId === "SYN-ACCOUNT-004").slice(0, 8), now = new Date().toISOString();
        ticket = { id: "SYN-TICKET-990", ticketNumber: "TRAINING-BROWSER-990", accountId: "SYN-ACCOUNT-004", accountName: "Nada Test Customer", customerUserId: "SYN-USER-NADA", createdByUserId: user.id, createdByAdminId: user.id, createdByAdminName: user.displayName, createdOnBehalfOfName: "Nada Test Customer", title: "Training simulation", description: "Training simulation", status: "new", priority: "medium", ownerId: null, createdAt: now, activity: [], unitIds: units.map(unit => unit.id), simulation: { enabled: true, units: units.map(unit => ({ id: unit.id, isOffline: true, lastMessageTime: new Date(Date.now() - 48 * 3600000).toISOString() })), deliveries: [] } };
      } else if (request.method !== "PATCH") return fulfill(400, { error: "No application data is written by this browser verification." });
      else if (!input.action) { ticket.ownerId = user.id; ticket.ownerName = user.displayName; ticket.status = "working"; }
      else if (["simulate_delivery", "simulate_connectivity"].includes(input.action)) applyTicketSimulation(ticket, input, user);
      else if (["record_check_pending", "refresh_unit_status"].includes(input.action)) {
        const items = ticket.unitWorkflow ??= []; let item = items.find(item => item.unitId === input.unitId); if (!item) { item = { unitId: input.unitId }; items.push(item); }
        if (input.action === "record_check_pending") { item.checkMessageAttemptedAt = new Date().toISOString(); item.checkMessageStatus = "pending_integration"; }
        else { const state = ticketUnitStatuses(ticket, entities.units).find(unit => unit.id === input.unitId); item.refreshResult = state.isOffline ? "offline" : "online"; item.refreshedAt = new Date().toISOString(); }
      } else if (input.action === "refresh_recovery_status") { const units = ticketUnitStatuses(ticket, entities.units); refreshTicketRecovery(ticket, user, units); finishApprovedRepairs(ticket, user, units); }
      else if (input.action === "finish_recovered_ticket") finishRecoveredTicket(ticket, user, ticketUnitStatuses(ticket, entities.units));
      else applyTicketLifecycle(ticket, input, user, ticketUnitStatuses(ticket, entities.units), entities.technicians, new Date().toISOString(), employees);
      return fulfill(200, { ticket: structuredClone(ticket) });
    })().catch(error => { void fulfill(400, { error: error.message }); });
  });
  await browser.send("Page.navigate", { url: "http://127.0.0.1:3001/login.html" }, sid); await wait('document.readyState==="complete"');
  await login('admin@gmail.com', 'nada12');
  await browser.send("Fetch.enable", { patterns: [{ urlPattern: "*api/development/support-tickets*" }] }, sid);
  await browser.send("Page.navigate", { url: "http://127.0.0.1:3001/technical-support.html" }, sid); await wait('document.querySelector(".ts-workspace")');
  if (await evaluate('Boolean(document.querySelector(".ts-training-tools"))')) {
    await click('.ts-training-tools summary'); await click('.ts-training-tools button');
  } else {
    const body = await evaluate('document.body.innerText');
    for (const text of ["Training workspace", "Start a new simulation", "ObserverDemo12!", "demo.support@observer.test", "demo.technician@observer.test", "demo.technician2@observer.test", "demo.reviewer@observer.test"]) assert.ok(!body.includes(text), `Normal workspace must hide ${text}`);
    // Load a saved simulation through the intercepted API to check that its controls stay hidden too.
    await evaluate("fetch('/api/development/support-tickets',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'create_simulation_ticket'})}).then(r=>r.json())");
    await page();
    assert.equal(await evaluate('Boolean(document.querySelector(".ts-simulation-panel"))'), false);
    const ticketBody = await evaluate('document.body.innerText');
    for (const text of ["SIMULATION ONLY", "These controls affect this simulation ticket only", "Device message result", "Simulate send / retry", "Simulate recovered Online", "Simulate still Offline", "Apply technician scenario"]) assert.ok(!ticketBody.includes(text), `Normal ticket view must hide ${text}`);
    await tab(0); await click('.ts-workflow-step>button'); await wait('document.querySelector(".ts-initial-check-bulk button")');
    assert.equal(await evaluate('Boolean(document.querySelector(".ts-simulation-panel"))'), false);
    await click('.ts-initial-check-bulk button'); await wait('document.querySelector(".ts-customer-confirmation-form")'); await confirm('problem');
    await click('.ts-recovery-status button'); await wait('document.querySelector(".ts-action-message")?.innerText.includes("8 still Offline; 0 not verified")');
    assert.doesNotMatch(await evaluate('document.querySelector(".ts-action-message").innerText'), /stale/);
    assert.equal(await evaluate('document.querySelector(".ts-workflow-finish").disabled'), true);
    assert.equal(await evaluate('document.querySelector(".ts-recovery-actions .ts-workflow-next").disabled'), false);
    await click('.ts-recovery-actions .ts-workflow-next'); await wait('document.querySelector(".ts-technician-group form")');
    console.log("PASS: Offline refresh explains the actual result, keeps Finish disabled, and Next opens the grouped technician form.");
    // Exercise recovery only in this intercepted browser fixture, without changing the user's Offline scenario.
    applyTicketSimulation(ticket, { action: "simulate_delivery", channel: "device", targetIds: ticket.unitIds, result: "delivered" }, user);
    applyTicketSimulation(ticket, { action: "simulate_connectivity", unitIds: ticket.unitIds, online: true }, user);
    await page(); await tab(2); await click('.ts-recovery-status button'); await wait('document.querySelector(".ts-workflow-finish:not(:disabled)")');
    assert.match(await evaluate('document.querySelector(".ts-recovery-status").innerText'), /8 \/ 8 units Online.*0 still Offline/s);
    await click('.ts-workflow-finish'); await wait('document.querySelector(".ts-workflow-step")?.innerText.includes("Task completed")');
    assert.equal(ticket.status, 'resolved'); assert.equal(ticket.closureReason, 'remote_recovered');
    console.log("PASS: Verified Online recovery enables Finish and saves customer-visible closure in the isolated browser fixture.");
    assert.deepEqual(exceptions, []);
    await writeFile(path.join(out, 'normal-workspace.png'), Buffer.from((await browser.send('Page.captureScreenshot', { format: 'png' }, sid)).data, 'base64'));
    console.log("PASS: Normal workspace and saved simulation tickets hide training tools, accounts, password, and all delivery/device simulation controls. Ticket ownership and Step 2 still work.");
    return;
  }
  await wait('document.querySelector(".ts-simulation-panel")');
  assert.match(await evaluate('document.querySelector(".ts-simulation-banner").innerText'), /SIMULATION/);
  await tab(0); assert.equal((await evaluate('document.querySelector(".ts-workflow-step>button").textContent')).trim(), 'Open'); await click('.ts-workflow-step>button'); await wait('document.querySelector(".ts-initial-check-bulk button")');
  await click('.ts-initial-check-bulk button'); await wait('document.querySelector(".ts-customer-confirmation-form")');
  await confirm('problem', true);
  assert.equal(await evaluate('document.querySelector(".ts-recovery-actions .ts-workflow-next").disabled'), false);
  await click('.ts-recovery-actions .ts-workflow-next'); await wait('document.querySelector(".ts-technician-group form")');
  const form = '.ts-technician-group form', future = cairoDateTime(new Date(Date.now() + 2 * 86400000).toISOString());
  await field(`${form} select`, 'SYN-TECH-001'); await field(`${form} input[type=date]`, future.slice(0, 10)); await field(`${form} input[type=time]`, future.slice(11)); await field(`${form} textarea`, 'Inspect disconnected wiring'); await field(`${form} input:not([type])`, 'Training depot'); await field(`${form} label:has(textarea):last-of-type textarea`, 'Customer agreed to the visit'); await click(`${form} button[type=submit]`); await wait('document.querySelector(".ts-visit-editor")');
  assert.equal(ticket.visits[0].unitIds.length, 7); assert.equal(ticket.unitWorkflow[0].technicianRequest, undefined);
  console.log('PASS: Start simulation, bulk check, mixed no-reply responses and a visit for the 7 confirmed units.');
  await click('.ts-visit-editor summary'); const revised = cairoDateTime(new Date(Date.now() + 3 * 86400000).toISOString());
  await field('.ts-visit-editor input[type=date]', revised.slice(0, 10)); await field('.ts-visit-editor textarea', 'Customer requested a later appointment'); await click('.ts-visit-editor button[type=submit]'); await wait('document.querySelector(".ts-visit-editor summary")?.textContent.includes('+JSON.stringify(revised.slice(0,10))+')'); assert.equal(ticket.visits[0].revision, 2);
  await click('.ts-simulation-panel summary'); await field('.ts-simulation-panel>label select', 'delayed'); await click('.ts-simulation-actions button'); await wait('document.querySelector(".ts-simulation-units")?.innerText.includes("delayed")');
  await field('.ts-simulation-panel>label select', 'failed'); await click('.ts-simulation-actions button'); await wait('document.querySelector(".ts-simulation-units")?.innerText.includes("failed")');
  await evaluate('document.querySelectorAll(".ts-simulation-actions button")[1].click()'); await wait('document.querySelector(".ts-simulation-panel [role=status]")?.innerText.includes("delivered")'); assert.ok(ticket.simulation.units.every(unit => unit.isOffline));
  await field('.ts-simulation-panel>label select', 'delivered'); await click('.ts-simulation-actions button'); await wait('document.querySelector(".ts-simulation-units")?.innerText.includes("delivered")');
  await field('.ts-simulation-visit label:nth-child(2) select', 'delivered'); await click('.ts-simulation-visit button'); await wait('document.querySelector(".ts-simulation-visit p")?.innerText.includes("delivered")');
  await field('.ts-simulation-visit label:nth-child(2) select', 'acknowledged'); await click('.ts-simulation-visit button'); await wait('document.querySelector(".ts-simulation-visit p")?.innerText.includes("acknowledged")');
  console.log('PASS: Reschedule is persisted; failed/delayed sends cannot recover devices; delivery and technician acknowledgment are distinct.');
  await click('.ts-management-panel>details:first-of-type summary'); await field('.ts-management-panel>details:first-of-type select', 'SYN-USER-WORKFLOW-SUPPORT'); await field('.ts-management-panel>details:first-of-type input', 'Support shift changed'); await click('.ts-management-panel>details:first-of-type button'); await wait('document.querySelector(".ts-ticket-detail dl")?.innerText.includes("Demo Support")'); assert.equal(ticket.ownerId, 'SYN-USER-WORKFLOW-SUPPORT');
  await login('demo.technician@observer.test', 'ObserverDemo12!'); await page(); await wait('document.querySelector(".ts-repair-panel summary")'); assert.equal(await evaluate('document.querySelector(".ts-management-panel")'), null);
  await click('.ts-repair-panel summary'); const photo = path.join(out, 'evidence.png'); await writeFile(photo, Buffer.from(png, 'base64'));
  for (let index = 0; index < 7; index++) {
    await wait('document.querySelector(".ts-technician-report-form input[type=file]")');
    const { root } = await browser.send('DOM.getDocument', {}, sid), { nodeId } = await browser.send('DOM.querySelector', { nodeId: root.nodeId, selector: '.ts-technician-report-form input[type=file]' }, sid);
    await browser.send('DOM.setFileInputFiles', { nodeId, files: [photo] }, sid); await field('.ts-technician-report-form textarea', 'Repaired damaged wiring for this unit'); await click('.ts-technician-report-form button[type=submit]');
    await wait(`document.querySelectorAll('.ts-repair-unit-statuses p').length===7 && [...document.querySelectorAll('.ts-repair-unit-statuses p')].filter(x=>x.innerText.includes('Pending Review')).length===${index + 1}`);
  }
  assert.equal(await evaluate('document.querySelector(".engineer-review__verification-actions")'), null);
  await login('demo.reviewer@observer.test', 'ObserverDemo12!'); await page(); await wait('document.querySelector(".engineer-review__verification-actions button")'); assert.equal(await evaluate('document.querySelector(".ts-technician-report-form")'), null);
  for (let index = 0; index < 7; index++) {
    await wait('document.querySelector(".engineer-review__verification-actions button")'); await click('.engineer-review__verification-actions button'); await click('.engineer-review__confirm-approve');
    await wait(`document.querySelector('.engineer-review__confirm-approve')===null && ${JSON.stringify(index + 1)} <= Number(document.querySelector('.engineer-review')?.innerText.match(/(\\d+)\\s*Approved/i)?.[1]??0) || [...document.querySelectorAll('.ts-repair-unit-statuses p')].filter(x=>x.innerText.includes('Approved')).length===${index + 1}`);
  }
  assert.equal(ticket.status, 'onsite_request'); assert.equal(ticket.unitWorkflow.filter(item => item.repair?.status === 'Approved').length, 7);
  console.log('PASS: Transfer preserves ownership; assigned technician reports 7 units; independent reviewer approves; waiting unit prevents closure.');
  await login('demo.support@observer.test', 'ObserverDemo12!'); await page(); await tab(2); await evaluate("[...document.querySelectorAll('.ts-workflow-step>button')].find(button=>button.textContent.includes('Update customer responses')).click()"); await wait('document.querySelector(".ts-customer-confirmation-form")'); await confirm('stopped');
  await click('.ts-simulation-panel summary'); await evaluate('document.querySelector(".ts-simulation-units input").click()'); await evaluate('document.querySelectorAll(".ts-simulation-actions button")[1].click()'); await wait('document.querySelector(".ts-simulation-units")?.innerText.includes("Online")');
  await click('.ts-recovery-status button'); await wait('document.querySelector(".ts-workflow-step")?.innerText.includes("Task completed")'); assert.equal(ticket.status, 'resolved'); assert.equal(ticket.closureReason, 'onsite_repaired');
  await evaluate('document.querySelector(".ts-ticket-workflow").scrollIntoView({block:"center"})');
  await writeFile(path.join(out, 'completed.png'), Buffer.from((await browser.send('Page.captureScreenshot', { format: 'png' }, sid)).data, 'base64'));
  assert.deepEqual(exceptions, []);
  console.log('PASS: Remaining unit is intentionally stopped; current simulated Online communication plus independent approvals closes the ticket. No application ticket data was written.');
} finally {
  if (sid) { await browser.send('Fetch.disable', {}, sid).catch(() => {}); await evaluate("fetch('/api/development/session',{method:'DELETE'})").catch(() => {}); }
  await browser.close();
}
}
await verifyWorkspace();
