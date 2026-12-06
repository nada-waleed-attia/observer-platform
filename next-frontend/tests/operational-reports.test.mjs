// EDIT BY NADA: Isolated functional checks for Offline, Battery, and Sensor report filters.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
const source=readFileSync(new URL("../src/features/operational-reports/operational-data.ts",import.meta.url),"utf8");
const reportSource=readFileSync(new URL("../src/features/operational-reports/OperationalReport.tsx",import.meta.url),"utf8");
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const data=await import(`data:text/javascript;base64,${Buffer.from(js).toString("base64")}`);
const units=[{id:1,name:"Offline zero",accountGroup:"Nile",isOffline:true,batteryVolts:0,deviceType:"A"},{id:2,name:"Online low",accountGroup:"Delta",isOffline:false,batteryVolts:7000,deviceType:"B"},{id:3,name:"Online normal",accountGroup:"Nile",isOffline:false,batteryVolts:12000,deviceType:"A"},{id:4,name:"No data",accountGroup:"Nile",isOffline:true,batteryStatus:"no_data",deviceType:"B"}];
test("Offline filters retain only offline units",()=>assert.deepEqual(data.filteredOperationalUnits(units,"offline",data.initialOperationalFilters).map(unit=>unit.id),[4,1]));
test("Battery uses the existing zero-or-below-8000 rule and excludes no_data",()=>assert.deepEqual(data.filteredOperationalUnits(units,"battery",data.initialOperationalFilters).map(unit=>unit.id),[1,2]));
test("Sensor filters combine account and device type without fabricated readings",()=>assert.deepEqual(data.filteredOperationalUnits(units,"sensors",{...data.initialOperationalFilters,account:"Nile",deviceType:"A"}).map(unit=>unit.id),[1,3]));
test("Operational report retries retain rows and never reload the document",()=>{
  assert.doesNotMatch(reportSource,/setUnits\(\[\]\)|(?:window\.)?location\.reload\(\)/);
  assert.match(reportSource,/setUnits\(data\.units\)/);
  assert.match(reportSource,/loadFleetDashboard\(controller\.signal\)/);
  assert.match(reportSource,/controller\.abort\(\)/);
  assert.match(reportSource,/if \(live &&/);
  assert.match(reportSource,/if \(requestInFlight\.current\) return/);
  assert.match(reportSource,/loading && !rows\.length \?/);
});
