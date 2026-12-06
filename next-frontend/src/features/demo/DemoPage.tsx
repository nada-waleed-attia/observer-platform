"use client";
/* eslint-disable @next/next/no-css-tags */
// EDIT BY NADA: Explicit, reversible demo on the requested URLs; never mounts a real session or calls production API adapters.
import {useEffect,useRef,useState,type MouseEvent} from "react";
import {useRouter} from "next/navigation";
import {OperationsPreviewContent} from "@/features/operations/OperationsWorkspace";
import MaintenanceReport from "@/features/maintenance-report/MaintenanceReport";
import AllUnitsSidebar from "@/features/all-units/AllUnitsSidebar";
import WorkspaceHeader from "@/features/operations/WorkspaceHeader";
import {createDemoClients,demoStorageKey} from "./demo-data";
import {demoDestination} from "./demo-navigation";
type Kind="maintenance"|"installations"|"maintenance-report";
const pages={maintenance:["Maintenance Requests","/maintenance.html"],installations:["Installations","/installations.html"],"maintenance-report":["Operation Report","/operation-report.html"]} as const;
export default function DemoPage({kind}:{kind:Kind}) {
  const router=useRouter();
  const [clients]=useState(createDemoClients),[notice,setNotice]=useState("");
  const disposeTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  useEffect(()=>{clearTimeout(disposeTimer.current);return()=>{disposeTimer.current=setTimeout(clients.dispose,0);};},[clients]);
  const navigateDemoSidebar=(path:string)=>{
    const destination=demoDestination(path);
    if(destination)window.location.assign(destination+"?demo=1");
    else setNotice("This destination is not available in the local demo.");
  };
  const interceptSidebar=(event:MouseEvent<HTMLDivElement>)=>{
    const target=event.target as Element;
    const anchor=target.closest<HTMLAnchorElement>("a");
    if(anchor&&!anchor.closest('.demo-mode-bar')&&!anchor.href.startsWith('blob:')){
      event.preventDefault();event.stopPropagation();const destination=demoDestination(new URL(anchor.href).pathname);
      if(destination)window.location.assign(destination+"?demo=1");else setNotice("This destination is not available in the local demo.");return;
    }
  };
  // EDIT BY NADA: Operation Report already renders the approved shared shell, so keep it unwrapped in Demo Mode.
  if(kind==="maintenance-report")return <MaintenanceReport client={clients.reports} demo onNavigate={navigateDemoSidebar} onResetDemo={()=>{sessionStorage.removeItem(demoStorageKey);location.reload();}} onExitDemo={()=>router.push("/operation-report.html")}/>;
  return <div onClickCapture={interceptSidebar} onAuxClickCapture={interceptSidebar}>
    <link rel="stylesheet" href="/observer-assets/empty-ui.css" />
    <nav className="demo-mode-bar" aria-label="Demo navigation"><strong>DEMO DATA ONLY · No backend connection</strong><span>Temporary sample records for manager review.</span>{Object.entries(pages).map(([key,[label,url]])=><a href={url+"?demo=1"} key={key} aria-current={kind===key?"page":undefined}>{label}</a>)}<button onClick={()=>{sessionStorage.removeItem(demoStorageKey);location.reload();}}>Reset demo</button><a href={pages[kind][1]} onClick={()=>sessionStorage.removeItem(demoStorageKey)}>Exit demo</a>{notice&&<span role="status">{notice}</span>}</nav>
    <main id="operations-app" className={`preview-shell operations-app operations-app--${kind}`} lang="en" dir="ltr"><link rel="stylesheet" href="/observer-assets/shell.css"/><link rel="stylesheet" href="/observer-assets/all-units.css"/><link rel="stylesheet" href="/observer-assets/operations.css"/><AllUnitsSidebar user={{role:"demo"}} onRetry={()=>location.reload()} busy={false} activePath={pages[kind][1]} onNavigate={navigateDemoSidebar} demo onExitDemo={()=>router.push("/index.html")}/><section className="operations-content"><WorkspaceHeader title={pages[kind][0]} subtitle="DEMO ONLY · Sample records and local changes. No real session or backend operation."/><OperationsPreviewContent kind={kind} client={clients.operations}/></section></main>
  </div>;
}
