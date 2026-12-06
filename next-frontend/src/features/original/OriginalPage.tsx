"use client";
/* eslint-disable @next/next/no-css-tags -- EDIT BY NADA: Load the existing local shell styles for the isolated Demo workspace. */
// EDIT BY NADA: React/TypeScript host for the exact original HTML/CSS/DOM workflows; sandboxed demo has no network capability.
import {useEffect,useId,useRef,useState} from "react";
import {readReportSession,ReportApiError} from "@/features/observer-reports/report-api";
import {createOriginalDemo,type OriginalRequest,type OriginalResponse} from "./original-demo";
import AllUnitsSidebar from "@/features/all-units/AllUnitsSidebar";
import {demoDestination} from "@/features/demo/demo-navigation";
import type {OriginalKind} from "./original-source";
type Source={html:string;runtime:string;driver:string;presentation:string};
type Props={kind:OriginalKind;source:Source;demo:boolean};
const pages={maintenance:["Maintenance Requests","/maintenance.html"],installations:["Installations","/installations.html"],"maintenance-report":["Operation Report","/operation-report.html"]} as const;
function allowedRequest(kind:OriginalKind,path:string,method:string) {
  if(path==="/api/me")return method==="GET";
  if(kind==="maintenance")return path==="/api/maintenance/"?["GET","POST"].includes(method):path==="/api/maintenance/vehicles"?method==="GET":/^\/api\/maintenance\/[^/]+$/.test(path)?method==="GET":/^\/api\/maintenance\/[^/]+\/reply$/.test(path)?method==="POST":/^\/api\/maintenance\/[^/]+\/(receive|assign|resolve|close)$/.test(path)&&method==="PATCH";
  const base=kind==="installations"?"/api/installations":"/api/maintenance-reports";
  return path===base?["GET","POST"].includes(method):[base+"/companies",base+"/units"].includes(path)?method==="GET":new RegExp('^'+base+'/[^/]+$').test(path)&&method==="DELETE";
}
async function productionRequest(kind:OriginalKind,request:OriginalRequest):Promise<OriginalResponse>{
  const url=new URL(request.url,window.location.origin),method=request.method.toUpperCase();
  if(url.origin!==window.location.origin||!allowedRequest(kind,url.pathname,method))return{status:403,text:JSON.stringify({success:false,error:"Unsupported page action."})};
  try{
    // EDIT BY NADA: Reuse the existing real cookie-session reader and the unchanged page permission rules.
    const {user}=await readReportSession();
    if(url.pathname==="/api/me")return{status:200,text:JSON.stringify({success:true,user:{role:user.role,displayName:user.displayName,permissions:user.permissions}})};
    const permitted=kind==="maintenance-report"||user.role==="admin"||Boolean(user.permissions?.[kind]);
    if(!permitted)return{status:403,text:JSON.stringify({success:false,error:"You do not have permission to access this workspace."})};
    let body:BodyInit|undefined=request.body;
    if(request.form){const form=new FormData();for(const[key,value]of request.form)form.append(key,value);body=form;}
    const response=await fetch(url.pathname+url.search,{method,headers:request.headers,body,credentials:"same-origin",redirect:"error",cache:"no-store"});
    return{status:response.status,text:await response.text(),contentType:response.headers.get("content-type")||"application/json"};
  }catch(error){return{status:error instanceof ReportApiError&&error.status?error.status:503,text:JSON.stringify({success:false,error:error instanceof Error?error.message:"The service is unavailable."})};}
}
export default function OriginalPage({kind,source,demo}:Props){
  const frame=useRef<HTMLIFrameElement>(null),channel=useId(),transport=useRef<ReturnType<typeof createOriginalDemo>|null>(null);
  const activeDocument=useRef("");
  const [version,setVersion]=useState(0),[notice,setNotice]=useState("");
  const navigateDemoSidebar=(path:string)=>{
    const destination=demoDestination(path);
    if(destination)window.location.assign(destination+"?demo=1");
    else setNotice("This destination is not available in the local demo.");
  };
  const config=JSON.stringify({kind,demo,channel,runtime:source.runtime}).replaceAll("<","\\u003c");
  const policy=`default-src 'none'; img-src data: blob:; font-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'${demo?"":" https://cdnjs.cloudflare.com"}; connect-src 'none'; form-action 'none'; base-uri 'none'`;
  const html=source.html.replace(/<head([^>]*)>/i,`<head$1><meta http-equiv="Content-Security-Policy" content="${policy}">`).replace("</body>",`<script>/* EDIT BY NADA */${source.driver}\n${source.presentation}\nstartOriginal(${config});</script></body>`);
  useEffect(()=>{
    const receive=async(event:MessageEvent)=>{
      if(event.source!==frame.current?.contentWindow||event.data?.channel!==channel)return;
      const value=event.data;
      if(value.type==="ready"){
        if(activeDocument.current!==value.documentId){activeDocument.current=value.documentId;transport.current=demo?createOriginalDemo():null;}
        frame.current?.contentWindow?.postMessage({channel,type:"run",documentId:value.documentId},"*");return;
      }
      if(value.documentId!==activeDocument.current)return;
      if(value.type==="request"){
        let response:OriginalResponse;
        try{response=demo?await transport.current!(value.request):await productionRequest(kind,value.request);}catch{response={status:400,text:JSON.stringify({success:false,error:demo?"DEMO: Invalid local action.":"The request could not be completed."})};}
        frame.current?.contentWindow?.postMessage({channel,type:"response",documentId:value.documentId,id:value.id,response},"*");
      }else if(value.type==="notice")setNotice(String(value.text));
      else if(value.type==="navigate"){
        if(demo){setNotice("DEMO ONLY — Navigation outside these three workspaces is disabled.");return;}
        if(["/index.html","/login.html"].includes(value.path))window.location.assign(value.path);
      }else if(value.type==="pdf"){
        if(demo){setNotice("DEMO ONLY — PDF generation is not connected.");return;}
        const path=String(value.url);if(new RegExp('^/api/'+(kind==="installations"?'installations':'maintenance-reports')+'/[^/]+/pdf(?:\\?download=1)?$').test(path))window.open(path,"_blank","noopener,noreferrer");
      }
    };
    window.addEventListener("message",receive);return()=>window.removeEventListener("message",receive);
  },[channel,demo,kind]);
  const iframe=<iframe key={version} ref={frame} id="original-page-frame" title={pages[kind][0]+(demo?" — DEMO":"")} srcDoc={html} sandbox="allow-scripts allow-modals allow-forms" style={{display:"block",width:"100%",height:"100dvh",minHeight:0,border:0}} />;
  return demo
    ? <main id="operations-app" className={`preview-shell operations-app operations-app--${kind}`} lang="en" dir="ltr">
        <link rel="stylesheet" href="/observer-assets/shell.css"/><link rel="stylesheet" href="/observer-assets/all-units.css"/><link rel="stylesheet" href="/observer-assets/operations.css"/>
        <AllUnitsSidebar user={{role:"demo"}} onRetry={()=>window.location.reload()} busy={false} activePath={pages[kind][1]} onNavigate={navigateDemoSidebar} demo onExitDemo={()=>window.location.assign(pages[kind][1])} onResetDemo={()=>{setNotice("");setVersion(value=>value+1);}}/>
        <section className="operations-content original-demo-content" style={{minWidth:0,minHeight:"100dvh",padding:0,overflow:"hidden"}}>
          {notice&&<p className="original-demo-notice" role="status" style={{position:"fixed",right:14,bottom:14,zIndex:2000,margin:0,padding:"10px 14px",borderRadius:10,background:"#fff4cf",color:"#574719"}}>{notice}</p>}
          {iframe}
        </section>
      </main>
    : <section style={{height:"100dvh",display:"flex",flexDirection:"column",overflow:"hidden",background:kind==="maintenance"?"#f5f7fb":"#071019"}}>
        <a href={pages[kind][1]+"?demo=1"} style={{position:"fixed",bottom:14,right:14,zIndex:2000,padding:"9px 13px",borderRadius:8,color:"#574719",background:"#fff4cf",font:"13px Arial,sans-serif"}}>View isolated demo</a>
        {iframe}
      </section>;
}
