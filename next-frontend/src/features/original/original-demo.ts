// EDIT BY NADA: Source-established contracts backed by fresh in-memory fixtures for each original-page demo session.
import {createDemoClients} from "@/features/demo/demo-data";
export type OriginalRequest={url:string;method:string;headers?:Record<string,string>;body?:string;form?:[string,string|File][]};
export type OriginalResponse={status:number;text:string;contentType?:string};
const reply=(value:unknown,status=200):OriginalResponse=>({status,text:JSON.stringify(value),contentType:"application/json"});
export function createOriginalDemo(){
  const clients=createDemoClients({persist:false}),deletedInstallations=new Set<string>();
  type Entry={status?:string;messages:{senderName:string;senderRole:string;message:string;createdAt:string}[];history:{action:string;byName:string;details:string;createdAt:string}[]};
  const metadata=new Map<string,Entry>();
  const details=(id:string)=>{if(!metadata.has(id))metadata.set(id,{messages:[{senderName:"DEMO Reviewer",senderRole:"admin",message:"DEMO inspection note.",createdAt:"2026-11-11T09:00:00Z"}],history:[{action:"DEMO created",byName:"DEMO Reviewer",details:"Synthetic record for interface review.",createdAt:"2026-11-11T09:00:00Z"}]});return metadata.get(id)!;};
  const decorated=async(id:string)=>({...await clients.operations.loadMaintenanceRequest(id),...details(id),...(details(id).status?{status:details(id).status}:{})});
  return async(request:OriginalRequest):Promise<OriginalResponse>=>{
    const url=new URL(request.url,"http://frontend.invalid"),p=url.pathname,m=request.method.toUpperCase(),input=request.body?JSON.parse(request.body):{};
    if(p==="/api/me"&&m==="GET")return reply({success:true,user:{role:"admin",displayName:"DEMO Reviewer",permissions:{maintenance:true,installations:true}}});
    if(p==="/api/maintenance/vehicles"&&m==="GET"){const rows=await clients.operations.loadMaintenanceVehicles();return reply({success:true,vehicles:rows.map(row=>({id:row._id,name:row.unitName}))});}
    if(p==="/api/maintenance/"&&m==="GET"){const rows=await Promise.all((await clients.operations.loadMaintenance()).map(row=>decorated(row._id)));return reply({success:true,requests:rows.filter(row=>(!url.searchParams.get("status")||row.status===url.searchParams.get("status"))&&(!url.searchParams.get("priority")||row.priority===url.searchParams.get("priority")))});}
    if(p==="/api/maintenance/"&&m==="POST"){const before=new Set((await clients.operations.loadMaintenance()).map(row=>row._id));await clients.operations.createMaintenance(input);return reply({success:true,request:(await clients.operations.loadMaintenance()).find(row=>!before.has(row._id))});}
    const action=p.match(/^\/api\/maintenance\/([^/]+)(?:\/(reply|receive|assign|resolve|close))?$/);
    if(action){const id=decodeURIComponent(action[1]),name=action[2] as "reply"|"receive"|"assign"|"resolve"|"close"|undefined;if(!name&&m==="GET")return reply({success:true,request:await decorated(id)});
      if(name&&m===(name==="reply"?"POST":"PATCH")){await clients.operations.updateMaintenance(id,name,input);const entry=details(id);if(name==="reply")entry.messages.push({senderName:"DEMO Reviewer",senderRole:"admin",message:input.message,createdAt:new Date().toISOString()});if(name==="receive")entry.status="received";if(name==="assign")entry.status="in_progress";if(name==="resolve")entry.status="resolved";if(name==="close")entry.status="closed";entry.history.push({action:"DEMO "+name,byName:"DEMO Reviewer",details:input.resolution||input.assignedTo||input.message||"DEMO local action",createdAt:new Date().toISOString()});return reply({success:true});}}
    const install=p.startsWith("/api/installations"),report=p.startsWith("/api/maintenance-reports");
    if(install||report){const base=install?"/api/installations":"/api/maintenance-reports";
      if(p===base+"/companies"&&m==="GET")return reply({success:true,companies:await clients.reports.loadCompanies()});
      if(p===base+"/units"&&m==="GET")return reply({success:true,units:await clients.reports.loadUnits(url.searchParams.get("companyId")||"")});
      if(p===base&&m==="GET")return reply({success:true,reports:install?(await clients.operations.loadInstallationReports(url.searchParams.get("companyId")||"")).filter(row=>!deletedInstallations.has(row._id)):await clients.reports.loadReports({companyId:url.searchParams.get("companyId")||"",from:url.searchParams.get("from")||"",to:url.searchParams.get("to")||"",search:""})});
      if(p===base&&m==="POST"){const form=new FormData();for(const[key,value]of request.form||[])form.append(key,value);if(install)await clients.operations.createInstallation(form);else await clients.reports.createReport(form);return reply({success:true});}
      if(m==="DELETE"&&p.startsWith(base+"/")){const id=decodeURIComponent(p.slice(base.length+1));if(install)deletedInstallations.add(id);else await clients.reports.deleteReport(id);return reply({success:true});}
    }
    return reply({success:false,error:"DEMO: This action is not enabled. No live request was sent."},403);
  };
}
