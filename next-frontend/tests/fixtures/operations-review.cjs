// EDIT BY NADA: Explicitly isolated manager-review fixtures. Never imported by application code or used as an API fallback.
const sampleDate = '2026-11-11T09:00:00.000Z';
const clone = value => JSON.parse(JSON.stringify(value));
const companies = [{ _id:'demo-company-1', id:'demo-company-1', name:'Demo Logistics' },{ _id:'demo-company-2', id:'demo-company-2', name:'Demo Services' }];
const units = [
  { id:'demo-unit-1', name:'DEMO Truck 101', accountGroup:'Demo Logistics', isOffline:false, location:'Demo depot A', lastMessageTime:sampleDate, batteryVolts:12.6, deviceBatteryVolts:3.9, offlineDays:0 },
  { id:'demo-unit-2', name:'DEMO Van 204', accountGroup:'Demo Logistics', isOffline:true, location:'Demo depot B', lastMessageTime:sampleDate, batteryVolts:0, deviceBatteryVolts:3.6, offlineDays:2 },
  { id:'demo-unit-3', name:'DEMO Vehicle 305', accountGroup:'Demo Services', isOffline:false, location:'Demo service yard', lastMessageTime:sampleDate, batteryVolts:24.8, deviceBatteryVolts:4.1, offlineDays:0 },
];
function pdf() {
  const text='BT /F1 16 Tf 50 760 Td (DEMO ONLY - No backend report was generated.) Tj 0 -28 Td (Sample vehicles and devices for local manager review.) Tj ET';
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',`<< /Length ${Buffer.byteLength(text)} >>\nstream\n${text}\nendstream`];
  let document='%PDF-1.4\n'; const offsets=[0];
  objects.forEach((object,index)=>{offsets.push(Buffer.byteLength(document));document+=`${index+1} 0 obj\n${object}\nendobj\n`;});
  const start=Buffer.byteLength(document);
  document+=`xref\n0 6\n0000000000 65535 f \n${offsets.slice(1).map(offset=>String(offset).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
  return document;
}
function fields(request) {
  const data=request.postData||'';
  try{return JSON.parse(data);}catch{/* EDIT BY NADA: Only extract known textual multipart fields; images never leave this browser. */}
  const result={}; for(const name of ['companyId','maintenanceDate','installationDate','employeeName','jobTitle','items']){const match=data.match(new RegExp('name="'+name+'"\\r\\n\\r\\n([^]*?)\\r\\n--'));if(match)result[name]=match[1];}return result;
}
function createReviewFixture() {
  let sequence=3;
  const requests=[
    {_id:'demo-request-1',requestNumber:'DEMO-MR-001',title:'Tracking device loses power',description:'Demo only: inspect the power connection and replace the damaged cable.',priority:'high',status:'pending',vehicles:[{unitId:units[1].id,unitName:units[1].name}],createdAt:sampleDate,replies:[]},
    {_id:'demo-request-2',requestNumber:'DEMO-MR-002',title:'Scheduled device inspection',description:'Demo only: inspect the installed tracking device.',priority:'medium',status:'in_progress',vehicles:[{unitId:units[0].id,unitName:units[0].name}],createdAt:sampleDate,assignedTo:'demo-technician',replies:[{message:'Demo technician inspection is in progress.',createdAt:sampleDate}]},
    {_id:'demo-request-3',requestNumber:'DEMO-MR-003',title:'Antenna connection restored',description:'Demo only: antenna connection has been checked.',priority:'low',status:'resolved',vehicles:[{unitId:units[2].id,unitName:units[2].name}],createdAt:sampleDate,resolution:'Demo connection checked.',replies:[]},
  ];
  const installations=[{_id:'demo-installation-1',reportNumber:'DEMO-IR-001',companyId:companies[0].id,companyName:companies[0].name,installationDate:'2026-11-11',employeeName:'Demo Technician',jobTitle:'Installation Engineer',createdByName:'Demo Reviewer',items:[{unitId:units[0].id,unitName:units[0].name,imei:'DEMO-IMEI-101',serialNumber:'DEMO-SERIAL-101',simNumber:'DEMO-SIM-101',notes:'Demo tracking-device installation.'}]},{_id:'demo-installation-2',reportNumber:'DEMO-IR-002',companyId:companies[1].id,companyName:companies[1].name,installationDate:'2026-11-10',employeeName:'Demo Technician',jobTitle:'Installation Engineer',createdByName:'Demo Reviewer',items:[{unitId:units[2].id,unitName:units[2].name,imei:'DEMO-IMEI-305',serialNumber:'DEMO-SERIAL-305',simNumber:'DEMO-SIM-305',notes:'Demo completed inspection.'}]}];
  const reports=[{_id:'demo-report-1',reportNumber:'DEMO-MRP-001',companyId:companies[0].id,companyName:companies[0].name,maintenanceDate:'2026-11-11',employeeName:'Demo Technician',createdByName:'Demo Reviewer',items:[{unitId:units[1].id,unitName:units[1].name,oldImei:'DEMO-OLD-204',oldSerialNumber:'DEMO-OLD-SERIAL',oldSimNumber:'DEMO-OLD-SIM',imei:'DEMO-NEW-204',serialNumber:'DEMO-NEW-SERIAL',simNumber:'DEMO-NEW-SIM',notes:'Demo replacement after a power fault.'}]},{_id:'demo-report-2',reportNumber:'DEMO-MRP-002',companyId:companies[1].id,companyName:companies[1].name,maintenanceDate:'2026-11-10',employeeName:'Demo Technician',createdByName:'Demo Reviewer',items:[{unitId:units[2].id,unitName:units[2].name,oldImei:'DEMO-OLD-305',imei:'DEMO-NEW-305'}]}];
  const ok=value=>({status:200,value:{success:true,...clone(value)}});
  const denied=()=>({status:403,value:{success:false,error:'Isolated demo: this request is not enabled. No live request was sent.'}});
  return request=>{
    const url=new URL(request.url,'http://127.0.0.1:3001'),p=url.pathname,method=request.method||'GET';
    if(method==='GET'){
      if(p==='/api/me')return ok({user:{role:'admin',displayName:'DEMO Reviewer',permissions:{dashboard:true,units:true,maintenance:true,installations:true}}});
      if(p==='/api/dashboard')return ok({units,counters:{totalUnits:3,onlineUnits:2,offlineUnits:1,batteryZeroUnits:1}});
      if(p==='/api/maintenance/')return ok({requests});
      if(p==='/api/maintenance/vehicles')return ok({vehicles:units.map(unit=>({_id:unit.id,unitName:unit.name}))});
      if(p.startsWith('/api/maintenance/')){const row=requests.find(row=>p==='/api/maintenance/'+row._id);return row?ok({request:row}):denied();}
      if(p==='/api/installations/companies'||p==='/api/maintenance-reports/companies')return ok({companies});
      if(p==='/api/installations/units'||p==='/api/maintenance-reports/units'){const company=companies.find(company=>company.id===url.searchParams.get('companyId'));return ok({units:company?units.filter(unit=>unit.accountGroup===company.name):[]});}
      if(p==='/api/installations'||p==='/api/maintenance-reports'){
        const company=url.searchParams.get('companyId'),from=url.searchParams.get('from'),to=url.searchParams.get('to');
        const rows=(p==='/api/installations'?installations:reports).filter(row=>(!company||row.companyId===company)&&(!from||(row.maintenanceDate||row.installationDate)>=from)&&(!to||(row.maintenanceDate||row.installationDate)<=to));
        return ok({reports:rows});
      }
      if(/^\/api\/(installations|maintenance-reports)\/demo-[\w-]+\/pdf$/.test(p))return{status:200,raw:pdf(),type:'application/pdf',headers:url.searchParams.get('download')?[{name:'Content-Disposition',value:'attachment; filename="DEMO-report.pdf"'}]:[]};
      return denied();
    }
    const input=fields(request);
    if(method==='POST'&&p==='/api/maintenance/'){
      const row={_id:'demo-request-'+(++sequence),requestNumber:'DEMO-MR-'+sequence,title:input.title,description:input.description,priority:input.priority,status:'pending',createdAt:sampleDate,vehicles:(input.vehicleIds||[]).map(id=>({unitId:id,unitName:units.find(unit=>unit.id===id)?.name||'Demo vehicle'})),replies:[]};requests.push(row);return ok({request:row});
    }
    const action=p.match(/^\/api\/maintenance\/(demo-request-\d+)\/(reply|receive|assign|resolve|close)$/);
    if(action&&method===(action[2]==='reply'?'POST':'PATCH')){
      const row=requests.find(row=>row._id===action[1]);if(!row)return denied();
      if(action[2]==='reply')row.replies.push({message:input.message,createdAt:sampleDate});
      if(action[2]==='receive')row.status='received';if(action[2]==='assign')row.assignedTo=input.assignedTo;
      if(action[2]==='resolve'){row.status='resolved';row.resolution=input.resolution;}if(action[2]==='close')row.status='closed';return ok({request:row});
    }
    if(method==='POST'&&(p==='/api/installations'||p==='/api/maintenance-reports')){
      let items;try{items=JSON.parse(input.items||'[]');}catch{return denied();}
      const row={...input,_id:'demo-created-'+(++sequence),reportNumber:'DEMO-NEW-'+sequence,companyName:companies.find(c=>c.id===input.companyId)?.name||'Demo company',createdByName:'DEMO Reviewer',items};
      (p==='/api/installations'?installations:reports).push(row);return ok({report:row});
    }
    if(method==='DELETE'&&p.startsWith('/api/maintenance-reports/')){const index=reports.findIndex(row=>p==='/api/maintenance-reports/'+row._id);if(index<0)return denied();reports.splice(index,1);return ok({});}
    return denied();
  };
}
module.exports={createReviewFixture};
