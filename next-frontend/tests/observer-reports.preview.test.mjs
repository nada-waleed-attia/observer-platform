// EDIT BY NADA: Next.js link/asset checks; despite the historical filename, this test needs no Preview server, service, or API.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { test } from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/features/observer-reports/report-links.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const links = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);
for (const range of ["down", "zero", "low"]) {
  for (const mode of ["unit", "group"]) {
    test(`Battery ${range}/${mode} uses an already supported query`, () => {
      assert.equal(links.approvedFleetViewUrl("battery0", mode, range), `/api/reports/view?filter=battery&view=${mode}&battery=${range}`);
      for (const format of ["xlsx", "pdf"]) {
        const url = new URL(links.approvedFleetExportUrl("battery0", format, mode, range), "http://test.invalid");
        assert.equal(url.pathname, "/api/reports/export");
        assert.equal(url.searchParams.get("format"), format);
        assert.equal(url.searchParams.get("battery"), range);
        assert.equal(url.searchParams.get("filter"), "battery");
      }
    });
  }
}
for (const filter of ["all", "offline"]) {
  test(`${filter}: export controls open a viewer before a real download`, () => {
    assert.equal(links.approvedFleetViewUrl(filter, "unit", "down", "export"), `/api/reports/view?filter=${filter}&view=unit`);
    assert.equal(links.approvedFleetViewUrl(filter, "group"), `/api/reports/view?filter=${filter}&view=group&groupBy=account`);
    assert.ok(!links.approvedFleetViewUrl(filter, "unit").includes("12"), "Do not invent an unsupported offline API parameter");
  });
}
for (const file of ["observe-logo.png", "cairo-variable.ttf", "cairo-OFL.txt"]) {
  test(`local ${file} equals the approved source bytes`, () => {
    // EDIT BY NADA: Keep license verification byte-for-byte, including original line endings.
    const local = readFileSync(new URL(`../public/observer-assets/${file}`, import.meta.url));
    const approved = readFileSync(new URL(`../../public/assets/${file}`, import.meta.url));
    assert.equal(createHash("sha256").update(local).digest("hex"), createHash("sha256").update(approved).digest("hex"));
  });
}
test("new page uses neither Preview fixtures nor a fake report provider", () => {
  // EDIT BY NADA: Guard the active directly rendered page against Preview fixtures and fake providers.
  const content = readFileSync(new URL("../src/features/observer-reports/ObserverReports.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(content, /fixtures\.js|storage\.js|exports\.js|ObserverPreview|__preview|DEMO-00/);
});
