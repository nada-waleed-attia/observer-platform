import assert from "node:assert/strict";
import path from "node:path";
import { tmpdir } from "node:os";
import { mkdir, mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { typescriptLoader } from "./helpers/typescript-loader.mjs";
const require = createRequire(import.meta.url);
const { BrowserPipe } = require("./helpers/sms-cdp-pipe.cjs");
const out = path.resolve(".next/diagnostics/customer-ticket-edit");
await mkdir(out, { recursive: true });
const directory = await mkdtemp(path.join(tmpdir(), "observer-edit-browser-"));
const jsonDir = path.join(directory, "integration/json"); await mkdir(jsonDir, { recursive: true });
const entities = JSON.parse(await readFile(new URL("../integration/json/fixture-entities.json", import.meta.url), "utf8"));
await writeFile(path.join(jsonDir, "fixture-entities.json"), JSON.stringify(entities));
const store = typescriptLoader(directory)("src/lib/support-ticket-json-store.ts");
const browser = new BrowserPipe(path.join(out, "profile"));
let sid, ticket, user;
const requests = [], errors = [], conflicts = [];
const evaluate = expression => browser.evaluate(sid, expression);
async function wait(expression) {
  for (let count = 0; count < 120; count++) {
    if (await evaluate(`Boolean(${expression})`)) return;
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw Error(`Timeout: ${expression}\n${await evaluate("document.body.innerText.slice(-1800)")}`);
}
async function field(selector, value) {
  await evaluate(`(()=>{const field=document.querySelector(${JSON.stringify(selector)});if(!field)throw Error('Missing field');Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field),'value').set.call(field,${JSON.stringify(value)});field.dispatchEvent(new Event('input',{bubbles:true}));})()`);
}
async function open() {
  await browser.send("Page.navigate", { url: `http://127.0.0.1:3001/maintenance.html?ticket=${ticket.id}` }, sid);
  await wait('document.querySelector(".ticket-detail-summary")');
}
async function editor() {
  await evaluate('document.querySelector(".ticket-detail-edit-button").click()');
  await wait('document.querySelector(".customer-ticket-editor") && !document.querySelector(".customer-ticket-editor").innerText.includes("Loading available units")');
}
try {
  const { targetId } = await browser.send("Target.createTarget", { url: "about:blank" });
  sid = (await browser.send("Target.attachToTarget", { targetId, flatten: true })).sessionId;
  await browser.send("Page.enable", {}, sid); await browser.send("Runtime.enable", {}, sid);
  // Shorten only the existing 20-second detail poll, so a live update can be tested without a long wait.
  await browser.send("Page.addScriptToEvaluateOnNewDocument", { source: "{const original=window.setInterval;window.setInterval=function(fn,delay,...args){return original.call(this,fn,delay===20000?800:delay,...args);};}" }, sid);
  browser.on(event => {
    if (event.method === "Runtime.exceptionThrown") errors.push(event.params.exceptionDetails.text);
    if (event.method !== "Fetch.requestPaused") return;
    const { requestId, request } = event.params;
    const fulfill = (status, body) => browser.send("Fetch.fulfillRequest", { requestId, responseCode: status, responseHeaders: [{ name: "content-type", value: "application/json" }], body: Buffer.from(JSON.stringify(body)).toString("base64") }, event.sessionId);
    void (async () => {
      if (new URL(request.url).pathname !== "/api/development/support-tickets") {
        if (request.method !== "GET") return fulfill(400, { error: "Unexpected mutation blocked by browser verification." });
        return browser.send("Fetch.continueRequest", { requestId }, event.sessionId);
      }
      if (request.method === "GET") return fulfill(200, { tickets: [structuredClone(ticket)], workflowSkips: {} });
      const input = JSON.parse(request.postData || "{}"); requests.push(input);
      assert.equal(request.method, "PATCH"); assert.equal(input.action, "edit_customer_ticket");
      try {
        ticket = await store.editSubmittedCustomerTicket(input, user);
        return fulfill(200, { ticket: structuredClone(ticket) });
      } catch (error) {
        conflicts.push(error.status); return fulfill(error.status ?? 400, { error: error.message });
      }
    })().catch(error => {
      if (error.message.includes("Invalid InterceptionId")) return;
      errors.push(error.message); void fulfill(400, { error: error.message }).catch(() => {});
    });
  });
  await browser.send("Page.navigate", { url: "http://127.0.0.1:3001/login.html" }, sid);
  await wait('document.readyState === "complete"');
  user = await evaluate(`(async()=>{const r=await fetch('/api/development/session',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'nada@gmail.com',password:'nada12',accountType:'customer'})});if(!r.ok)throw Error('Login failed');return (await r.json()).user;})()`);
  const units = entities.units.filter(unit => unit.accountId === user.accountId && unit.isOffline && unit.offlineDurationHours > 24);
  assert.ok(units.length >= 3);
  ticket = await store.createSubmittedSupportTicket({ title: "Browser original fault", unitIds: [units[0].id] }, user);
  await browser.send("Fetch.enable", { patterns: [{ urlPattern: "*api/development/support-tickets*" }] }, sid);
  await open(); await wait('document.querySelector(".ticket-detail-edit-button")'); await editor();
  await wait('document.querySelector(".customer-ticket-editor legend").textContent.includes("available")');
  assert.equal(await evaluate('document.querySelectorAll(".customer-ticket-edit-units input").length'), 8);
  assert.match(await evaluate('document.querySelector(".customer-ticket-editor legend").textContent'), /1 selected \/ 8 available/);
  assert.equal(await evaluate('document.querySelector(".customer-ticket-editor button[type=submit]").disabled'), true);
  await field('.customer-ticket-editor input:not([type])', 'Cancelled correction');
  await evaluate('[...document.querySelectorAll(".customer-ticket-editor button")].find(x=>x.textContent==="Cancel").click()');
  await wait('!document.querySelector(".customer-ticket-editor")'); assert.equal(requests.length, 0);
  await editor();
  assert.equal(await evaluate('document.querySelector(".customer-ticket-editor input:not([type])").value'), 'Browser original fault');
  await field('.customer-ticket-editor input:not([type])', 'Corrected customer fault');
  await evaluate('document.querySelector(".customer-ticket-edit-units input:checked").click()');
  assert.match(await evaluate('document.querySelector(".customer-ticket-editor legend").textContent'), /0 selected \/ 8 available/);
  assert.equal(await evaluate('document.querySelector(".customer-ticket-editor button[type=submit]").disabled'), true);
  await evaluate(`(()=>{const labels=[...document.querySelectorAll('.customer-ticket-edit-units label')];labels.find(label=>label.textContent.includes(${JSON.stringify(units[1].name)})).querySelector('input').click();})()`);
  const bounds = await evaluate('(()=>{const list=document.querySelector(".customer-ticket-edit-units");return {overflow:getComputedStyle(list).overflowY,height:list.clientHeight,scroll:list.scrollHeight};})()');
  assert.ok(["auto", "scroll"].includes(bounds.overflow)); assert.equal(bounds.height, 240); assert.ok(bounds.scroll > bounds.height);
  await evaluate('document.querySelector(".customer-ticket-editor").scrollIntoView({block:"center"})');
  await writeFile(path.join(out, "editor.png"), Buffer.from((await browser.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false }, sid)).data, "base64"));
  await evaluate('document.querySelector(".customer-ticket-editor button[type=submit]").click()');
  await wait('!document.querySelector(".customer-ticket-editor") && document.querySelector(".ticket-detail-history").innerText.includes("Corrected customer fault")');
  assert.ok((await evaluate('document.querySelector(".ticket-detail-history").innerText')).includes("edited"));
  assert.equal(requests.length, 1); assert.equal(ticket.editVersion, 1); assert.deepEqual(ticket.unitIds, [units[1].id]);
  assert.equal(await evaluate('document.querySelector("#ticket-detail-title").textContent'), "Corrected customer fault");
  assert.ok((await evaluate('document.querySelector(".ticket-detail-summary").innerText')).includes(units[1].name));
  await open(); await wait('document.querySelector(".ticket-detail-edit-button")');
  assert.equal(await evaluate('document.querySelector("#ticket-detail-title").textContent'), "Corrected customer fault");
  console.log("PASS: Customer edits title/units, bounded list, cancel/empty/no-change guards, persisted details and history.");

  await editor(); await field('.customer-ticket-editor input:not([type])', 'Stale browser draft');
  ticket = await store.editSubmittedCustomerTicket({ action: "edit_customer_ticket", ticketId: ticket.id, title: "Another session correction", unitIds: ticket.unitIds, expectedEditVersion: 1 }, user);
  await wait('document.querySelector("#ticket-detail-title").textContent==="Another session correction"');
  assert.equal(await evaluate('document.querySelector(".customer-ticket-editor input:not([type])").value'), "Stale browser draft");
  await evaluate('document.querySelector(".customer-ticket-editor button[type=submit]").click()');
  await wait('!document.querySelector(".customer-ticket-editor") && document.querySelector(".ticket-detail-notice")');
  assert.equal(requests.at(-1).expectedEditVersion, 1); assert.equal(conflicts.at(-1), 409);
  assert.equal(ticket.title, "Another session correction");
  console.log("PASS: Polling preserves the draft version; a stale editor cannot overwrite another session.");

  await editor(); await field('.customer-ticket-editor input:not([type])', 'Correction after support acceptance');
  // Accept in the temporary server store but hold back the GET snapshot until this save is rejected.
  const accepted = await store.takeSubmittedSupportTicketOwnership(ticket.id, { id: "SYN-USER-ADMIN-NADA", displayName: "Support admin", role: "admin" });
  await evaluate('document.querySelector(".customer-ticket-editor button[type=submit]").click()');
  await wait('!document.querySelector(".customer-ticket-editor") && document.querySelector(".ticket-detail-notice")?.innerText.includes("accepted")');
  assert.equal(conflicts.at(-1), 409); ticket = accepted;
  await wait('!document.querySelector(".ticket-detail-edit-button") && document.querySelector(".ticket-detail-summary").innerText.includes("Working")');
  assert.equal(ticket.title, "Another session correction");
  assert.ok(await evaluate('Boolean(document.querySelector(".ticket-detail-reply"))'));
  console.log("PASS: Support acceptance blocks an in-flight edit server-side, removes editing, and keeps customer replies.");
  await writeFile(path.join(out, "accepted.png"), Buffer.from((await browser.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false }, sid)).data, "base64"));
  assert.deepEqual(errors, []);
} finally {
  if (sid) { await browser.send("Fetch.disable", {}, sid).catch(() => {}); await evaluate("fetch('/api/development/session',{method:'DELETE'})").catch(() => {}); }
  await browser.close(); await rm(directory, { recursive: true, force: true });
}
