// EDIT BY NADA: Test/review-only browser interception, independent of production authentication and API adapters.
/* eslint-disable @typescript-eslint/no-require-imports -- EDIT BY NADA: Node browser harness. */
const {BrowserPipe}=require('./sms-cdp-pipe.cjs');
const {createReviewFixture}=require('../fixtures/operations-review.cjs');
const origin='http://127.0.0.1:3001';
const banner=()=>{
  const mount=()=>{
    if(document.getElementById('isolated-review-banner'))return;
    const bar=document.createElement('nav');bar.id='isolated-review-banner';bar.setAttribute('aria-label','Isolated demo navigation');
    bar.style.cssText='position:sticky;top:0;z-index:1000;display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 14px;background:#fff4cf;color:#574719;border-bottom:2px solid #cda64c;font:13px Arial,sans-serif;';
    const label=document.createElement('strong');label.textContent='DEMO DATA ONLY · DEMO Reviewer · No live connection · Changes stay in this review window';bar.append(label);
    for(const [title,url]of [['Dashboard','/dashboard'],['Maintenance Reports','/maintenance-report.html'],['Installations','/installations.html'],['Maintenance Requests','/maintenance.html']]){
      const link=document.createElement('a');link.textContent=title;link.href=url;link.style.cssText='padding:6px 9px;border:1px solid #b79e58;border-radius:8px;color:#574719;background:#fffbee;text-decoration:none;';bar.append(link);
    }
    document.body.prepend(bar);
  };
  // EDIT BY NADA: Insert only after React has rendered fixture data, avoiding changes to server HTML before hydration.
  const watch=()=>{
    const ready=()=>document.querySelector('main')&&[...document.querySelectorAll('.preview-nav button')].some(button=>button.lastElementChild?.textContent==='Admin users');
    if(ready()){mount();return;}
    const observer=new MutationObserver(()=>{if(ready()){observer.disconnect();mount();}});
    observer.observe(document.documentElement,{childList:true,subtree:true,characterData:true});
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',watch,{once:true});else watch();
};
async function openReviewBrowser({profile,headless=true,showBanner=true,includeFrames=false}){
  const browser=new BrowserPipe(profile,{headless}),fixture=createReviewFixture(),sessions=new Map(),errors=[],requests=[],blocked=[];
  const ready=new Map();
  browser.on(event=>{
    if(event.method==='Target.attachedToTarget'){
      const {sessionId,targetInfo}=event.params;
      // EDIT BY NADA: Original UI tests opt into inspecting opaque sandbox targets; all earlier callers retain page-only behavior.
      if(targetInfo.type!=='page'&&!(includeFrames&&targetInfo.type==='iframe')){void browser.send('Runtime.runIfWaitingForDebugger',{},sessionId);return;}
      sessions.set(targetInfo.targetId,sessionId);
      ready.set(targetInfo.targetId,(async()=>{
        await browser.send('Page.enable',{},sessionId);await browser.send('Runtime.enable',{},sessionId);
        await browser.send('Network.enable',{},sessionId);await browser.send('Network.setCacheDisabled',{cacheDisabled:true},sessionId);
        await browser.send('Network.setBypassServiceWorker',{bypass:true},sessionId);
        await browser.send('Fetch.enable',{patterns:[{urlPattern:'*'}]},sessionId);
        if(includeFrames)await browser.send('Target.setAutoAttach',{autoAttach:true,waitForDebuggerOnStart:true,flatten:true},sessionId);
        if(showBanner)await browser.send('Page.addScriptToEvaluateOnNewDocument',{source:`(${banner.toString()})()`},sessionId);
        await browser.send('Runtime.runIfWaitingForDebugger',{},sessionId);
      })().catch(error=>errors.push(error.message)));
    }
    if(event.method==='Runtime.exceptionThrown')errors.push(event.params.exceptionDetails.text);
    if(event.method!=='Fetch.requestPaused')return;
    void(async()=>{
      const {request,requestId}=event.params,url=new URL(request.url),sessionId=event.sessionId;
      const send=(method,params)=>browser.send(method,{requestId,...params},sessionId);
      if(['data:','blob:','about:'].includes(url.protocol)){await send('Fetch.continueRequest',{});return;}
      if(url.origin!==origin){blocked.push(url.origin);await send('Fetch.failRequest',{errorReason:'BlockedByClient'});return;}
      if(!/^\/api(?:\/|$)/i.test(url.pathname)){
        if(request.method!=='GET'&&request.method!=='HEAD'){await send('Fetch.failRequest',{errorReason:'BlockedByClient'});return;}
        await send('Fetch.continueRequest',{});return;
      }
      // EDIT BY NADA: Even unknown API requests are fulfilled locally with 403; nothing can reach Next rewrites or Express.
      requests.push({path:url.pathname,method:request.method});const response=fixture(request);
      await send('Fetch.fulfillRequest',{responseCode:response.status,responseHeaders:[{name:'Content-Type',value:response.type||'application/json'},...(response.headers||[])],body:Buffer.from(response.raw||JSON.stringify(response.value)).toString('base64')});
    })().catch(error=>{if(!/Invalid InterceptionId|Invalid interceptionId|Session closed|No resource with given identifier/.test(error.message))errors.push(error.message);});
  });
  await browser.send('Browser.getVersion');
  await browser.send('Target.setAutoAttach',{autoAttach:true,waitForDebuggerOnStart:true,flatten:true});
  const newPage=async(route='/dashboard')=>{
    const {targetId}=await browser.send('Target.createTarget',{url:'about:blank'});
    for(let i=0;i<150&&!ready.has(targetId);i++)await new Promise(resolve=>setTimeout(resolve,100));
    if(!ready.has(targetId))throw Error('The isolated review page did not attach.');
    await ready.get(targetId);const sessionId=sessions.get(targetId);
    await browser.send('Page.navigate',{url:origin+route},sessionId);return sessionId;
  };
  return{browser,newPage,requests,blocked,errors,origin};
}
module.exports={openReviewBrowser,origin};
