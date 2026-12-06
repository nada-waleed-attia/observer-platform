// EDIT BY NADA: Offline contract checks for the explicit review fixtures, not production integration.
/* eslint-disable @typescript-eslint/no-require-imports -- EDIT BY NADA: Node tests. */
const {test}=require('node:test');const assert=require('node:assert/strict');
const {createReviewFixture}=require('./fixtures/operations-review.cjs');
const request=(fixture,path,method='GET',body)=>fixture({url:'http://127.0.0.1:3001'+path,method,postData:body&&JSON.stringify(body)});
test('review supplies labeled sample records for all three requested workspaces',()=>{
  const fixture=createReviewFixture();
  for(const [path,key]of [['/api/maintenance/','requests'],['/api/installations','reports'],['/api/maintenance-reports','reports']]){
    const result=request(fixture,path);assert.equal(result.status,200);assert.ok(result.value[key].length>=2);assert.ok(result.value[key].every(row=>row._id.startsWith('demo-')&&row.reportNumber?.startsWith('DEMO-')||row.requestNumber?.startsWith('DEMO-')));
  }
});
test('companies, vehicles and dashboard use the existing frontend response shapes',()=>{
  const fixture=createReviewFixture();assert.equal(request(fixture,'/api/dashboard').value.counters.totalUnits,3);
  assert.equal(request(fixture,'/api/maintenance/vehicles').value.vehicles.length,3);
  for(const base of ['installations','maintenance-reports']){
    assert.equal(request(fixture,`/api/${base}/companies`).value.companies.length,2);assert.equal(request(fixture,`/api/${base}/units?companyId=demo-company-1`).value.units.length,2);
  }
});
test('review filters honor company and maintenance date selection',()=>{
  const fixture=createReviewFixture();assert.equal(request(fixture,'/api/maintenance-reports?companyId=demo-company-2').value.reports.length,1);
  assert.equal(request(fixture,'/api/maintenance-reports?from=2026-11-11&to=2026-11-11').value.reports.length,1);
  assert.equal(request(fixture,'/api/installations?companyId=unknown').value.reports.length,0);
});
test('sample maintenance mutations persist only in the current fixture instance',()=>{
  const fixture=createReviewFixture();request(fixture,'/api/maintenance/demo-request-1/receive','PATCH');
  request(fixture,'/api/maintenance/demo-request-1/reply','POST',{message:'Demo reply'});
  request(fixture,'/api/maintenance/demo-request-1/assign','PATCH',{assignedTo:'demo-user'});
  request(fixture,'/api/maintenance/demo-request-1/resolve','PATCH',{resolution:'Demo resolution'});
  const row=request(fixture,'/api/maintenance/demo-request-1').value.request;assert.equal(row.status,'resolved');assert.equal(row.replies[0].message,'Demo reply');assert.equal(row.assignedTo,'demo-user');
  assert.equal(request(createReviewFixture(),'/api/maintenance/demo-request-1').value.request.status,'pending');
});
test('sample creation and deletion do not change another review instance',()=>{
  const fixture=createReviewFixture();request(fixture,'/api/maintenance/','POST',{vehicleIds:['demo-unit-1'],title:'Demo new request',description:'Demo description',priority:'low'});
  assert.equal(request(fixture,'/api/maintenance/').value.requests.length,4);
  request(fixture,'/api/maintenance-reports/demo-report-1','DELETE');assert.equal(request(fixture,'/api/maintenance-reports').value.reports.length,1);
  assert.equal(request(createReviewFixture(),'/api/maintenance-reports').value.reports.length,2);
});
test('sample multipart fields preserve item keys without uploading files',()=>{
  const fixture=createReviewFixture(),items=[{unitName:'Demo added vehicle',imei:'DEMO-NEW',oldImei:'DEMO-OLD'}];
  const postData=Object.entries({companyId:'demo-company-1',maintenanceDate:'2026-11-11',employeeName:'Demo',jobTitle:'Demo',items:JSON.stringify(items)}).map(([name,value])=>`--demo-boundary\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`).join('')+'--demo-boundary--\r\n';
  const result=fixture({url:'http://127.0.0.1:3001/api/maintenance-reports',method:'POST',postData});assert.deepEqual(result.value.report.items,items);assert.equal(result.value.report.companyName,'Demo Logistics');
});
test('PDF fixture declares that it is not a backend-generated report',()=>{
  const fixture=createReviewFixture(),result=request(fixture,'/api/maintenance-reports/demo-report-1/pdf?download=1');assert.equal(result.type,'application/pdf');assert.match(result.raw,/^%PDF-/);assert.match(result.raw,/DEMO ONLY/);assert.match(result.headers[0].value,/DEMO-report.pdf/);
});
test('unknown endpoints, live-message actions and wrong methods always fail closed',()=>{
  const fixture=createReviewFixture();for(const [path,method]of [['/api/sms/send','POST'],['/api/whatsapp/send','POST'],['/api/login','POST'],['/api/wialon-oauth-url','GET'],['/api/unknown','GET'],['/api/maintenance/demo-request-1/resolve','GET'],['/api/maintenance/demo-request-1/receive','POST']])assert.equal(request(fixture,path,method).status,403);
});
