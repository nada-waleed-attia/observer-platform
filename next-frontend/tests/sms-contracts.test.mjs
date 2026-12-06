// EDIT BY NADA: Exercise the actual TypeScript adapters with in-memory fetch fixtures; never import or run any backend module.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createHash } from "node:crypto";
import ts from "typescript";
const source = readFileSync(new URL("../src/features/sms/sms-api.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const api = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);
const unit = { id: 7, name: "Test vehicle", mobileNumber: "01000000000" };

test("phone normalization matches the original picker, including punctuation and Egyptian prefixes", () => {
  for (const value of ["01000000000", "+201000000000", "00201000000000", "(010) 0000-0000"]) assert.equal(api.phone(value), "201000000000");
  for (const value of ["", "missing", "12345", "1234567890123456"]) assert.equal(api.phone(value), "");
});
test("selected SIMs and extra recipients are normalized and deduplicated, preserving single-unit association", () => {
  assert.deepEqual(api.prepareMessage([unit], "+201000000000;201100000000\n201100000000", "  Test only  ", "whatsapp"), { numbers: "201000000000,201100000000", text: "Test only", unitId: "7", unitName: "Test vehicle", channel: "whatsapp" });
});
test("zero or multiple selected units have no fabricated vehicle association", () => {
  assert.equal(api.prepareMessage([], "201000000000", "Test", "sms").unitId, "");
  const payload = api.prepareMessage([unit, { ...unit, id: 8 }], "", "Test", "sms");
  assert.equal(payload.unitId, ""); assert.equal(payload.unitName, ""); assert.equal(payload.numbers, "201000000000");
});
test("missing SIM, malformed additional recipients, missing numbers or text prevent submission", () => {
  assert.throws(() => api.prepareMessage([{ ...unit, mobileNumber: "" }], "", "Test", "sms"), /valid SIM/);
  assert.throws(() => api.prepareMessage([], "bad-number", "Test", "sms"), /additional phone/);
  assert.throws(() => api.prepareMessage([], "", "Test", "sms"), /both numbers/);
  assert.throws(() => api.prepareMessage([unit], "", "   ", "sms"), /both numbers/);
});
test("date takes precedence over month and report filters remain exact", () => {
  assert.equal(api.reportQuery({ date: "2026-11-10", month: "2026-10", channel: "whatsapp", source: "alert" }), "date=2026-11-10&channel=whatsapp&source=alert");
  assert.equal(api.reportQuery({ date: "", month: "2026-11", channel: "", source: "" }), "month=2026-11");
});
test("all six export actions preserve format, language and inline/attachment flags", () => {
  const filters = { date: "", month: "2026-11", channel: "sms", source: "manual" };
  for (const lang of ["en", "ar"]) {
    assert.equal(api.exportUrl(filters, "xlsx", lang), `/api/sms/report/export?month=2026-11&channel=sms&source=manual&format=xlsx&lang=${lang}&download=1`);
    assert.equal(api.exportUrl(filters, "pdf", lang), `/api/sms/report/export?month=2026-11&channel=sms&source=manual&format=pdf&lang=${lang}`);
    assert.ok(api.exportUrl(filters, "pdf", lang, true).endsWith("&download=1"));
  }
});
test("every adapter preserves the existing endpoint, method, same-origin credentials and payload", async () => {
  const original = globalThis.fetch, calls = [];
  globalThis.fetch = async (url, init) => { calls.push({ url, ...init }); return Response.json({ success: true }); };
  try {
    await api.loadUnits(); await api.loadGroups(); await api.loadContacts(); await api.loadContacts("Ops & Field");
    await api.addContact({ name: "Test", phoneNumber: "201000000000", group: "General" });
    await api.deleteContact("test-id");
    const payload = api.prepareMessage([unit], "", "Test only", "sms"); await api.sendMessage(payload);
    await api.loadQuota(); await api.saveQuota({ totalContracted: "5000", renewalDay: "11" });
    await api.loadStatus(); await api.loadServerIp(); await api.logout();
    await api.loadReport({ date: "", month: "2026-11", channel: "", source: "" });
    assert.deepEqual(calls.map(row => [row.method, row.url]), [
      ["GET", "/api/sms/units"], ["GET", "/api/contacts/groups"], ["GET", "/api/contacts"], ["GET", "/api/contacts?group=Ops%20%26%20Field"],
      ["POST", "/api/contacts"], ["DELETE", "/api/contacts/test-id"], ["POST", "/api/sms/send"], ["GET", "/api/sms/quota-settings"],
      ["PUT", "/api/sms/quota-settings"], ["GET", "/api/sms/status"], ["GET", "/api/server-ip"], ["POST", "/api/logout"], ["GET", "/api/sms/report?month=2026-11"],
    ]);
    assert.deepEqual(JSON.parse(calls[6].body), payload);
    assert.deepEqual(JSON.parse(calls[8].body), { totalContracted: "5000", renewalDay: "11" });
    assert.ok(calls.every(row => row.credentials === "same-origin" && row.redirect === "error" && row.cache === "no-store"));
  } finally { globalThis.fetch = original; }
});
test("partial per-number results and provider errors come only from the response", async () => {
  const original = globalThis.fetch;
  try {
    const result = { success: true, sent: 1, failed: 1, results: [{ number: "201000000000", success: true }, { number: "201100000000", success: false, error: "Fixture rejection" }] };
    globalThis.fetch = async () => Response.json(result);
    assert.deepEqual(await api.sendMessage(api.prepareMessage([unit], "", "Test only", "sms")), result);
    globalThis.fetch = async () => Response.json({ success: false, error: "WhatsApp is not configured yet." }, { status: 400 });
    await assert.rejects(api.sendMessage(api.prepareMessage([unit], "", "Test", "whatsapp")), /not configured/);
    for (const status of [401, 403, 502]) {
      globalThis.fetch = async () => Response.json({ success: false, error: `Fixture ${status}` }, { status });
      await assert.rejects(api.loadUnits(), new RegExp(String(status)));
    }
    globalThis.fetch = async () => new Response("<html>Not connected</html>", { status: 404 });
    await assert.rejects(api.loadUnits(), /unexpected response/);
    globalThis.fetch = async () => { throw new Error("Fixture offline"); };
    await assert.rejects(api.sendMessage(api.prepareMessage([unit], "", "Test", "sms")), /Fixture offline/);
  } finally { globalThis.fetch = original; }
});
// EDIT BY NADA: Retain legacy backups without rendering them; the current design must reuse the completed English workspaces.
test("legacy stylesheet backups remain intact and the active page uses the shared modern shell", () => {
  const page = readFileSync(new URL("../src/features/sms/SmsWorkspace.tsx", import.meta.url), "utf8");
  for (const component of ["AllUnitsSidebar", "WorkspaceHeader"]) assert.match(page, new RegExp(`<${component} `));
  assert.match(page, /<ReportSessionProvider>/);
  assert.match(page, /lang="en" dir="ltr"/);
  for (const css of ["shell.css", "all-units.css", "operations.css", "sms-unit-transfer.css", "sms-workspace.css"]) assert.ok(page.includes("/observer-assets/"+css));
  assert.doesNotMatch(page, /SmsFrame|sms-original\.css|<iframe/);
  for (const [path,hash] of [["sms-original.css","1118b936ee327e1ea940c9f08f3d1fc787893ab30b64f0b18a04a904eb879b1f"],["sms-unit-transfer.css","9fedfc54e17bb4253ac790734438858abaafbd9ed74c55c2c8f30905d008771c"]]) {
    assert.equal(createHash("sha256").update(readFileSync(new URL("../public/observer-assets/"+path,import.meta.url))).digest("hex"),hash);
  }
});
test("page-owned strings and metadata remain English without altering source API literals", () => {
  for (const path of ["../src/features/sms/SmsWorkspace.tsx","../src/features/sms/UnitTransfer.tsx","../src/app/sms.html/page.tsx"]) {
    const code=readFileSync(new URL(path,import.meta.url),"utf8"); assert.doesNotMatch(code,/\p{Script=Arabic}/u);
  }
  const route=readFileSync(new URL("../src/app/sms.html/page.tsx",import.meta.url),"utf8");
  assert.match(route,/Observer Fleet · SMS \/ WhatsApp/);
});
