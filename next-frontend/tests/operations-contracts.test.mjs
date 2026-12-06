// EDIT BY NADA: Static contract checks ensure the new frontend uses only legacy-confirmed same-origin endpoints and payload names.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const api=readFileSync(new URL("../src/features/operations/operations-api.ts",import.meta.url),"utf8");
const workspace=readFileSync(new URL("../src/features/operations/OperationsWorkspace.tsx",import.meta.url),"utf8");
const installationsRoute=readFileSync(new URL("../src/app/installations.html/page.tsx",import.meta.url),"utf8");
test("dashboard and read models retain confirmed legacy endpoints",()=>{
  for(const endpoint of ["/api/dashboard","/api/maintenance/","/api/maintenance/vehicles","/api/installations/companies","/api/installations/units?companyId=","/api/installations/${encodeURIComponent(id)}/pdf"])assert.ok(api.includes(endpoint),endpoint);
});
test("maintenance writes retain their exact confirmed JSON payload keys",()=>{
  for(const value of ["vehicleIds", "title", "description", "priority", '"reply" | "receive" | "assign" | "resolve" | "close"'])assert.ok(api.includes(value),value);
});
test("installation upload remains explicit multipart FormData and fixtures stay outside the page component",()=>{
  assert.match(api,/createInstallation\(form: FormData\)/);
  assert.match(workspace,/isDevelopmentJsonMode/);
  assert.match(api,/unavailableFixtureMutation/);
  assert.doesNotMatch(workspace,/SYN-(?:UNIT|INSTALL|COMPANY|TECH)-/);
});
test("maintenance UI validates required fields before a write handler can run",()=>{
  assert.match(workspace,/if\(!vehicleIds\.length\|\|!title\|\|!description\)/);
  assert.match(workspace,/maxLength=\{200\}/);assert.match(workspace,/maxLength=\{5000\}/);
});
test("successful maintenance writes revalidate the existing workspace without a document reload",()=>{
  const maintenance=workspace.slice(workspace.indexOf("export function Maintenance("),workspace.indexOf("function MaintenanceForm("));
  assert.ok(maintenance.length>0);
  assert.doesNotMatch(maintenance,/location\.reload\(\)/);
  assert.match(maintenance,/createMaintenance\([\s\S]*?setOpen\(false\);onRetry\(\)/);
  assert.match(maintenance,/updateMaintenance\([\s\S]*?close\(\);onUpdated\(\)/);
  assert.match(maintenance,/onUpdated=\{onRetry\}/);
});
// EDIT BY NADA: The normal installations URL mounts the authenticated React workspace.
test("installation route mounts the real authenticated workspace",()=>{
  assert.match(installationsRoute,/<OperationsWorkspace kind="installations" \/>/);
});
