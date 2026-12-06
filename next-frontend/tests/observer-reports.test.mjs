// EDIT BY NADA: Verify real TypeScript link helpers against the legacy report contracts without new packages.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/features/observer-reports/report-links.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
}).outputText;
const links = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);

// EDIT BY NADA: Cover every fleet filter, format and view, including exact query ordering.
for (const filter of ["all", "battery0", "offline"]) {
  for (const mode of ["unit", "group"]) {
    const suffix = mode === "group" ? "&groupBy=account" : "";
    test(`view ${filter} in ${mode} mode`, () => {
      assert.equal(links.fleetViewUrl(filter, mode), `/api/reports/view?filter=${filter}&view=${mode}${suffix}`);
    });
    for (const format of ["xlsx", "pdf"]) {
      test(`export ${filter} as ${format} in ${mode} mode`, () => {
        assert.equal(links.fleetExportUrl(filter, format, mode), `/api/reports/export?filter=${filter}&format=${format}&view=${mode}${suffix}`);
      });
    }
  }
}

test("Unit/Group alternates without changing an unrelated card's mode", () => {
  const modes = { all: "unit", battery0: "unit", offline: "unit" };
  const firstUrl = links.fleetViewUrl("all", modes.all);
  modes.all = links.nextReportMode(modes.all);
  assert.equal(firstUrl, "/api/reports/view?filter=all&view=unit");
  assert.deepEqual(modes, { all: "group", battery0: "unit", offline: "unit" });
  assert.equal(links.fleetViewUrl("all", modes.all), "/api/reports/view?filter=all&view=group&groupBy=account");
  modes.all = links.nextReportMode(modes.all);
  assert.equal(modes.all, "unit");
});

test("building exports does not toggle mode", () => {
  const mode = "group";
  links.fleetExportUrl("all", "xlsx", mode);
  links.fleetExportUrl("all", "pdf", mode);
  assert.equal(mode, "group");
});

test("sensor view retains its separate endpoint", () => {
  assert.equal(links.sensorViewUrl, "/api/reports/view-sensors");
});

for (const format of ["xlsx", "pdf"]) {
  test(`sensor ${format} retains its separate export endpoint`, () => {
    assert.equal(links.sensorExportUrl(format), `/api/reports/export-sensors?format=${format}`);
  });
}
