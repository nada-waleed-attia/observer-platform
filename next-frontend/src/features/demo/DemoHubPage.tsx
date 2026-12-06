"use client";
/* eslint-disable @next/next/no-css-tags */
// EDIT BY NADA: Local-only interactive destinations for every workspace link shown in the approved Preview sidebar.
import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import AllUnitsSidebar from "@/features/all-units/AllUnitsSidebar";
import ObserverIcon from "@/features/observer-reports/ObserverIcon";
import WorkspaceHeader from "@/features/operations/WorkspaceHeader";
import { demoDestination, demoPages } from "./demo-navigation";

export type DemoHubKind = "dashboard" | "units" | "observer-reports" | "wialon-reports" | "sms" | "admin-users" | "wialon-hosting";

const pages = demoPages;
const titles: Record<DemoHubKind, [string, string]> = {
  dashboard: ["Dashboard", "Your demo fleet, ready for a local review."],
  units: ["Units", "Browse and filter sample fleet units."],
  "observer-reports": ["Observer Reports", "Preview sample fleet reports without a live connection."],
  "wialon-reports": ["Wialon Reports", "Explore locally generated report examples."],
  sms: ["SMS / WhatsApp", "Compose and review simulated messages."],
  "admin-users": ["Admin users", "Manage temporary sample users for this review."],
  "wialon-hosting": ["Wialon Hosting", "A local preview of the hosting connection panel."],
};
const initialUnits = [
  { id: "DEMO-001", name: "DEMO Truck 101", company: "Demo Logistics", status: "Online", battery: 92, location: "Cairo" },
  { id: "DEMO-002", name: "DEMO Van 204", company: "Demo Logistics", status: "Offline", battery: 18, location: "Giza" },
  { id: "DEMO-003", name: "DEMO Vehicle 305", company: "Demo Services", status: "Online", battery: 75, location: "Alexandria" },
];
const initialUsers = [
  { name: "DEMO Admin", email: "admin@example.test", role: "Administrator", active: true },
  { name: "DEMO Reviewer", email: "reviewer@example.test", role: "Reviewer", active: true },
];

export default function DemoHubPage({ kind }: { kind: DemoHubKind }) {
  const router = useRouter();
  const [notice, setNotice] = useState("");
  const [units, setUnits] = useState(initialUnits);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [selectedUnit, setSelectedUnit] = useState<(typeof initialUnits)[number] | null>(null);
  const [reports, setReports] = useState(["Weekly fleet summary", "Device activity report"]);
  const [reportPreview, setReportPreview] = useState("");
  const [channel, setChannel] = useState("SMS");
  const [recipient, setRecipient] = useState("DEMO Reviewer");
  const [message, setMessage] = useState("");
  const [sentMessages, setSentMessages] = useState<string[]>([]);
  const [users, setUsers] = useState(initialUsers);
  const [addUser, setAddUser] = useState(false);
  const [hostingRefresh, setHostingRefresh] = useState(0);

  const activePath = pages.find(([, label]) => label === titles[kind][0])?.[0] ?? "/index.html";
  const filteredUnits = useMemo(() => units.filter(unit =>
    (statusFilter === "All" || unit.status === statusFilter) &&
    `${unit.id} ${unit.name} ${unit.company} ${unit.location}`.toLowerCase().includes(search.toLowerCase())
  ), [units, search, statusFilter]);
  const navigateDemoSidebar = (path: string) => {
    const destination = demoDestination(path);
    if (destination) router.push(`${destination}?demo=1`);
    else setNotice("That destination is not available in this local demo.");
  };
  const reset = () => {
    setNotice("Demo workspace reset to its sample state.");
    setUnits(initialUnits);
    setSearch("");
    setStatusFilter("All");
    setReports(["Weekly fleet summary", "Device activity report"]);
    setReportPreview("");
    setSentMessages([]);
    setUsers(initialUsers);
    setAddUser(false);
    setHostingRefresh(0);
  };
  const downloadSample = (label: string) => {
    const blob = new Blob([`DEMO ONLY\n${label}\nSample data for interface review. No live report was requested.`], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${label.toLowerCase().replaceAll(" ", "-")}-demo.txt`;
    anchor.click();
    URL.revokeObjectURL(url);
    setNotice("A local sample file was downloaded; no report service was contacted.");
  };
  const submitMessage = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!message.trim()) {
      setNotice("Enter a message before sending.");
      return;
    }
    setSentMessages(previous => [`${channel} to ${recipient}: ${message.trim()}`, ...previous]);
    setMessage("");
    setNotice("Demo message recorded locally. Nothing was sent.");
  };
  const submitUser = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    const email = String(form.get("email") ?? "").trim();
    if (!name || !email) {
      setNotice("Enter a name and email to add a sample user.");
      return;
    }
    setUsers(previous => [...previous, { name, email, role: String(form.get("role") ?? "Reviewer"), active: true }]);
    setAddUser(false);
    setNotice("Sample user added locally.");
  };

  return <main id="operations-app" className={`preview-shell operations-app operations-app--demo-${kind}`} lang="en" dir="ltr">
    <link rel="stylesheet" href="/observer-assets/shell.css" />
    <link rel="stylesheet" href="/observer-assets/all-units.css" />
    <link rel="stylesheet" href="/observer-assets/operations.css" />
    <link rel="stylesheet" href="/observer-assets/empty-ui.css" />
    <AllUnitsSidebar user={{ role: "admin", displayName: "DEMO Admin" }} onRetry={() => router.refresh()} busy={false} activePath={activePath} onNavigate={navigateDemoSidebar} demo onExitDemo={() => router.push("/index.html")} onResetDemo={reset} />
    <section className="operations-content">
      <WorkspaceHeader title={titles[kind][0]} subtitle={`DEMO ONLY · ${titles[kind][1]}`} />
      {notice && <p className="operations-feedback" role="status">{notice}</p>}
      {kind === "dashboard" && <Dashboard onNavigate={navigateDemoSidebar} />}
      {kind === "units" && <section className="operations-panel">
        <div className="operations-toolbar"><input aria-label="Search units" placeholder="Search by unit, company or location…" value={search} onChange={event => setSearch(event.target.value)} /><select aria-label="Filter by status" value={statusFilter} onChange={event => setStatusFilter(event.target.value)}><option>All</option><option>Online</option><option>Offline</option></select><button type="button" onClick={() => { setSearch(""); setStatusFilter("All"); }}>Reset filters</button></div>
        <div className="operations-grid">{filteredUnits.map(unit => <button type="button" className="operation-card" key={unit.id} onClick={() => setSelectedUnit(unit)}><div><small>{unit.id}</small><span className="operation-badge">{unit.status}</span></div><h2>{unit.name}</h2><p>{unit.company} · {unit.location}</p><footer>Battery {unit.battery}% · View unit details</footer></button>)}</div>
        {!filteredUnits.length && <p className="operations-state">No sample units match these filters.</p>}
        {selectedUnit && <div className="operations-modal" role="presentation" onClick={() => setSelectedUnit(null)}><section role="dialog" aria-modal="true" aria-labelledby="demo-unit-title" onClick={event => event.stopPropagation()}><button className="operations-close" type="button" aria-label="Close unit details" onClick={() => setSelectedUnit(null)}>×</button><h2 id="demo-unit-title">{selectedUnit.name}</h2><p>{selectedUnit.id} · {selectedUnit.company}</p><p>Status: {selectedUnit.status} · Battery: {selectedUnit.battery}% · Location: {selectedUnit.location}</p></section></div>}
      </section>}
      {(kind === "observer-reports" || kind === "wialon-reports") && <section className="operations-panel">
        <div className="operations-toolbar"><label>Report<input aria-label="Report name" placeholder="Report name…" onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); const input = event.currentTarget; if (input.value.trim()) { setReports(previous => [input.value.trim(), ...previous]); input.value = ""; } } }} /></label><button type="button" onClick={() => setReports(previous => [`DEMO report ${previous.length + 1}`, ...previous])}>Generate sample report</button></div>
        <div className="operations-grid">{reports.map((report, index) => <article className="operation-card" key={`${report}-${index}`}><div><small>{kind === "wialon-reports" ? "WIALON · DEMO" : "OBSERVER · DEMO"}</small><span className="operation-badge">Ready</span></div><h2>{report}</h2><p>Sample report · {units.length} units · Generated locally</p><div className="operation-card-actions"><button type="button" onClick={() => setReportPreview(report)}>Preview</button><button type="button" onClick={() => downloadSample(report)}>Download</button></div></article>)}</div>
        {reportPreview && <div className="operations-modal" role="presentation" onClick={() => setReportPreview("")}><section role="dialog" aria-modal="true" aria-labelledby="demo-report-title" onClick={event => event.stopPropagation()}><button className="operations-close" type="button" aria-label="Close report preview" onClick={() => setReportPreview("")}>×</button><h2 id="demo-report-title">{reportPreview}</h2><p>DEMO ONLY · Sample values for visual review. No live data or export endpoint was used.</p>{units.map(unit => <p key={unit.id}>{unit.name} · {unit.status} · Battery {unit.battery}%</p>)}</section></div>}
      </section>}
      {kind === "sms" && <section className="operations-panel">
        <div className="operations-toolbar"><label>Channel<select value={channel} onChange={event => setChannel(event.target.value)}><option>SMS</option><option>WhatsApp</option></select></label><label>Recipient<select value={recipient} onChange={event => setRecipient(event.target.value)}><option>DEMO Reviewer</option><option>DEMO Technician</option><option>All sample contacts</option></select></label></div>
        <form onSubmit={submitMessage}><label>Message<textarea value={message} onChange={event => setMessage(event.target.value)} placeholder="Write a sample message…" rows={4} /></label><button type="submit">Simulate send</button></form>
        <h2>Local activity</h2>{sentMessages.length ? sentMessages.map((entry, index) => <p key={`${entry}-${index}`}>{entry} · Simulated</p>) : <p>No demo messages yet. Sending here never contacts a messaging service.</p>}
      </section>}
      {kind === "admin-users" && <section className="operations-panel">
        <div className="operations-shortcuts"><button type="button" onClick={() => setAddUser(value => !value)}>{addUser ? "Cancel" : "Add sample user"}</button></div>
        {addUser && <form className="operations-toolbar" onSubmit={submitUser}><label>Name<input name="name" required placeholder="Sample user name" /></label><label>Email<input name="email" type="email" required placeholder="user@example.test" /></label><label>Role<select name="role"><option>Reviewer</option><option>Administrator</option></select></label><button type="submit">Add user</button></form>}
        <div className="operations-grid">{users.map((user, index) => <article className="operation-card" key={user.email}><div><small>{user.email}</small><span className="operation-badge">{user.active ? "Active" : "Disabled"}</span></div><h2>{user.name}</h2><p>{user.role}</p><div className="operation-card-actions"><button type="button" onClick={() => setUsers(previous => previous.map((entry, row) => row === index ? { ...entry, active: !entry.active } : entry))}>{user.active ? "Disable" : "Enable"}</button><button type="button" onClick={() => setUsers(previous => previous.filter((_, row) => row !== index))}>Remove</button></div></article>)}</div>
      </section>}
      {kind === "wialon-hosting" && <section className="operations-panel"><h2>Hosting connection · Demo</h2><p>Status: <strong>Connected (simulated)</strong></p><p>Account: DEMO-FLEET · Last refresh: local sample {hostingRefresh + 1}</p><div className="operations-shortcuts"><button type="button" onClick={() => { setHostingRefresh(value => value + 1); setNotice("Simulated hosting status refreshed locally."); }}>Refresh status</button><button type="button" onClick={() => setNotice("External hosting is intentionally not contacted in Demo Mode.")}>Test connection</button></div></section>}
    </section>
  </main>;
}

function Dashboard({ onNavigate }: { onNavigate: (path: string) => void }) {
  return <>
    <section className="operations-stats"><article><span>Total sample units</span><strong>3</strong></article><article><span>Online</span><strong>2</strong></article><article><span>Offline</span><strong>1</strong></article><article><span>Pending requests</span><strong>1</strong></article><article><span>Demo mode</span><strong>ON</strong></article></section>
    <section className="operations-panel"><h2>Fleet overview</h2><p>Every panel below uses sample data. Choose a workspace to continue.</p><div className="operations-shortcuts">{pages.filter(([path]) => !["/index.html"].includes(path)).map(([path, label]) => <button type="button" key={path} onClick={() => onNavigate(path)}><ObserverIcon name="arrow-right" />{label}</button>)}</div></section>
  </>;
}
