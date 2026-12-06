// EDIT BY NADA: All-route empty/loading/error/data/permission coverage. Every API/CDN is intercepted before transport.
/* eslint-disable @typescript-eslint/no-require-imports */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {BrowserPipe}=require('./helpers/sms-cdp-pipe.cjs');
const origin='http://127.0.0.1:3001',output=path.resolve(__dirname,'../.next/diagnostics',`empty-ui-${Date.now()}`);
fs.mkdirSync(output,{recursive:true});const browser=new BrowserPipe(path.join(output,'profile'));
const result={output,cases:[],interactions:[],requests:[],errors:[],external:[]};
let sid,mode='empty',user={role:'admin',displayName:'Fixture admin',permissions:{}},pending=[];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const routes=[['/','Observer Reports','reports'],['/observer-reports.html','Observer Reports','reports'],['/dashboard','Dashboard','dashboard'],['/index.html','Dashboard','dashboard'],['/units.html','All Units','units'],['/offline-units.html','Offline Units','offline'],['/battery.html','Battery','battery'],['/sensor-overview.html','Sensor Overview','sensors'],['/maintenance.html','Maintenance Requests','maintenance'],['/installations.html','Installations','installations'],['/maintenance-report.html','Maintenance Reports','maintenance-report'],['/sms.html','SMS / WhatsApp','sms'],['/unit.html?id=fixture-7','Unit Detail','unit'],['/login.html','Login','login'],['/wialon-callback.html','Wialon sign-in','callback']];
const unit={id:'fixture-7',name:'Fixture vehicle',accountGroup:'Fixture fleet',isOffline:true,status:'offline',lastMessageTime:'Fixture timestamp',offlineDays:2,location:'Fixture location',batteryVolts:0,deviceBatteryVolts:3.7,hasMileage:true,hasFuel:true,deviceType:'STCAN',mobileNumber:'201000000000'};
const error=(status=500)=>({status,value:{success:false,error:'Fixture service unavailable'}});
function fixture(request){
 const p=new URL(request.url).pathname,data=mode==='data';
 if(p==='/api/me')return mode==='session-error'?error(404):{value:{success:true,user}};
 if(mode==='error')return error();
 if(p==='/api/dashboard')return{value:{success:true,units:data?[unit]:[],counters:{totalUnits:data?1:0,onlineUnits:0,offlineUnits:data?1:0}}};
 if(p.startsWith('/api/units/'))return mode==='unit-blank'?{value:{success:true,unit:{}}}:data?{value:{success:true,unit}}:{value:{success:false,error:'No unit data available.'}};
 if(p==='/api/maintenance/vehicles')return{value:{success:true,vehicles:[]}};
 if(p==='/api/maintenance/')return{value:{success:true,requests:data?[{_id:'fixture-request',requestNumber:'MR-1',title:'Fixture maintenance',status:'pending',vehicles:[],priority:'medium'}]:[]}};
 if(p==='/api/maintenance/fixture-request')return{value:{success:true,request:{_id:'fixture-request',title:'Fixture maintenance',status:'pending',vehicles:[],priority:'medium'}}};
 if(p==='/api/installations/companies'||p==='/api/maintenance-reports/companies')return{value:{success:true,companies:[]}};
 if(p==='/api/installations')return{value:{success:true,reports:data?[{_id:'fixture-installation',reportNumber:'IR-1',companyName:'Fixture company',items:[]}]:[]}};
 if(p==='/api/maintenance-reports')return{value:{success:true,reports:data?[{_id:'fixture-report',reportNumber:'MR-2',companyName:'Fixture company',items:[{unitName:'Fixture vehicle',imei:'FIXTURE-IMEI'}]}]:[]}};
 if(p==='/api/sms/units')return{value:{success:true,integrationAvailable:true,units:data?[unit]:[]}};
 if(p==='/api/contacts/groups')return{value:{success:true,groups:[]}};
 if(p==='/api/contacts')return{value:{success:true,contacts:[]}};
 if(p==='/api/sms/report')return{value:{success:true,total:0,totalSent:0,totalFailed:0,logs:[],perNumber:[]}};
 if(p==='/api/sms/quota-settings')return{value:{success:true,settings:{totalContracted:0,renewalDay:11}}};
 if(p==='/api/sms/status')return{value:{success:true,sentToday:0,usedThisCycle:0,remainingThisCycle:0,totalContracted:0,cycle:{start:'2026-11-01',end:'2026-12-01',renewalDay:11},lastMessage:null}};
 if(p==='/api/server-ip')return{value:{success:true,outboundIp:'192.0.2.10'}};
 if(p.startsWith('/api/reports/view'))return{raw:'<table><thead><tr><th>Unit Name</th><th>Status</th></tr></thead><tbody>'+(data?'<tr><td>Fixture vehicle</td><td>offline</td></tr>':'')+'</tbody></table>',type:'text/html'};
 if(p.startsWith('/api/reports/export'))return{raw:'fixture export',type:'application/pdf'};
 if(p==='/api/login'||p==='/api/login/wialon-token')return mode==='callback-success'?{value:{success:true}}:error(401);
 if(p==='/api/wialon-oauth-url')return{status:400,value:{success:false,error:'Fixture OAuth unavailable'}};
 throw Error('Unexpected API contract '+request.method+' '+p);
}
browser.on(event=>{
 if(event.method==='Runtime.exceptionThrown')result.errors.push(event.params.exceptionDetails.text);
 if(event.method==='Page.javascriptDialogOpening')void browser.send('Page.handleJavaScriptDialog',{accept:false},event.sessionId);
 if(event.method!=='Fetch.requestPaused')return;
 void(async()=>{
  const{request,requestId}=event.params,u=new URL(request.url),send=(method,params)=>browser.send(method,{requestId,...params},event.sessionId);
  if(u.origin!==origin){if(request.url==='https://cdnjs.cloudflare.com/ajax/libs/html5-qrcode/2.3.8/html5-qrcode.min.js'){await send('Fetch.fulfillRequest',{responseCode:200,body:Buffer.from('/* EDIT BY NADA: isolated scanner fixture */').toString('base64')});return;}if(['blob:','data:','about:'].includes(u.protocol)){await send('Fetch.continueRequest',{});return;}result.external.push(u.origin);await send('Fetch.failRequest',{errorReason:'BlockedByClient'});return;}
  if(!u.pathname.startsWith('/api/')){await send('Fetch.continueRequest',{});return;}
  result.requests.push({path:u.pathname,method:request.method,mode});
  if(request.method!=='GET'&&!['/api/login','/api/login/wialon-token'].includes(u.pathname))throw Error('Unexpected mutation '+u.pathname);
  if(mode==='loading')await new Promise(resolve=>pending.push(resolve));
  const r=fixture(request);await send('Fetch.fulfillRequest',{responseCode:r.status||200,responseHeaders:[{name:'Content-Type',value:r.type||'application/json'}],body:Buffer.from(r.raw||JSON.stringify(r.value)).toString('base64')});
 })().catch(e=>{if(!/Invalid InterceptionId|Invalid interceptionId|No resource with given identifier|Session closed/.test(e.message))result.errors.push(e.message);});
});
const evaluate=code=>browser.evaluate(sid,`(async()=>{${code}})()`);
async function wait(expression){for(let i=0;i<180;i++){try{if(await evaluate('return ('+expression+');'))return;}catch(e){if(!/navigated|context|Cannot read properties of null/.test(e.message))throw e;}await sleep(70);}throw Error('Timeout '+expression);}
async function navigate(route,title){await browser.send('Page.navigate',{url:origin+route},sid);await wait(`document.querySelector('h1')?.textContent===${JSON.stringify(title)}`);await sleep(140);}
async function click(selector){await evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);await sleep(100);}
const visible=selector=>`Array.from(document.querySelectorAll(${JSON.stringify(selector)})).some(n=>n.getBoundingClientRect().width>0&&n.getBoundingClientRect().height>0)`;
async function layout(route,kind,width,state){
 await browser.send('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:false},sid);await evaluate('await document.fonts.ready');await sleep(70);
 assert.equal(await evaluate('return document.documentElement.scrollWidth>innerWidth'),false,route+' overflow '+width);
 assert.equal(await evaluate('return /\\p{Script=Arabic}/u.test(document.body.innerText)'),false,route+' English UI');
 assert.equal(await evaluate('return getComputedStyle(document.querySelector("main")).direction'),'ltr');
 if(!['login','callback'].includes(kind))assert.ok(await evaluate('return '+visible('#preview-sidebar')),route+' sidebar');
 assert.ok(await evaluate('return '+visible('.operations-hero')),route+' shared header');
 if(state==='empty'){const image=await browser.send('Page.captureScreenshot',{format:'png',fromSurface:true},sid);fs.writeFileSync(path.join(output,route.replace(/[^a-z0-9]+/gi,'_')+'-'+width+'.png'),Buffer.from(image.data,'base64'));}
 result.cases.push({route,state,width,pass:true});
}
async function structure(kind,state){
 const checks={dashboard:['.operations-stats','.operations-panel','.operations-shortcuts'],units:['.units-overview','.units-controls','.fleet-directory','table thead'],offline:['.operational-controls','table thead'],battery:['.operational-controls','table thead'],sensors:['.operational-controls','table thead'],maintenance:['.operations-toolbar','.empty-record'],installations:['.operations-toolbar','.empty-record'],'maintenance-report':['.filters','.maintenance-report-empty-structure','table thead'],sms:['.tabs','#panel-send','textarea','#send-channel'],unit:['#content','.grid','.field-card'],reports:['.cards','.featured','.observer-battery-filter'],login:['#login-form','#username','#password','#submit-btn','#passkey-btn'],callback:['.box','#status','.connection','#error','#retry']};
 for(const selector of checks[kind]){if(state==='data'&&['.empty-record','.maintenance-report-empty-structure'].includes(selector))continue;assert.ok(await evaluate('return '+visible(selector)),kind+' visible '+selector+' '+state);}
 if(kind==='unit')assert.equal(await evaluate('return document.querySelectorAll(".field-card").length'),9);
 if(kind==='dashboard')assert.equal(await evaluate('return document.querySelectorAll(".operations-stats article").length'),5);
 if(!['login','callback'].includes(kind))assert.equal(await evaluate('return Boolean(document.querySelector("dialog[open],.operations-modal[style*=grid]"))'),false,'Modals never open automatically');
 if(kind==='sms'){
  for(const tab of ['contacts','report','quota']){if(!await evaluate(`return Boolean(document.querySelector('[data-tab=${tab}]'))`))continue;await click(`[data-tab=${tab}]`);assert.ok(await evaluate('return '+visible('#panel-'+tab)),state+' SMS '+tab);if(tab==='quota'){assert.ok(await evaluate('return '+visible('.gauge')));assert.ok(await evaluate('return '+visible('.gauge-label')));}else assert.ok(await evaluate('return '+visible('#panel-'+tab+' table thead')));}
  if(['error','loading','session-error'].includes(state))assert.equal(await evaluate('return document.querySelector("#quota-pct")?.textContent'),'—');
  await click('[data-tab=send]');
 }
}
(async()=>{try{
 const{targetId}=await browser.send('Target.createTarget',{url:'about:blank'});({sessionId:sid}=await browser.send('Target.attachToTarget',{targetId,flatten:true}));for(const domain of ['Page','Runtime','Network'])await browser.send(domain+'.enable',{},sid);await browser.send('Network.setBypassServiceWorker',{bypass:true},sid);await browser.send('Fetch.enable',{patterns:[{urlPattern:'*'}]},sid);
 await browser.send('Page.addScriptToEvaluateOnNewDocument',{source:'window.__opened=[];window.open=(url)=>{window.__opened.push(String(url));return null;};'},sid);
 if(!process.argv.includes('--remaining-only')){
 for(const state of ['empty','error','loading','data','session-error'])for(const[route,title,kind]of routes){
  mode=state;await navigate(route,state==='session-error'&&kind==='unit'?'Login':title);await sleep(state==='loading'?100:350);
  if(state==='session-error'&&kind==='unit'){assert.equal(await evaluate('return location.pathname'),'/login.html');result.interactions.push('Unit session rejection preserves login redirect');continue;}
  await structure(kind,state);for(const width of [1440,768,390])await layout(route,kind,width,state);
  if(state==='loading'){mode='empty';for(const release of pending.splice(0))release();await sleep(250);}
  console.log('PASS '+state+' '+route);
 }
 mode='empty';
 for(const[route,title,selector,form]of [['/maintenance.html','Maintenance Requests','.operations-toolbar button','.operations-modal form'],['/installations.html','Installations','.operations-toolbar button','.operations-modal form'],['/maintenance-report.html','Maintenance Reports','.new-btn','#report-form']]){await navigate(route,title);await sleep(350);await click(selector);await wait(visible(form));assert.ok(await evaluate('return '+visible(form+' input')));if(route==='/maintenance.html')assert.ok(await evaluate('return '+visible('fieldset')));await click('.operations-close');result.interactions.push(route+' empty form opens/closes without mutation');}
 await navigate('/observer-reports.html','Observer Reports');await sleep(300);await click('.btn-view');await wait('Boolean(document.querySelector("dialog[open] table thead"))');await click('#report-back');result.interactions.push('Empty report viewer preserves headers and filters');
 mode='error';await click('.btn-view');await wait('Boolean(document.querySelector("dialog[open] [role=alert]"))');assert.ok(await evaluate('return '+visible('dialog table thead')));await click('#report-back');result.interactions.push('Failed report viewer preserves table headers');
 mode='empty';user={role:'customer',displayName:'Fixture denied',permissions:{}};
 for(const[route,title]of routes.filter(r=>!['unit','login','callback'].includes(r[2]))){const before=result.requests.length;await navigate(route,title);await sleep(200);assert.equal(result.requests.slice(before).some(r=>r.method!=='GET'),false);if(!route.includes('maintenance-report'))assert.equal(result.requests.slice(before).some(r=>r.path!=='/api/me'),false,'No unauthorized reads '+route);}
 result.interactions.push('Denied permissions never perform protected reads or writes');
 }
 // EDIT BY NADA: Remaining checks can run independently without repeating the completed 222-case viewport matrix.
 user={role:'admin',displayName:'Fixture admin',permissions:{}};mode='empty';
 let remainingCase=0;const startCase=Number(process.argv.find(value=>value.startsWith('--start-case='))?.split('=')[1]||1);
 const check=async(name,run)=>{if(++remainingCase<startCase)return;await run();result.interactions.push(name);console.log('PASS '+name);};
 await check('Missing unit ID preserves nine unknown fields and disables export',async()=>{
  const before=result.requests.length;await navigate('/unit.html','Unit Detail');await wait("document.querySelector('#error-box')?.textContent.includes('No unit id')");
  assert.equal(result.requests.slice(before).some(r=>r.path.startsWith('/api/units/')),false);assert.equal(await evaluate("return document.querySelector('.excel-btn').disabled"),true);
  for(const width of [1440,768,390])await layout('/unit.html','unit',width,'remaining');
 });
 await check('Blank unit response never invents status, battery voltage or sensor availability',async()=>{
  mode='unit-blank';await navigate('/unit.html?id=fixture-7','Unit Detail');await wait("document.querySelector('#loading').style.display==='none'");
  for(const selector of ['#u-name','#u-account','#u-status-badge','#u-battery','#u-devbattery','#u-mileage','#u-fuel'])assert.equal(await evaluate(`return document.querySelector('${selector}').textContent`),'—');
 });
 await check('Unit permission refusal preserves the Dashboard redirect without a unit request',async()=>{
  user={role:'customer',displayName:'Fixture denied',permissions:{}};mode='empty';const before=result.requests.length;
  await browser.send('Page.navigate',{url:origin+'/unit.html?id=fixture-7'},sid);await wait("location.pathname==='/index.html'");assert.equal(result.requests.slice(before).some(r=>r.path.startsWith('/api/units/')),false);
  user={role:'admin',displayName:'Fixture admin',permissions:{}};
 });
 await check('All creation modals preserve empty lookup fields at desktop/tablet/mobile sizes',async()=>{
  for(const[route,title,trigger]of [['/maintenance.html','Maintenance Requests','.operations-toolbar button'],['/installations.html','Installations','.operations-toolbar button'],['/maintenance-report.html','Maintenance Reports','.new-btn']]){
   mode='empty';await navigate(route,title);await sleep(200);await click(trigger);await wait(visible('.operations-modal form'));
   for(const width of [1440,768,390]){await layout(route,title,width,'remaining');assert.equal(await evaluate("const n=document.querySelector('.operations-modal>form,.operations-modal .modal-content');return n.scrollWidth>n.clientWidth"),false,route+' modal overflow');}
   if(route==='/maintenance.html')await wait("document.querySelector('fieldset').textContent.includes('No vehicles available.')");
   if(route==='/installations.html')assert.ok(await evaluate('return '+visible('canvas')));
   if(route==='/maintenance-report.html')for(const selector of ['.device-col.old','.device-col.new','.vehicle-photos','.scan-btn','.add-vehicle-btn'])assert.ok(await evaluate('return '+visible(selector)));
   await click('.operations-close');
  }
 });
 await check('Failed maintenance lookup preserves its fieldset and form',async()=>{
  mode='error';await navigate('/maintenance.html','Maintenance Requests');await click('.operations-toolbar button');await wait("Boolean(document.querySelector('.operations-modal .operations-form-error'))");assert.ok(await evaluate('return '+visible('.operations-modal fieldset')));await click('.operations-close');
 });
 await check('Settled data failures show unknown statistics and an unavailable IP rather than fake zeros',async()=>{
  mode='error';await navigate('/dashboard','Dashboard');await wait("Boolean(document.querySelector('.operations-feedback'))");assert.equal(await evaluate("return document.querySelector('.operations-panel').textContent.includes('Loading dashboard')"),false);
  assert.equal(await evaluate("return Array.from(document.querySelectorAll('.operations-stats strong')).every(n=>n.textContent==='—')"),true);
  await navigate('/sms.html','SMS / WhatsApp');await wait("!document.querySelector('.workspace-readonly').disabled");await click('[data-tab=quota]');await wait("document.querySelector('#server-ip')?.textContent==='Unavailable'");assert.equal(await evaluate("return document.querySelector('#quota-pct').textContent"),'—');
 });
 await check('Unverified SMS access keeps readonly tabs and forms without any protected requests',async()=>{
  mode='session-error';const before=result.requests.length;await navigate('/sms.html','SMS / WhatsApp');await wait("Boolean(document.querySelector('[role=alert]'))");
  assert.notEqual(await evaluate("return document.querySelector('.sms-transfer').dataset.state"),'connected');
  for(const tab of ['contacts','report','quota']){await click(`[data-tab=${tab}]`);assert.ok(await evaluate('return '+visible('#panel-'+tab)));}
  assert.equal(result.requests.slice(before).some(r=>r.path!=='/api/me'),false);assert.equal(await evaluate("return document.querySelector('.send-btn').matches(':disabled')"),true);
 });
 await check('Credentials and OAuth initiation failures retain the public form without real authentication',async()=>{
  mode='empty';await navigate('/login.html','Login');await evaluate("document.querySelector('#username').value='fixture-user';document.querySelector('#password').value='fixture-password-only';document.querySelector('#login-form').requestSubmit();");await wait("document.querySelector('#error-msg').style.display==='block'&&!document.querySelector('#submit-btn').disabled");
  for(const width of [1440,768,390])await layout('/login.html','login',width,'remaining');
  await click('#passkey-btn');await wait("document.querySelector('#error-msg').textContent.includes('Fixture OAuth unavailable')");assert.equal(await evaluate('return location.pathname'),'/login.html');
 });
 await check('Mock callback token failure and success retain the exact exchange and redirect workflow',async()=>{
  const before=result.requests.length;await navigate('/wialon-callback.html#access_token=fixture-token-only','Wialon sign-in');await wait("document.querySelector('#error').style.display==='block'");assert.equal(result.requests.slice(before).filter(r=>r.path==='/api/login/wialon-token').length,1);
  // EDIT BY NADA: Leave the failed callback before retrying; a same-fragment navigation intentionally does not remount its one-shot exchange.
  mode='callback-success';await navigate('/login.html','Login');await browser.send('Page.navigate',{url:origin+'/wialon-callback.html#access_token=fixture-token-only'},sid);await wait("location.pathname==='/index.html'");
 });
 await check('Shared header and sidebar navigation remain usable after schema-preserving changes',async()=>{
  mode='empty';await navigate('/observer-reports.html','Observer Reports');assert.equal(await evaluate("return document.querySelector('.operations-hero a').getAttribute('href')"),'/index.html');
  await click('.operations-hero a');await wait("location.pathname==='/index.html'");await wait("Boolean(document.querySelector('.operations-stats'))");await evaluate("Array.from(document.querySelectorAll('.sidebar-page-link')).find(n=>n.textContent.trim()==='SMS / WhatsApp').click()");await wait("location.pathname==='/sms.html'");
  await layout('/sms.html','sms',390,'remaining');await click('#mobile-menu-toggle');assert.equal(await evaluate("return document.querySelector('#mobile-menu-toggle').getAttribute('aria-expanded')"),'true');await click('#mobile-menu-toggle');
 });
 await check('Empty sensor viewer keeps device/account selectors, table and disabled downloads',async()=>{
  mode='empty';await navigate('/observer-reports.html','Observer Reports');await wait("!document.querySelector('.btn-sensor-view').disabled");await click('.btn-sensor-view');await wait("Boolean(document.querySelector('dialog[open] table thead'))");
  for(const selector of ['select[name=devices]','select[name=accounts]','.report-table-scroll','[data-report-download=xlsx]','[data-report-download=pdf]'])assert.ok(await evaluate('return '+visible(selector)));
  for(const width of [1440,768,390])await layout('/observer-reports.html','reports',width,'remaining');await click('#report-back');
 });
 await check('Populated maintenance and installation detail dialogs retain all fields and action forms',async()=>{
  mode='data';await navigate('/maintenance.html','Maintenance Requests');await wait("Boolean(document.querySelector('button.operation-card'))");await click('button.operation-card');await wait("Boolean(document.querySelector('.operations-modal'))");
  for(const selector of ['input[name=message]','input[name=assignedTo]','input[name=resolution]','.operation-card-actions'])assert.ok(await evaluate('return '+visible(selector)));
  for(const width of [1440,768,390])await layout('/maintenance.html','maintenance',width,'remaining');await click('.operations-close');
  // EDIT BY NADA: Structural cards intentionally exist before data; click only the loaded record, never the disabled empty outline.
  await navigate('/installations.html','Installations');await wait("Boolean(document.querySelector('.operation-card:not(.empty-record)'))");await click('.operation-card:not(.empty-record)');await wait("Boolean(document.querySelector('.operations-modal'))");assert.equal(await evaluate("return document.querySelector('.operations-modal').textContent.includes('No vehicle details available.')"),true);
  for(const width of [1440,768,390])await layout('/installations.html','installations',width,'remaining');await click('.operations-close');
 });
 await check('An unsubmitted message retains a visible neutral results region, never fabricated success',async()=>{
  mode='empty';await navigate('/sms.html','SMS / WhatsApp');await wait("!document.querySelector('.workspace-readonly').disabled");assert.ok(await evaluate('return '+visible('#send-result')));assert.equal(await evaluate("return document.querySelector('#send-result').textContent.includes('No send attempted.')"),true);
  assert.equal(await evaluate("return Boolean(document.querySelector('#send-result .result-ok'))"),false);
  for(const width of [1440,768,390])await layout('/sms.html','sms',width,'remaining');
 });
 assert.deepEqual(result.errors,[]);assert.deepEqual(result.external,[]);result.realBackendRequests=0;result.realExternalRequests=0;result.realMessagesSent=0;
 }catch(e){result.failure=e.stack;process.exitCode=1;result.page=await evaluate('return {route:location.pathname,text:document.body.innerText.slice(0,1000)}').catch(()=>null);}finally{mode='empty';for(const release of pending.splice(0))release();await browser.close();fs.writeFileSync(path.join(output,'results.json'),JSON.stringify(result,null,2));console.log(JSON.stringify({output,cases:result.cases.length,interactions:result.interactions,errors:result.errors,external:result.external,failure:result.failure,page:result.page},null,2));}})();
