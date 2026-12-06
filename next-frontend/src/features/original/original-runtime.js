// EDIT BY NADA: Trusted original DOM driver inside a sandbox; all data requests cross a checked React message bridge.
export default function startOriginal(config) {
  const pending=new Map();let sequence=0,started=false;
  const documentId=Date.now()+':'+Math.random();
  const post=value=>parent.postMessage({channel:config.channel,documentId,...value},'*');
  const readyTimer=setInterval(()=>post({type:'ready'}),100);
  const notice=text=>post({type:'notice',text:'DEMO ONLY — '+text});
  window.__originalNavigate=path=>post({type:'navigate',path});
  window.fetch=async(input,init={})=>{
    const id=++sequence,body=init.body;
    const request={url:String(input),method:init.method||'GET',headers:Object.fromEntries(new Headers(init.headers||{})),...(body instanceof FormData?{form:Array.from(body.entries())}:{body:typeof body==='string'?body:undefined})};
    const response=await new Promise(resolve=>{pending.set(id,resolve);post({type:'request',id,request});});
    return new Response(response.text,{status:response.status,headers:{'Content-Type':response.contentType||'application/json'}});
  };
  const nativeAlert=window.alert.bind(window),nativeConfirm=window.confirm.bind(window),nativePrompt=window.prompt.bind(window);
  if(config.demo){
    window.alert=text=>nativeAlert('DEMO ONLY — '+text);
    window.confirm=text=>nativeConfirm('DEMO ONLY — '+text);
    window.prompt=text=>nativePrompt('DEMO ONLY — '+text);
    window.Html5Qrcode=class {
      constructor(id){this.node=document.getElementById(id);}
      async start(camera,options,success){this.node.innerHTML='<p>DEMO camera simulation · No camera is accessed.</p><button type="button" id="demo-decode">Use DEMO IMEI</button>';this.node.querySelector('button').onclick=()=>success('DEMO-SCAN-001');}
      async stop(){}
      clear(){this.node.replaceChildren();}
    };
  }
  window.open=(url)=>{if(config.demo){notice('PDF controls are preserved. No real or fabricated backend report is generated.');return null;}post({type:'pdf',url:String(url)});return null;};
  document.addEventListener('click',event=>{
    const target=event.target instanceof Element?event.target:null;
    if(target?.closest('.back-btn')){event.preventDefault();event.stopImmediatePropagation();if(config.demo)notice('Use the demo navigation or Exit demo.');else post({type:'navigate',path:'/index.html'});return;}
    // EDIT BY NADA: The original scanner URL is loaded only after an explicit normal-mode Scan click; demo never loads it.
    const scan=target?.closest('.scan-btn');
    if(scan&&!config.demo&&!window.Html5Qrcode){event.preventDefault();event.stopImmediatePropagation();scan.disabled=true;const script=document.createElement('script');script.src='https://cdnjs.cloudflare.com/ajax/libs/html5-qrcode/2.3.8/html5-qrcode.min.js';script.onload=()=>{scan.disabled=false;scan.click();};script.onerror=()=>{scan.disabled=false;nativeAlert('The original scanner library is unavailable. Enter IMEI manually.');};document.head.append(script);}
    const link=target?.closest('a');if(link){event.preventDefault();event.stopImmediatePropagation();if(config.demo)notice('External navigation is disabled.');else post({type:'navigate',path:link.getAttribute('href')});}
  },true);
  function emptyStructure(){
    const container=document.getElementById(config.kind==='maintenance'?'requests':'reports-list');if(!container||container.querySelector('.original-empty-structure'))return;
    const selector=config.kind==='maintenance'?'.request':'.report-card';if(container.querySelector(selector))return;
    const render=config.kind==='maintenance'?window.renderRequest:window.renderReportCard;if(typeof render!=='function')return;
    const record=config.kind==='maintenance'?{_id:'',requestNumber:'—',title:'—',status:'—',priority:'—',vehicles:[{unitName:'—'}]}:{_id:'',reportNumber:'—',companyName:'—',createdByName:'—',items:[{unitName:'—',oldImei:'—',imei:'—'}]};
    const shell=document.createElement('section');shell.className='original-empty-structure';shell.setAttribute('aria-label','Empty original record structure');shell.innerHTML='<p style="opacity:.7;font-size:12px">Empty structure · No record selected</p>'+render(record);
    shell.querySelectorAll('[onclick]').forEach(node=>node.removeAttribute('onclick'));shell.querySelectorAll('button').forEach(node=>{node.disabled=true;node.setAttribute('aria-disabled','true');});shell.querySelectorAll(selector).forEach(node=>{node.dataset.emptyStructure='true';node.style.cursor='default';});container.append(shell);
  }
  window.addEventListener('message',event=>{
    if(event.source!==parent||event.data?.channel!==config.channel||event.data.documentId!==documentId)return;
    const value=event.data;if(value.type==='response'){pending.get(value.id)?.(value.response);pending.delete(value.id);return;}
    if(value.type!=='run'||started)return;started=true;clearInterval(readyTimer);
    if(typeof window.startOriginalPresentation==='function')window.startOriginalPresentation(config.kind);
    const script=document.createElement('script');script.textContent=config.runtime;document.body.append(script);
    // EDIT BY NADA: Original listeners are installed after the sandbox has loaded, so dispatch their initialization once.
    document.dispatchEvent(new Event('DOMContentLoaded'));
    emptyStructure();new MutationObserver(emptyStructure).observe(document.body,{childList:true,subtree:true});
  });
}
