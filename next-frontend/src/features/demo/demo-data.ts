// EDIT BY NADA: Explicit UI-review data only. These adapters never call fetch, authenticate or access backend storage.
import type { OperationsClient } from "@/features/operations/OperationsWorkspace";
import type { ReportClient } from "@/features/maintenance-report/MaintenanceReport";
import type { MaintenanceRequest, InstallationReport } from "@/features/operations/operations-api";
import type { Report } from "@/features/maintenance-report/maintenance-report-api";

export const demoStorageKey = "observer-fleet-explicit-demo-v1";
const companies = [{ _id:"demo-company-1", id:"demo-company-1", name:"Demo Logistics" },{ _id:"demo-company-2", id:"demo-company-2", name:"Demo Services" }];
const units = [{id:"demo-unit-1",name:"DEMO Truck 101",companyId:companies[0].id},{id:"demo-unit-2",name:"DEMO Van 204",companyId:companies[0].id},{id:"demo-unit-3",name:"DEMO Vehicle 305",companyId:companies[1].id}];
// EDIT BY NADA: Operation Report has its own Preview-approved fixtures; Operations and Installation demo fixtures remain unchanged.
const reportCompanies = [{ _id:"demo-company-1", id:"demo-company-1", name:"Nile Logistics · Demo" },{ _id:"demo-company-2", id:"demo-company-2", name:"Delta Transport · Demo" }];
const reportUnits = [{id:"demo-report-unit-1",name:"GR03",companyId:reportCompanies[0].id},{id:"demo-report-unit-2",name:"DT17",companyId:reportCompanies[1].id}];
type Store = { requests:MaintenanceRequest[]; installations:InstallationReport[]; reports:Report[]; sequence:number };
const copy = <T,>(value:T):T => JSON.parse(JSON.stringify(value));
function initialStore():Store {
  return {
    sequence:10,
    requests:[
      {_id:"demo-request-1",requestNumber:"DEMO-MR-001",title:"Tracking device loses power",description:"DEMO: inspect the power connection and replace the damaged cable.",priority:"high",status:"pending",vehicles:[{unitId:units[1].id,unitName:units[1].name}],createdAt:"2026-11-11T09:00:00Z",replies:[]},
      {_id:"demo-request-2",requestNumber:"DEMO-MR-002",title:"Scheduled device inspection",description:"DEMO: inspect the installed tracking device.",priority:"medium",status:"in_progress",vehicles:[{unitId:units[0].id,unitName:units[0].name}],createdAt:"2026-11-10T09:00:00Z",assignedTo:"demo-technician",replies:[]},
      {_id:"demo-request-3",requestNumber:"DEMO-MR-003",title:"Antenna connection restored",description:"DEMO: completed antenna inspection.",priority:"low",status:"resolved",vehicles:[{unitId:units[2].id,unitName:units[2].name}],createdAt:"2026-11-09T09:00:00Z",resolution:"Demo connection checked.",replies:[]},
    ],
    installations:companies.map((company,index)=>({_id:`demo-installation-${index+1}`,reportNumber:`DEMO-IR-00${index+1}`,companyId:company.id,companyName:company.name,installationDate:`2026-11-${11-index}`,employeeName:"Demo Technician",jobTitle:"Installation Engineer",createdByName:"DEMO Reviewer",items:[{unitId:units[index*2].id,unitName:units[index*2].name,imei:`DEMO-IMEI-${index+1}`,serialNumber:`DEMO-SERIAL-${index+1}`,simNumber:`DEMO-SIM-${index+1}`,notes:"DEMO installation for manager review."}]})),
    reports:[
      {_id:"demo-report-2",reportNumber:"MTR-DEMO-0002",companyName:"Nile Logistics · Demo",maintenanceDate:"2026-11-02",employeeName:"Nada",createdByName:"Nada · Demo Admin",items:[{unitId:"demo-report-unit-1",unitName:"GR03",oldImei:"990000000000000",oldSerialNumber:"GR03-OLD",oldSimNumber:"01000000000",imei:"990000000000002",serialNumber:"GR03-NEW",simNumber:"01000000002",notes:"Scheduled tracking-device replacement."}]},
      {_id:"demo-report-1",reportNumber:"MTR-DEMO-0001",companyName:"Delta Transport · Demo",maintenanceDate:"2026-10-28",employeeName:"Nada",createdByName:"Nada · Demo Admin",items:[{unitId:"demo-report-unit-2",unitName:"DT17",oldImei:"990000000000010",oldSerialNumber:"DT17-OLD",oldSimNumber:"01000000010",imei:"990000000000012",serialNumber:"DT17-NEW",simNumber:"01000000012",notes:"Preventive replacement completed."}]},
    ],
  };
}
function demoPdf() {
  const stream="BT /F1 16 Tf 45 760 Td (DEMO ONLY - No backend report was generated.) Tj 0 -28 Td (Sample maintenance / installation report.) Tj ET";
  const objects=["<< /Type /Catalog /Pages 2 0 R >>","<< /Type /Pages /Kids [3 0 R] /Count 1 >>","<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>","<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`];
  let text="%PDF-1.4\n";const offsets=[0];objects.forEach((object,index)=>{offsets.push(text.length);text+=`${index+1} 0 obj\n${object}\nendobj\n`;});const start=text.length;
  text+=`xref\n0 6\n0000000000 65535 f \n${offsets.slice(1).map(offset=>String(offset).padStart(10,"0")+" 00000 n \n").join("")}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
  return URL.createObjectURL(new Blob([text],{type:"application/pdf"}));
}
// EDIT BY NADA: Original-page demos opt out of storage so reload/close restores the initial sample state.
export function createDemoClients({persist=true}:{persist?:boolean}={}) {
  let store=initialStore();
  if(persist&&typeof window!=="undefined")try{const saved=JSON.parse(sessionStorage.getItem(demoStorageKey)||"null");if(saved&&Array.isArray(saved.requests)&&Array.isArray(saved.installations)&&Array.isArray(saved.reports)&&Number.isFinite(saved.sequence))store=saved;}catch{/* EDIT BY NADA: Invalid or unavailable demo storage starts a fresh sample set; no network fallback. */}
  const save=()=>{if(!persist)return;try{sessionStorage.setItem(demoStorageKey,JSON.stringify(store));}catch{/* EDIT BY NADA: Storage is optional for temporary demo changes. */}};
  const pdfs=new Map<string,string>();const pdfUrl=(id:string)=>{if(!pdfs.has(id))pdfs.set(id,demoPdf());return pdfs.get(id)!;};
  const request=(id:string)=>{const row=store.requests.find(row=>row._id===id);if(!row)throw Error("Demo request not found.");return row;};
  const scopedUnits=(companyId:string)=>copy(units.filter(unit=>unit.companyId===companyId));
  const operations:OperationsClient={
    loadOperationsDashboard:async()=>{throw Error("Dashboard is outside this three-page demo.");},
    loadMaintenance:async()=>copy(store.requests),loadMaintenanceRequest:async id=>copy(request(id)),loadMaintenanceVehicles:async()=>copy(units.map(unit=>({_id:unit.id,unitName:unit.name}))),
    createMaintenance:async input=>{const row:MaintenanceRequest={_id:`demo-request-${++store.sequence}`,requestNumber:`DEMO-MR-${store.sequence}`,title:input.title,description:input.description,priority:input.priority,status:"pending",createdAt:new Date().toISOString(),vehicles:input.vehicleIds.map(id=>({unitId:id,unitName:units.find(unit=>unit.id===id)?.name||"DEMO Vehicle"})),replies:[]};store.requests.push(row);save();return{success:true};},
    updateMaintenance:async(id,action,body)=>{const row=request(id);if(action==="reply")row.replies=[...(row.replies||[]),{message:body?.message,createdAt:new Date().toISOString()}];if(action==="receive")row.status="received";if(action==="assign")row.assignedTo=body?.assignedTo;if(action==="resolve"){row.status="resolved";row.resolution=body?.resolution;}if(action==="close")row.status="closed";save();return{success:true};},
    loadCompanies:async()=>copy(companies),loadInstallationReports:async companyId=>copy(store.installations.filter(row=>!companyId||row.companyId===companyId)),loadInstallationUnits:async companyId=>scopedUnits(companyId),installationPdfUrl:pdfUrl,
    createInstallation:async form=>{const companyId=String(form.get("companyId")),company=companies.find(row=>row.id===companyId);store.installations.push({_id:`demo-installation-${++store.sequence}`,reportNumber:`DEMO-IR-${store.sequence}`,companyId,companyName:company?.name||"DEMO Company",installationDate:String(form.get("installationDate")),employeeName:String(form.get("employeeName")),jobTitle:String(form.get("jobTitle")),createdByName:"DEMO Reviewer",items:JSON.parse(String(form.get("items")))});save();return{success:true};},
  };
  const reports:ReportClient={
    // EDIT BY NADA: This is a local form-layout fixture, never a real session or an authorization response from /api/me.
    readUser:async()=>({role:"admin"}),loadCompanies:async()=>copy(reportCompanies),loadUnits:async companyId=>copy(reportUnits.filter(unit=>unit.companyId===companyId)),
    loadReports:async filters=>copy(store.reports.filter(row=>(!filters.companyId||row.companyName===reportCompanies.find(company=>company.id===filters.companyId)?.name)&&(!filters.from||String(row.maintenanceDate)>=filters.from)&&(!filters.to||String(row.maintenanceDate)<=filters.to))),
    createReport:async form=>{const companyId=String(form.get("companyId"));store.reports.push({_id:`demo-report-${++store.sequence}`,reportNumber:`MTR-DEMO-${String(store.sequence).padStart(4,"0")}`,companyName:reportCompanies.find(company=>company.id===companyId)?.name||"Demo company",maintenanceDate:String(form.get("maintenanceDate")),employeeName:String(form.get("employeeName")),createdByName:"Nada · Demo Admin",items:JSON.parse(String(form.get("items")))});save();return{success:true};},
    deleteReport:async id=>{store.reports=store.reports.filter(row=>row._id!==id);save();return{success:true};},pdfUrl,
  };
  return {operations,reports,dispose:()=>pdfs.forEach(url=>URL.revokeObjectURL(url))};
}
