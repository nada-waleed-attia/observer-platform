import assert from "node:assert/strict";
import path from "node:path";
import { mkdir, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { typescriptLoader } from "./helpers/typescript-loader.mjs";
const require = createRequire(import.meta.url);
const { BrowserPipe } = require("./helpers/sms-cdp-pipe.cjs");
const load = typescriptLoader();
const { applyTicketLifecycle } = load("src/features/technical-support/ticket-lifecycle.ts");
const { cairoDateTime } = load("src/features/technical-support/cairo-time.ts");
const entities = JSON.parse(readFileSync(new URL("../integration/json/fixture-entities.json", import.meta.url)));
const out = path.resolve(".next/diagnostics/shared-ticket-cycle"); await mkdir(out, { recursive: true });
const browser = new BrowserPipe(path.join(out, "profile"));
let sid, ticket, user;
const requests = [], errors = [];
const evaluate = expression => browser.evaluate(sid, expression);
async function wait(expression) {
  for (let count = 0; count < 100; count++) {
    if (await evaluate(`Boolean(${expression})`)) return;
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw Error(`Timeout: ${expression}\n${await evaluate("document.body.innerText.slice(-1200)")}`);
}
async function open(tab = 0) {
  await browser.send("Page.navigate", { url: `http://127.0.0.1:3001/technical-support.html?ticket=${ticket.id}` }, sid);
  await wait('document.querySelectorAll(".ts-workflow-tabs [role=tab]").length===4');
  await evaluate(`document.querySelectorAll('.ts-workflow-tabs [role=tab]')[${tab}].click()`);
  await wait(`document.querySelector('.ts-workflow-step h3')?.textContent.includes('Step ${tab + 1}')`);
}
async function setField(selector, value) {
  await evaluate(`(()=>{const field=document.querySelector(${JSON.stringify(selector)});if(!field)throw Error('Missing field');const setter=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field),'value').set;setter.call(field,${JSON.stringify(value)});field.dispatchEvent(new Event(field.tagName==='SELECT'?'change':'input',{bubbles:true}));})()`);
}
try {
  const { targetId } = await browser.send("Target.createTarget", { url: "about:blank" });
  sid = (await browser.send("Target.attachToTarget", { targetId, flatten: true })).sessionId;
  await browser.send("Page.enable", {}, sid); await browser.send("Runtime.enable", {}, sid);
  browser.on(event => {
    if (event.method === "Runtime.exceptionThrown") errors.push(event.params.exceptionDetails.text);
    if (event.method !== "Fetch.requestPaused") return;
    const { requestId, request } = event.params;
    const fulfill = (status, body) => browser.send("Fetch.fulfillRequest", { requestId, responseCode: status, responseHeaders: [{ name: "content-type", value: "application/json" }], body: Buffer.from(JSON.stringify(body)).toString("base64") }, event.sessionId);
    void (async () => {
      if (new URL(request.url).pathname === "/api/development/support-tickets/photo") {
        if (request.method === "POST") return fulfill(200, { photoUrl: `/api/development/support-tickets/photo?ticketId=${ticket.id}&file=00000000-0000-4000-8000-000000000001.png` });
        return browser.send("Fetch.fulfillRequest", { requestId, responseCode: 200, responseHeaders: [{ name: "content-type", value: "image/png" }], body: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jO2sAAAAASUVORK5CYII=" }, event.sessionId);
      }
      if (new URL(request.url).pathname !== "/api/development/support-tickets") return browser.send("Fetch.continueRequest", { requestId }, event.sessionId);
      if (request.method === "GET") return fulfill(200, { tickets: [structuredClone(ticket)], workflowSkips: {} });
      const input = JSON.parse(request.postData || "{}"); requests.push(input);
      if (request.method !== "PATCH") return fulfill(400, { error: "Browser verification does not write application data." });
      if (!input.action) { ticket.ownerId = user.id; ticket.ownerName = user.displayName; ticket.status = "working"; }
      else if (input.action === "reply_ticket") { (ticket.messages ??= []).push({ senderName: user.displayName, senderRole: "Technical Support", message: input.message, createdAt: new Date().toISOString() }); }
      else applyTicketLifecycle(ticket, input, user, entities.units, entities.technicians);
      return fulfill(200, { ticket: structuredClone(ticket) });
    })().catch(error => { errors.push(error.message); void fulfill(400, { error: error.message }); });
  });
  await browser.send("Page.navigate", { url: "http://127.0.0.1:3001/login.html" }, sid);
  await wait('document.readyState==="complete"');
  const seed = await evaluate(`(async()=>{const response=await fetch('/api/development/session',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'admin@gmail.com',password:'nada12',accountType:'employee',employeeRole:'technical_support'})});if(!response.ok)throw Error('Login failed');return {user:(await response.json()).user,queue:await(await fetch('/api/development/support-tickets')).json()};})()`);
  user = seed.user;
  const original = seed.queue.tickets.find(item => item.id === "SYN-TICKET-023"); assert.ok(original);
  ticket = { ...structuredClone(original), id: "SYN-TICKET-990", ticketNumber: "BROWSER-CYCLE-990", status: "new", ownerId: null, ownerName: undefined, createdByAdminId: user.id, createdByAdminName: user.displayName, activity: [], unitWorkflow: [] };
  await browser.send("Fetch.enable", { patterns: [{ urlPattern: "*api/development/support-tickets*" }] }, sid);
  await open();
  const ownershipButton = ".ts-workflow-step>button";
  assert.equal((await evaluate(`document.querySelector('${ownershipButton}').textContent`)).trim(), "Open");
  assert.equal(requests.length, 0, "changing the label never takes ownership automatically");
  await evaluate(`document.querySelector('${ownershipButton}').click()`);
  await wait('document.querySelector(".ts-workflow-step h3")?.textContent.includes("Step 2")');
  assert.equal(requests.length, 1); assert.deepEqual(requests[0], { ticketId: ticket.id });
  assert.equal(ticket.status, "working");
  for (const creator of ["ANOTHER_EMPLOYEE", undefined]) {
    ticket.status = "new"; ticket.ownerId = null; ticket.ownerName = undefined; ticket.createdByAdminId = creator;
    await open(); assert.equal((await evaluate(`document.querySelector('${ownershipButton}').textContent`)).trim(), "Take Ownership");
  }
  console.log("PASS: Open for the creator; Take Ownership for others/customer-created tickets; same ownership request.");
  const now = new Date().toISOString();
  const workflow = response => ticket.unitIds.map(unitId => ({ unitId, checkMessageAttemptedAt: now, refreshedAt: now, refreshResult: "offline", ...(response ? { customerResponse: response } : {}) }));
  ticket.status = "working"; ticket.ownerId = user.id; ticket.ownerName = user.displayName;
  ticket.unitWorkflow = workflow(); ticket.unitWorkflow[0].refreshResult = "unavailable";
  await open(2);
  assert.equal(await evaluate('document.querySelector(".ts-recovery-actions .ts-workflow-next").disabled'), true);
  assert.equal(await evaluate('document.querySelector(".ts-recovery-status button").disabled'), false);
  ticket.unitWorkflow = workflow("stopped"); await open(2);
  assert.equal(await evaluate('document.querySelector(".ts-workflow-finish:not(.ts-close-no-fault)").disabled'), true);
  assert.equal(await evaluate('document.querySelector(".ts-close-no-fault").disabled'), false);
  await evaluate('document.querySelector(".ts-close-no-fault").click()');
  await wait('document.querySelector(".ts-ticket-workflow")?.innerText.includes("completed") || document.querySelector(".ts-workflow-step")?.innerText.includes("resolved") || document.querySelector(".ts-close-no-fault")===null');
  assert.equal(ticket.closureReason, "intentional_stop");
  console.log("PASS: Unknown status blocks Next; intentional stops close without claiming recovery.");
  ticket.status = "working"; delete ticket.closureReason; ticket.unitWorkflow = workflow(); ticket.activity = [];
  await open(2);
  await setField('.ts-customer-confirmation-form select', 'phone');
  await setField('.ts-customer-confirmation-form input[type=tel]', '01000000000');
  await setField('.ts-customer-confirmation-form label:nth-child(3) select', 'problem');
  await setField('.ts-customer-confirmation-form textarea', 'Customer confirmed actual device fault');
  await evaluate('document.querySelector(".ts-unit-exceptions summary").click()');
  await setField('.ts-unit-exceptions-scroll select', 'stopped');
  const before = requests.length;
  await evaluate('document.querySelector(".ts-customer-confirmation-form button[type=submit]").click()');
  await wait('document.querySelector(".ts-customer-confirmation-form")===null');
  assert.equal(requests.length, before + 1); assert.equal(requests.at(-1).action, "record_group_confirmation");
  assert.equal(ticket.unitWorkflow[0].customerResponse, "stopped");
  assert.ok(ticket.unitWorkflow.slice(1).every(item => item.customerResponse === "problem"));
  await evaluate('document.querySelector(".ts-recovery-actions .ts-workflow-next").click()');
  await wait('document.querySelector(".ts-technician-group form")');
  const form = '.ts-technician-group form';
  assert.equal(await evaluate('document.querySelectorAll(".ts-technician-group form").length'), 1);
  const fields = await evaluate(`Array.from(document.querySelector('${form}').elements).map(x=>({tag:x.tagName,type:x.type,text:x.closest('label')?.innerText}))`);
  assert.ok(fields.some(field => field.text?.toLowerCase().includes("location")));
  const future = cairoDateTime(new Date(Date.now() + 86400000).toISOString());
  await setField(`${form} select`, entities.technicians[0].id);
  await setField(`${form} input[type=date]`, future.slice(0, 10)); await setField(`${form} input[type=time]`, future.slice(11));
  const inputs = await evaluate(`Array.from(document.querySelectorAll('${form} input')).map(x=>({type:x.type,label:x.closest('label')?.innerText}))`);
  await setField(`${form} input:not([type])`, 'Customer depot');
  await setField(`${form} textarea`, 'Inspect disconnected tracking wiring');
  await setField(`${form} label:has(textarea):last-of-type textarea`, 'Customer confirmed location, access and visit time');
  await evaluate(`document.querySelector('${form} button[type=submit]').click()`);
  await wait('document.querySelector(".ts-repair-panel")');
  assert.equal(requests.at(-1).action, "assign_technician_group");
  assert.equal(ticket.status, "onsite_request");
  assert.equal(ticket.unitWorkflow.filter(item => item.technicianRequest).length, ticket.unitIds.length - 1);
  await wait('document.querySelector(".engineer-review__visit-trigger")');
  assert.ok((await evaluate('document.querySelector(".engineer-review").innerText')).includes(ticket.ticketNumber));
  await evaluate('document.querySelector(".ts-repair-panel summary").click()');
  const imagePath = path.join(out, "test-evidence.png");
  await writeFile(imagePath, Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jO2sAAAAASUVORK5CYII=", "base64"));
  const { root } = await browser.send("DOM.getDocument", {}, sid);
  const { nodeId } = await browser.send("DOM.querySelector", { nodeId: root.nodeId, selector: '.ts-technician-report-form input[type=file]' }, sid);
  await browser.send("DOM.setFileInputFiles", { nodeId, files: [imagePath] }, sid);
  await setField('.ts-technician-report-form textarea', 'Technician replaced the damaged wiring');
  await evaluate('document.querySelector(".ts-technician-report-form button[type=submit]").click()');
  await wait('document.querySelector(".engineer-review").innerText.includes("independent reviewer")');
  assert.equal(requests.at(-1).action, "record_technician_completion");
  await wait('document.querySelector(".engineer-review__photo img")?.naturalWidth>0');
  assert.equal(await evaluate('document.querySelector(".engineer-review__verification-actions")'), null);
  assert.equal(ticket.status, "onsite_request");
  console.log("PASS: Evidence appears in Engineer Review and the report recorder cannot approve it.");
  await writeFile(path.join(out, "workflow.png"), Buffer.from((await browser.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false }, sid)).data, "base64"));
  assert.deepEqual(errors, []);
  console.log("PASS: Mixed responses save atomically; one agreed visit links all eligible units to Engineer Review.");
  const login = await evaluate(`(async()=>{await fetch('/api/development/session',{method:'DELETE'});const r=await fetch('/api/development/session',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'nada@gmail.com',password:'nada12',accountType:'customer'})});if(!r.ok)throw Error('Customer login failed');return (await r.json()).user;})()`);
  user = login;
  await browser.send("Page.navigate", { url: `http://127.0.0.1:3001/maintenance.html?ticket=${ticket.id}` }, sid);
  await wait('document.querySelector(".ticket-detail-summary")');
  assert.match(await evaluate('document.querySelector(".ticket-detail").innerText'), /Customer depot/);
  assert.equal(await evaluate('[...document.querySelectorAll(".support-kanban-ticket")].some(card=>card.draggable)'), false);
  assert.equal(await evaluate('document.querySelector(".ticket-detail-actions")'), null);
  await setField('#ticket-reply', 'Customer confirms depot access');
  await evaluate('document.querySelector(".ticket-detail-reply button").click()');
  await wait('document.querySelector(".ticket-detail-messages")?.innerText.includes("Customer confirms depot access")');
  assert.equal(requests.at(-1).action, "reply_ticket");
  console.log("PASS: Customer sees the shared appointment, can send a saved reply, and cannot drag cards or access admin actions.");
} finally {
  if (sid) { await browser.send("Fetch.disable", {}, sid).catch(() => {}); await evaluate("fetch('/api/development/session',{method:'DELETE'})").catch(() => {}); }
  await browser.close();
}
