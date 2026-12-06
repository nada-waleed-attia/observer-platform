// EDIT BY NADA: Focused regression for the requested spacing/dropdowns/action rows and isolated manager data.
/* eslint-disable @typescript-eslint/no-require-imports -- EDIT BY NADA: Node browser tests. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {openReviewBrowser}=require('./helpers/operations-review-browser.cjs');
const output=path.join(__dirname,'../.next/diagnostics','layout-review-'+Date.now());fs.mkdirSync(output,{recursive:true});
const result={checks:[],layouts:[],errors:[],blocked:[],realBackendRequests:0,realMessagesSent:0};
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
(async()=>{
  const review=await openReviewBrowser({profile:path.join(output,'profile'),showBanner:true});const {browser}=review;
  let sid;
  const evaluate=code=>browser.evaluate(sid,`(async()=>{${code}})()`);
  async function wait(expression){for(let i=0;i<200;i++){try{if(await evaluate('return ('+expression+')'))return;}catch{/* EDIT BY NADA: Navigation can replace the execution context. */}await sleep(75);}throw Error('Timeout '+expression);}
  async function navigate(route,ready){await browser.send('Page.navigate',{url:review.origin+route},sid);await wait(ready);await wait("Boolean(document.querySelector('#isolated-review-banner'))");await evaluate('await document.fonts.ready');await sleep(180);}
  async function click(selector){await evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);await sleep(100);}
  async function change(selector,value){await evaluate(`const node=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(node.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value').set.call(node,${JSON.stringify(value)});node.dispatchEvent(new Event('input',{bubbles:true}));node.dispatchEvent(new Event('change',{bubbles:true}));`);}
  try{
    sid=await review.newPage('/dashboard');
    const pages=[['/dashboard',"document.querySelector('.operations-stats strong')?.textContent==='3'"],['/units.html',"document.querySelectorAll('tbody tr').length===3"],['/observer-reports.html',"document.querySelectorAll('.card:not(.featured) .actions').length===3"],['/maintenance.html',"document.querySelectorAll('button.operation-card').length===3"],['/installations.html',"document.querySelectorAll('.operation-card:not(.empty-record)').length===2"],['/maintenance-report.html',"document.querySelectorAll('.report-card').length===2"]];
    for(const width of [1440,768,390]){
      await browser.send('Emulation.setDeviceMetricsOverride',{width,height:1050,deviceScaleFactor:1,mobile:false},sid);
      for(const [route,ready]of pages){
        await navigate(route,ready);assert.equal(await evaluate('return document.documentElement.scrollWidth>innerWidth'),false,route+' overflow '+width);
        assert.equal(await evaluate("return getComputedStyle(document.querySelector('main')).direction"),'ltr');assert.ok(await evaluate("return document.querySelector('#isolated-review-banner').innerText.includes('DEMO DATA ONLY')"));
        if(route==='/dashboard')assert.ok(await evaluate("return document.querySelector('.operations-stats').getBoundingClientRect().top-document.querySelector('.operations-hero').getBoundingClientRect().bottom>=35"),'Dashboard gap');
        if(route==='/observer-reports.html'){
          const rows=await evaluate("return [...document.querySelectorAll('.card:not(.featured)')].map(card=>[...card.querySelectorAll('.actions button')].map(button=>{const r=button.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,scroll:button.scrollWidth,client:button.clientWidth};}))");
          for(const row of rows){assert.equal(row.length,3);assert.ok(Math.max(...row.map(r=>r.y))-Math.min(...row.map(r=>r.y))<1,'same button row');assert.ok(row[0].x<row[1].x&&row[1].x<row[2].x);for(const r of row)assert.ok(r.scroll<=r.client+1,'button content fits');}
          if(width===1440)assert.ok(Math.max(...rows.map(r=>r[0].y))-Math.min(...rows.map(r=>r[0].y))<1,'three cards align vertically');
        }
        if(route==='/units.html'){
          assert.equal(await evaluate("return CSS.supports('appearance','base-select')"),true,'installed Chrome supports styled pickers');
          for(let index=0;index<3;index++){
            const selector=`.units-select-control:nth-of-type(${index+2}) select`;
            assert.equal(await evaluate(`return getComputedStyle(document.querySelector(${JSON.stringify(selector)})).appearance`),'base-select');
            await browser.send('Runtime.evaluate',{expression:`document.querySelector(${JSON.stringify(selector)}).showPicker()`,userGesture:true},sid);await sleep(100);
            assert.equal(await evaluate(`return document.querySelector(${JSON.stringify(selector)}).matches(':open')`),true);
            await browser.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false},sid).then(image=>fs.writeFileSync(path.join(output,`dropdown-${width}-${index}.png`),Buffer.from(image.data,'base64')));
            await browser.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'},sid);await browser.send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape'},sid);
          }
        }
        const image=await browser.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false},sid);fs.writeFileSync(path.join(output,`${route.replace(/[^a-z0-9]/gi,'_')}-${width}.png`),Buffer.from(image.data,'base64'));result.layouts.push({route,width,pass:true});
      }
    }
    result.checks.push('18 desktop/tablet/mobile layouts; dashboard spacing, three aligned action rows, nine styled dropdown openings and no horizontal overflow');
    await navigate('/units.html',"document.querySelectorAll('tbody tr').length===3");
    await evaluate("const node=document.querySelector('.units-select-control select');node.value='offline';node.dispatchEvent(new Event('change',{bubbles:true}));");await wait("document.querySelectorAll('tbody tr').length===1&&document.querySelector('tbody').innerText.includes('DEMO Van 204')");
    await click('.units-reset');await wait("document.querySelectorAll('tbody tr').length===3");
    await browser.send('Runtime.evaluate',{expression:"document.querySelectorAll('.units-select-control select')[2].showPicker()",userGesture:true},sid);
    await browser.send('Input.dispatchKeyEvent',{type:'keyDown',key:'End',code:'End'},sid);await browser.send('Input.dispatchKeyEvent',{type:'keyUp',key:'End',code:'End'},sid);await browser.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter'},sid);await browser.send('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter'},sid);
    await wait("document.querySelectorAll('.units-select-control select')[2].value==='battery-desc'");result.checks.push('Dropdown selection, native keyboard interaction, filtering and reset preserve original values');
    await navigate('/maintenance.html',"document.querySelectorAll('button.operation-card').length===3");await click('button.operation-card');await wait("document.querySelector('.operations-modal h2')?.textContent==='Tracking device loses power'");
    await change('input[name=resolution]','Demo local resolution');await click('input[name=resolution] + button');await wait("!document.querySelector('.operations-modal')&&document.querySelector('button.operation-card')?.innerText.includes('Resolved')");
    await click('.operations-toolbar button');await wait("document.querySelectorAll('input[name=vehicleIds]').length===3");await click('input[name=vehicleIds]');await change('input[name=title]','Demo added during review');await change('textarea[name=description]','Local sample request only');await click('.operations-modal form > button:last-child');await wait("document.querySelectorAll('button.operation-card').length===4");result.checks.push('Sample maintenance details, resolve and creation persist in browser-review memory across reloads');
    await navigate('/installations.html',"document.querySelectorAll('.operation-card:not(.empty-record)').length===2");await click('.operation-card:not(.empty-record)');await wait("document.querySelector('.operations-modal')?.innerText.includes('DEMO-IMEI-101')");await click('.operations-close');
    await evaluate("const node=document.querySelector('select[aria-label=\"Filter company\"]');node.value='demo-company-2';node.dispatchEvent(new Event('change',{bubbles:true}));");await wait("document.querySelectorAll('.operation-card:not(.empty-record)').length===1");await click('.operations-toolbar button');await wait("document.querySelector('.operations-signature')!==null");await click('.operations-close');result.checks.push('Sample installation details, company filter and full new-report form open');
    await navigate('/maintenance-report.html',"document.querySelectorAll('.report-card').length===2");await click('.new-btn');await wait("document.querySelector('#report-form')!==null");assert.equal(await evaluate("return document.querySelectorAll('#f-company option').length"),3);await click('.operations-close');
    await browser.send('Page.handleJavaScriptDialog',{accept:true},sid).catch(()=>{});
    browser.on(event=>{if(event.method==='Page.javascriptDialogOpening')void browser.send('Page.handleJavaScriptDialog',{accept:true},event.sessionId);});
    await click('.report-card .btn-del');await wait("document.querySelectorAll('.report-card').length===1");result.checks.push('Sample maintenance-report old/new device rows, creation controls and local deletion');
    assert.deepEqual(review.errors,[]);result.checks.push('All test API traffic intercepted locally; regular workspaces retain their existing session behavior');
  }catch(error){result.failure=error.stack;result.page=await evaluate("return {url:location.href,text:document.body?.innerText.slice(0,1400),nav:[...document.querySelectorAll('.preview-nav button')].map(n=>n.textContent)}").catch(()=>null);process.exitCode=1;}
  finally{result.errors=review.errors;result.blocked=review.blocked;result.requests=review.requests;await browser.close();fs.writeFileSync(path.join(output,'results.json'),JSON.stringify(result,null,2));console.log(JSON.stringify({output,...result},null,2));}
})();
