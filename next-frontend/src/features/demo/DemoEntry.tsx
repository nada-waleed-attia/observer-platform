// EDIT BY NADA: An explicit link exposes sample data without replacing real empty/error states or authentication.
export default function DemoEntry({path}:{path:string}) {return <aside className="demo-entry"><span>Review the interface with temporary sample records.</span><a href={path+"?demo=1"}>View demo data</a></aside>;}
