// EDIT BY NADA: Verify customer navigation and direct Technical Support route access stay role-restricted.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const sidebar = read("../src/features/all-units/AllUnitsSidebar.tsx");
const workspace = read("../src/features/technical-support/TechnicalSupportWorkspace.tsx");

test("Technical Support navigation is shown only for the active authenticated Admin role", () => {
  assert.match(sidebar, /const activeUser = developmentMode \? developmentUser : user/);
  assert.match(sidebar, /activeUser\?\.role === "admin" && <Link[^>]*technical-support\.html/);
  assert.doesNotMatch(sidebar, /\(developmentMode \|\| user\?\.role === "admin"/);
  assert.doesNotMatch(sidebar, /technicalSupportPreview\) && <Link/);
});

test("Development direct-route access verifies the session before rendering and redirects Customers", () => {
  assert.match(workspace, /verifyDevelopmentSessionUser\(\)/);
  assert.match(workspace, /valid \? readDevelopmentSessionUser\(\) : null/);
  assert.match(workspace, /verifiedUser\?\.role === "customer"[\s\S]*?router\.replace\("\/maintenance\.html"\)/);
  assert.match(workspace, /verifiedUser\?\.role === "admin"/);
  assert.match(workspace, /if \(verifiedRole !== "admin" \|\| user\?\.role !== "admin"\) return null/);
});

test("production direct-route access hides content and redirects authenticated non-Admins", () => {
  assert.match(workspace, /if \(!sessionLoading && user && user\.role !== "admin"\) router\.replace\("\/maintenance\.html"\)/);
  assert.match(workspace, /if \(sessionLoading \|\| \(user && user\.role !== "admin"\)\) return null/);
  assert.match(workspace, /const adminAccess = user\?\.role === "admin"/);
});
