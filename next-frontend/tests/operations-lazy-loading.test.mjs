// EDIT BY NADA: Verify the installation form stays deferred until its user action.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const workspace = read("../src/features/operations/OperationsWorkspace.tsx");
const form = read("../src/features/operations/InstallationForm.tsx");

test("installation form is excluded from eager imports and starts loading only from its open action", () => {
  assert.doesNotMatch(workspace, /import\s+InstallationForm\s+from/);
  assert.match(workspace, /import\("\.\/InstallationForm"\)/);
  assert.match(workspace, /onClick=\{openInstallationForm\}/);
  assert.match(workspace, /const openInstallationForm=\(\)=>\{\s*setCreateOpen\(true\);\s*loadInstallationForm\(\);\s*\}/);
  assert.match(workspace, /createOpen\?InstallationFormComponent\?<InstallationFormComponent/);
  assert.match(form, /id="installation-form-title"/);
  assert.match(form, /onSubmit=\{submit\}/);
});

test("loading fallback reserves modal space, allows dismissal, and exposes retry after import failure", () => {
  assert.match(workspace, /installationFormLoading\?"Loading installation form…"/);
  assert.match(workspace, /minHeight:"420px"/);
  assert.match(workspace, /onClick=\{loadInstallationForm\}>Try again/);
  assert.match(workspace, /onClick=\{closeInstallationForm\}>Close/);
  assert.match(workspace, /setInstallationFormError\(cause instanceof Error\?cause\.message:"The installation form could not be loaded\. Try again\."\)/);
  assert.match(workspace, /installationFormImport\.current\)return/);
  assert.match(workspace, /installationFormImport\.current=null/);
  assert.match(workspace, /const closeInstallationForm=\(\)=>setCreateOpen\(false\)/);
  assert.match(workspace, /if\(InstallationFormComponent\|\|installationFormImport\.current\)return/);
  assert.match(workspace, /createOpen\?InstallationFormComponent\?<InstallationFormComponent/);
});

test("deferred installation form retains validation, authenticated API calls, and existing permissions", () => {
  assert.match(form, /client\.loadInstallationUnits\(company\)/);
  assert.match(form, /client\.createInstallation\(body\)/);
  assert.match(form, /Complete the company, date, technician, each vehicle and the electronic signature\./);
  assert.match(workspace, /disabled=\{!enabled\|\|fixtureMode\}/);
  assert.match(workspace, /type OperationsClient = typeof operationsApi/);
});
