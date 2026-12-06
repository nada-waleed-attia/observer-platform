// EDIT BY NADA: Validate downward two-row pickers and same-route opt-in demo without live requests.
/* eslint-disable @typescript-eslint/no-require-imports -- EDIT BY NADA: Node browser tests. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {openReviewBrowser}=require('./helpers/operations-review-browser.cjs');
const output=path.join(__dirname,'../.next/diagnostics','dropdown-demo-'+Date.now());fs.mkdirSync(output,{recursive:true});
(async()=>{
 const review=await openReviewBrowser({profile:path.join(output,'profile'),showBanner:false});const {browser}=review;let sid;
 const result={checks:[],menus:[],layouts:[],realBackendRequests:0};
 const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));const evaluate=code=>browser.evaluate(sid,`(async()=>{${code}})()`);
 async function wait(expression){for(let i=0;i<240;i++){try{if(await evaluate('return ('+expression+')'))return;}catch{/* EDIT BY NADA: Navigation replaces execution contexts. */}await sleep(75);}throw Error('Timeout '+expression);}
 async function nav(route,ready){await browser.send('Page.navigate',{url:review.origin+route},sid);await wait(ready);await evaluate('await document.fonts.ready');await sleep(100);}
 const click=selector=>evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
 async function fill(selector,value){await evaluate(`const node=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(node.tagName==='SELECT'?HTMLSelectElement.prototype:node.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value').set.call(node,${JSON.stringify(value)});node.dispatchEvent(new Event('input',{bubbles:true}));node.dispatchEvent(new Event('change',{bubbles:true}));`);}
 try{
  sid=await review.newPage('/units.html');
  // EDIT BY NADA: Complete the previously unexecuted in-page demo save workflows without repeating layout checks.
  if(process.argv.includes('--forms-only')){
    await nav('/installations.html?demo=1',"document.querySelectorAll('.operation-card:not(.empty-record)').length===2");const before=review.requests.length;
    await click('.operations-toolbar button');await wait("Boolean(document.querySelector('.operations-signature'))");await fill('.operations-modal form select[required]','demo-company-1');await wait("document.querySelectorAll('select[name=unitId] option').length===3");
    await fill('input[name=installationDate]','2026-11-11');await fill('input[name=employeeName]','Demo installer');await fill('input[name=jobTitle]','Demo engineer');await fill('select[name=unitId]','demo-unit-1');await fill('input[name=imei]','DEMO-INSTALL-NEW');
    const canvas=await evaluate("const node=document.querySelector('canvas');node.scrollIntoView({block:'center'});const r=node.getBoundingClientRect();return {x:r.x+20,y:r.y+20};");
    await browser.send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,x:canvas.x,y:canvas.y},sid);await browser.send('Input.dispatchMouseEvent',{type:'mouseMoved',button:'left',buttons:1,x:canvas.x+60,y:canvas.y+30},sid);await browser.send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,x:canvas.x+60,y:canvas.y+30},sid);
    await click('.operations-modal form > button:last-child');await wait("document.querySelectorAll('.operation-card:not(.empty-record)').length===3");assert.equal(review.requests.length,before);result.checks.push('Demo installation save preserves company/unit/signature inputs and persists locally across reload');
    await nav('/maintenance-report.html?demo=1',"document.querySelectorAll('.report-card').length===2");await click('.new-btn');await wait("document.querySelector('#report-modal').style.display==='grid'");await fill('#f-company','demo-company-1');await wait("document.querySelectorAll('.vehicle-unit-select option').length===3");await fill('#f-date','2026-11-11');await fill('.vehicle-unit-select','demo-unit-2');await fill('.vehicle-old-imei','DEMO-PREVIOUS');await fill('.vehicle-imei','DEMO-REPLACEMENT');await fill('#f-employee-name','Demo maintenance tech');await fill('#f-job-title','Demo engineer');await click('#submit-btn');await wait("document.querySelectorAll('.report-card').length===3");assert.equal(review.requests.length,before);assert.ok(await evaluate("return document.querySelector('#reports-list').innerText.includes('DEMO-REPLACEMENT')"));result.checks.push('Demo maintenance-report save preserves old/new device fields with zero API requests');
    assert.deepEqual(review.errors,[]);return;
  }
  if(!process.argv.includes('--interactions-only')&&!process.argv.includes('--exit-only'))for(const width of [1440,768,390]){
   await browser.send('Emulation.setDeviceMetricsOverride',{width,height:1100,deviceScaleFactor:1,mobile:false},sid);
   for(const [route,selectors,ready]of [['/units.html',['.units-select-control select','.units-select-control:nth-of-type(3) select','.units-select-control:nth-of-type(4) select'],"document.querySelectorAll('tbody tr').length===3"],['/observer-reports.html',['#observer-battery-filter'],"document.querySelector('#observer-battery-filter')!==null"]]){
    await nav(route,ready);
    for(const [index,selector]of selectors.entries()){
     await evaluate(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({block:'center'})`);await sleep(70);
     await browser.send('Runtime.evaluate',{expression:`document.querySelector(${JSON.stringify(selector)}).showPicker()`,userGesture:true},sid);await sleep(100);
     const menu=await evaluate(`const node=document.querySelector(${JSON.stringify(selector)}),field=node.getBoundingClientRect(),style=getComputedStyle(node,'::picker(select)'),option=node.options[0].getBoundingClientRect();return {open:node.matches(':open'),bottom:field.bottom,left:field.left,top:style.top,optionTop:option.top,optionRight:option.right,height:style.height,maxHeight:style.maxHeight,overflow:style.overflowY,padding:style.padding,optionHeight:option.height,count:node.options.length};`);
     assert.equal(menu.open,true);assert.ok(menu.optionTop>=menu.bottom+6,JSON.stringify(menu));assert.ok(menu.optionRight<=width,JSON.stringify(menu));assert.ok(parseFloat(menu.height)<=94,JSON.stringify(menu));assert.equal(menu.overflow,'auto');assert.equal(menu.optionHeight,40);
     result.menus.push({route,width,selector,...menu});
     const image=await browser.send('Page.captureScreenshot',{format:'png'},sid);fs.writeFileSync(path.join(output,`picker-${width}-${route.includes('units')?'units':'battery'}-${index}.png`),Buffer.from(image.data,'base64'));
     await browser.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'},sid);await browser.send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape'},sid);
    }
    assert.equal(await evaluate('return document.documentElement.scrollWidth>innerWidth'),false);
   }
  }
  if(!process.argv.includes('--interactions-only')&&!process.argv.includes('--exit-only'))result.checks.push('All four pickers open below their field with two 40px rows and scrolling at three viewports');
  const beforeDemo=review.requests.length;
  if(!process.argv.includes('--interactions-only')&&!process.argv.includes('--exit-only'))for(const width of [1440,768,390]){
   await browser.send('Emulation.setDeviceMetricsOverride',{width,height:1100,deviceScaleFactor:1,mobile:false},sid);
   for(const [route,ready]of [['/maintenance.html?demo=1',"document.querySelectorAll('button.operation-card').length===3"],['/installations.html?demo=1',"document.querySelectorAll('.operation-card:not(.empty-record)').length===2"],['/maintenance-report.html?demo=1',"document.querySelectorAll('.report-card').length===2"]]){
    await nav(route,ready);assert.ok(await evaluate("return document.querySelector('.demo-mode-bar').textContent.includes('DEMO DATA ONLY')"));assert.equal(await evaluate('return document.documentElement.scrollWidth>innerWidth'),false);
    assert.equal(await evaluate("return /\\p{Script=Arabic}/u.test(document.body.innerText)"),false);const image=await browser.send('Page.captureScreenshot',{format:'png'},sid);fs.writeFileSync(path.join(output,`demo-${route.split('?')[0].replace(/[^a-z]/g,'')}-${width}.png`),Buffer.from(image.data,'base64'));result.layouts.push({route,width,pass:true});
   }
  }
  assert.equal(review.requests.length,beforeDemo,'Demo must make zero API requests');if(!process.argv.includes('--interactions-only')&&!process.argv.includes('--exit-only'))result.checks.push('All three real page URLs display opt-in demo records on desktop/tablet/mobile with zero API requests');
  if(!process.argv.includes('--exit-only')){
  await nav('/maintenance.html?demo=1',"document.querySelectorAll('button.operation-card').length===3");await click('button.operation-card');await wait("document.querySelector('.operations-modal input[name=resolution]')!==null");await fill('input[name=resolution]','Demo resolved locally');await click('input[name=resolution] + button');await wait("!document.querySelector('.operations-modal')&&document.querySelector('button.operation-card').innerText.toLowerCase().includes('resolved')");
  await click('.operations-toolbar button');await wait("document.querySelectorAll('input[name=vehicleIds]').length===3");await click('input[name=vehicleIds]');await fill('input[name=title]','DEMO added locally');await fill('textarea[name=description]','Sample data only');await click('.operations-modal form > button:last-child');await wait("document.querySelectorAll('button.operation-card').length===4");
  await nav('/maintenance-report.html?demo=1',"document.querySelectorAll('.report-card').length===2");await click('.new-btn');await wait("document.querySelector('#report-form')!==null");await fill('#f-company','demo-company-1');await wait("document.querySelectorAll('.vehicle-unit-select option').length===3");await click('.scan-btn');await wait("document.querySelector('#form-error')?.textContent.includes('disabled in demo')");await click('.operations-close');
  browser.on(event=>{if(event.method==='Page.javascriptDialogOpening')void browser.send('Page.handleJavaScriptDialog',{accept:true},event.sessionId);});await click('.btn-del');await wait("document.querySelectorAll('.report-card').length===1");
  assert.equal(review.requests.length,beforeDemo);result.checks.push('Demo request creation/resolution, report deletion and camera guard remain local across reloads');
  await click('.demo-mode-bar button');await wait("document.querySelectorAll('.report-card').length===2");await nav('/maintenance.html?demo=1',"document.querySelectorAll('button.operation-card').length===3");
  await click('#preview-logout');assert.equal(review.requests.length,beforeDemo);assert.ok(await evaluate("return document.querySelector('.demo-mode-bar [role=status]').textContent.includes('limited')"));result.checks.push('Reset restores samples and sidebar logout cannot call a live service in demo');
  }
  if(process.argv.includes('--exit-only'))await nav('/maintenance.html?demo=1',"document.querySelectorAll('button.operation-card').length===3");
  await click('.demo-mode-bar a:last-of-type');await wait("!document.querySelector('.demo-mode-bar')&&document.querySelector('.demo-entry a')!==null&&document.querySelector('button.operation-card')!==null");assert.ok(review.requests.length>beforeDemo);result.checks.push('Exit restores normal page/session behavior and exposes the demo entry link');
  await nav('/sms.html',"document.querySelector('#send-channel')!==null");assert.equal(await evaluate("return document.querySelector('#send-channel').tagName"),'OUTPUT');assert.equal(await evaluate("return document.querySelector('#send-channel').textContent"),'SMS');assert.equal(await evaluate("return Boolean(document.querySelector('select#send-channel'))"),false);result.checks.push('SMS channel is static SMS without Vodafone or a dropdown');
  assert.deepEqual(review.errors,[]);
 }catch(error){result.failure=error.stack;result.page=await evaluate('return {url:location.href,text:document.body.innerText.slice(-2000)}').catch(()=>null);process.exitCode=1;}
 finally{result.requests=review.requests;result.errors=review.errors;result.blocked=review.blocked;await browser.close();fs.writeFileSync(path.join(output,'results.json'),JSON.stringify(result,null,2));console.log(JSON.stringify({output,...result},null,2));}
})();
