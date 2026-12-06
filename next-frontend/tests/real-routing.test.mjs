// EDIT BY NADA: Static checks keep normal routes attached to real clients and prevent local demo branches from returning.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

const pages=["dashboard/page.tsx","observer-reports.html/page.tsx","units.html/page.tsx","sms.html/page.tsx","maintenance.html/page.tsx","installations.html/page.tsx","maintenance-report.html/page.tsx","admin-users.html/page.tsx","wialon-reports.html/page.tsx","wialon-hosting.html/page.tsx"];
test("normal application routes contain no demo query branches",()=>{
  for(const page of pages){const source=readFileSync(new URL(`../src/app/${page}`,import.meta.url),"utf8");assert.doesNotMatch(source,/Demo(Hub|Page|Entry)|demo===|demo=1/);}
});
test("demo-only implementation folders and compatibility preview route are removed",()=>{
  for(const path of ["../src/features/demo/DemoPage.tsx","../src/features/demo/demo-data.ts","../src/features/original/OriginalPage.tsx","../src/features/maintenance/MaintenanceWorkspace.tsx","../src/app/original-tables.html/page.tsx"])assert.equal(existsSync(new URL(path,import.meta.url)),false,path);
});
test("real administrator and Wialon clients retain only established API paths",()=>{
  const admin=readFileSync(new URL("../src/features/admin-users/AdminUsersWorkspace.tsx",import.meta.url),"utf8");const wialon=readFileSync(new URL("../src/features/wialon-reports/WialonReportsWorkspace.tsx",import.meta.url),"utf8");
  for(const path of ["/api/admin/users","/api/wialon-reports/templates","/api/wialon-reports/units","/api/wialon-reports/run"])assert.ok((admin+wialon).includes(path),path);
});
