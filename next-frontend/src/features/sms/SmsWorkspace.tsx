"use client";
/* eslint-disable @next/next/no-css-tags, @next/next/no-location-assign-relative-destination */
// EDIT BY NADA: React messaging screen preserves the original controls and confirmed API workflows; no production simulation.
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import AllUnitsSidebar from "@/features/all-units/AllUnitsSidebar";
import Link from "next/link";
import WorkspaceHeader from "@/features/operations/WorkspaceHeader";
import ObserverIcon from "@/features/observer-reports/ObserverIcon";
import { ReportSessionProvider, useReportSession } from "@/features/observer-reports/ReportSession";
import type { SessionUser } from "@/features/observer-reports/report-api";
import UnitTransfer from "./UnitTransfer";
import * as api from "./sms-api";
import { isDevelopmentJsonMode } from "@/features/preview-data/dataMode";
import DevelopmentSmsWorkspace from "./DevelopmentSmsWorkspace";

type Tab = "send" | "contacts" | "report" | "quota";
const permitted = (user: SessionUser, permission: string) => user.role === "admin" || Boolean(user.permissions?.[permission]);
// EDIT BY NADA: English display errors do not modify API results, permissions, customer data or request payloads.
const displayMessage = (value: string | undefined) => !value || /\p{Script=Arabic}/u.test(value) ? "The messaging service could not complete this request." : value === "Reports are temporarily unavailable. Please retry." ? "Messaging is temporarily unavailable. Please retry." : value;
const message = (cause: unknown) => displayMessage(cause instanceof Error ? cause.message : undefined);
export default function SmsWorkspace() { return isDevelopmentJsonMode() ? <DevelopmentSmsWorkspace /> : <ReportSessionProvider><Workspace /></ReportSessionProvider>; }
function Workspace() {
  const { user, loading, error, retry } = useReportSession();
  const enabled=Boolean(user&&permitted(user,"sms"));
  return <main id="operations-app" className="preview-shell operations-app sms-app" lang="en" dir="ltr"><link rel="stylesheet" href="/observer-assets/shell.css" /><link rel="stylesheet" href="/observer-assets/all-units.css" /><link rel="stylesheet" href="/observer-assets/operations.css" /><link rel="stylesheet" href="/observer-assets/sms-unit-transfer.css" /><link rel="stylesheet" href="/observer-assets/sms-workspace.css" /><link rel="stylesheet" href="/observer-assets/empty-ui.css" /><AllUnitsSidebar user={user} onRetry={retry} busy={loading} activePath="/sms.html" /><section className="operations-content sms-content"><WorkspaceHeader title="SMS / WhatsApp" subtitle="Manage recipients, send messages and review messaging activity." user={user}><Link className="sms-summary-link" href="/index.html" prefetch={false}><ObserverIcon name="arrow-left" />Summary</Link></WorkspaceHeader>{loading ? <p className="operations-state empty-msg" role="status">Loading your session…</p> : error || !user ? <div className="operations-feedback" role="alert"><ObserverIcon name="wifi-off" /><div><strong>Messaging is unavailable.</strong><span>{displayMessage(error || "Your session is unavailable.")}</span></div><button onClick={retry}>Retry</button></div> : !permitted(user, "sms") ? <p className="operations-state result-fail" role="alert">You don&apos;t have permission to access &quot;sms&quot;. Ask an admin to enable it from Manage Users.</p> : null}<Messaging key={String(enabled)} user={user} enabled={enabled} /></section></main>;
}
function Messaging({ user,enabled }: { user: SessionUser | null; enabled:boolean }) {
  const [tab, setTab] = useState<Tab>("send");
  const [groups, setGroups] = useState<string[]>([]);
  const [units, setUnits] = useState<api.Unit[]>([]);
  const [selected, setSelected] = useState<api.Unit[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [pending, setPending] = useState(false);
  const [unitError, setUnitError] = useState("");
  const [helperError, setHelperError] = useState("");
  // EDIT BY NADA: The available sender is SMS only; keep the existing channel payload without a redundant selector.
  const channel: api.Channel = "sms";
  const [group, setGroup] = useState("");
  const [numbers, setNumbers] = useState("");
  const [text, setText] = useState("");
  const [sendError, setSendError] = useState("");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<api.SendResponse | null>(null);
  const [logoutError, setLogoutError] = useState("");
  const refreshId = useRef(0);
  const groupId = useRef(0);
  const sendLock = useRef(false);
  const refresh = useCallback(async () => {
    if(!enabled)return;
    const revision = ++refreshId.current;
    setLoading(true); setUnitError(""); setHelperError("");
    await Promise.all([
      api.loadGroups().then(data => { if (revision === refreshId.current) setGroups(data.groups); }).catch(cause => { if (revision === refreshId.current) setHelperError(message(cause)); }),
      api.loadUnits().then(data => { if (revision !== refreshId.current) return; const next = data.integrationAvailable === false ? [] : data.units; setUnits(next); setPending(data.integrationAvailable === false); setSelected(previous => previous.flatMap(unit => { const fresh = next.find(row => String(row.id) === String(unit.id)); return fresh ? [fresh] : []; })); }).catch(cause => { if (revision !== refreshId.current) return; setUnits([]); setSelected([]); setPending(false); setUnitError(message(cause)); }),
    ]);
    if (revision === refreshId.current) setLoading(false);
  }, [enabled]);
  useEffect(() => { const timer = setTimeout(() => void refresh(), 0); return () => clearTimeout(timer); }, [refresh]);
  async function chooseGroup(value: string) {
    if(!enabled)return;
    setGroup(value); const revision = ++groupId.current; if (!value) return;
    setHelperError("");
    try { const data = await api.loadContacts(value); if (revision === groupId.current) setNumbers(data.contacts.map(contact => contact.phoneNumber).join(", ")); } catch (cause) { if (revision === groupId.current) setHelperError(message(cause)); }
  }
  async function send() {
    if (!enabled || sendLock.current) return;
    setSendError(""); setResult(null);
    try {
      if (selected.length && (loading || unitError)) throw new Error(loading ? "Wait for Wialon units to load." : unitError);
      const payload = api.prepareMessage(selected, numbers, text, channel);
      sendLock.current = true; setSending(true);
      setResult(await api.sendMessage(payload));
    } catch (cause) { setSendError(message(cause)); } finally { sendLock.current = false; setSending(false); }
  }
  const can = (permission: string) => !user || permitted(user, permission);
  const tabs: [Tab, string][] = [["send", "Send SMS"], ["contacts", "Contacts"], ...(can("reports") ? [["report", "Report"] as [Tab, string]] : []), ...(can("quota") || can("status") ? [["quota", "Quota"] as [Tab, string]] : [])];
  return <><div className="operations-toolbar sms-account-toolbar header"><div className="header-buttons"><span className="user-chip" id="user-chip">{user ? `${user.displayName || user.role} (${user.role})` : "Access not verified"}</span>{can("wialonReports") && <button id="wialon-reports-btn" className="back-btn" onClick={() => window.location.assign("/wialon-reports.html")}>Wialon Reports</button>}{can("maintenance") && <button id="maintenance-btn" className="back-btn" onClick={() => window.location.assign("/maintenance.html")}><ObserverIcon name="wrench" />Maintenance</button>}<button className="logout-btn" disabled={!enabled} onClick={async () => { if(!enabled)return;try { await api.logout(); window.location.assign("/login.html"); } catch (cause) { setLogoutError(message(cause)); } }}>Logout</button></div></div>{logoutError && <ErrorMessage text={logoutError} />}
    <div className="tabs operations-toolbar" role="tablist" aria-label="Messaging sections">{tabs.map(([value, label]) => <button key={value} className={`tab-btn${tab === value ? " active" : ""}`} role="tab" aria-selected={tab === value} aria-controls={`panel-${value}`} id={`sms-tab-${value}`} data-tab={value} onClick={() => setTab(value)}>{label}</button>)}</div>
    <fieldset className="workspace-readonly" disabled={!enabled}><div className={`operations-panel panel${tab === "send" ? " active" : ""}`} id="panel-send" role="tabpanel" aria-labelledby="sms-tab-send"><div className="row"><div><label htmlFor="send-channel">Channel</label><output id="send-channel" className="sms-fixed-channel">SMS</output></div><div><label htmlFor="send-group-picker">Load from saved group (optional)</label><select id="send-group-picker" value={group} onChange={event => void chooseGroup(event.target.value)}><option value="">— pick a group —</option>{groups.map(value => <option key={value} value={value}>{value}</option>)}</select></div><div hidden><label htmlFor="send-unit-picker">Related vehicle (optional)</label><select id="send-unit-picker" value={selected.length === 1 ? String(selected[0].id) : ""} onChange={() => {}}><option value="">— none —</option>{units.map(unit => <option key={unit.id} value={String(unit.id)} data-name={unit.name}>{unit.name} · {unit.deviceType || "—"}</option>)}</select><div className="hint">Tags this message to a car/device for the report.</div></div></div>
      <UnitTransfer units={units} selected={selected} onChange={setSelected} loading={loading} pending={pending || !enabled} error={enabled ? unitError : "Access is not verified. No units have been loaded."} refresh={() => void refresh()} />
      {helperError && <ErrorMessage text={helperError} />}<label htmlFor="send-numbers">Additional phone numbers (optional)</label><textarea id="send-numbers" rows={3} placeholder={"201000000000, 201100000000\nor one per line"} value={numbers} onChange={event => setNumbers(event.target.value)} /><div className="hint">Comma or newline separated. Egyptian formats accepted: 010..., 20..., +20..., 0020.... For WhatsApp, the number must have messaged this business number in the last 24h, or the account needs an approved message template for cold outreach.</div><label htmlFor="send-text">Message text</label><textarea id="send-text" rows={4} placeholder="Type the message..." value={text} onChange={event => setText(event.target.value)} /><button className="send-btn" disabled={sending} onClick={() => void send()}>Send</button><div id="send-result" aria-live="polite">{!sending&&!sendError&&!result&&<p className="empty-msg">No send attempted. Results appear after the messaging service responds.</p>}{sending && <div className="empty-msg">Sending...</div>}{sendError && <ErrorMessage text={sendError} />}{result && <><div className={`result-row ${result.sent > 0 ? "result-ok" : "result-fail"}`}><ObserverIcon name="message-square" /> {result.sent} sent, {result.failed} failed</div>{result.results.map((row, index) => <div key={index} className={`result-row ${row.success ? "result-ok" : "result-fail"}`}>{row.number} — {row.success ? "Submitted" : `Failed: ${displayMessage(row.error)}`}</div>)}</>}</div>
    </div>
    <Contacts enabled={enabled} active={tab === "contacts"} refresh={refresh} />{can("reports") && <Reports enabled={enabled} active={tab === "report"} />}{(can("quota") || can("status")) && <Quota enabled={enabled} active={tab === "quota"} canQuota={can("quota")} canStatus={can("status")} admin={user?.role === "admin"} />}</fieldset>
  </>;
}
function ErrorMessage({ text }: { text: string }) { return <div className="result-row result-fail" role="alert">{text}</div>; }

// EDIT BY NADA: Saved contacts preserve defaults, explicit deletion confirmation and helper refresh after creation.
function Contacts({ active, refresh, enabled }: { enabled:boolean; active: boolean; refresh: () => Promise<void> }) {
  const [contacts, setContacts] = useState<api.Contact[] | null>(null);
  const [name, setName] = useState(""); const [phoneNumber, setPhoneNumber] = useState(""); const [group, setGroup] = useState("General");
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const load = useCallback(async () => { if(!enabled)return;try { const data = await api.loadContacts(); setContacts(data.contacts); setError(""); } catch (cause) { setError(message(cause)); } }, [enabled]);
  useEffect(() => { if (active && enabled) { const timer = setTimeout(() => void load(), 0); return () => clearTimeout(timer); } }, [active, load, enabled]);
  async function add() {
    if(!enabled)return;
    if (!name.trim() || !phoneNumber.trim()) { window.alert("Name and phone number are required."); return; }
    setBusy(true); setError("");
    try { await api.addContact({ name: name.trim(), phoneNumber: phoneNumber.trim(), group: group.trim() || "General" }); setName(""); setPhoneNumber(""); await Promise.all([load(), refresh()]); } catch (cause) { setError(message(cause)); } finally { setBusy(false); }
  }
  async function remove(id: string) {
    if(!enabled)return;
    if (!window.confirm("Delete this contact?")) return;
    setBusy(true); setError(""); try { await api.deleteContact(id); await load(); } catch (cause) { setError(message(cause)); } finally { setBusy(false); }
  }
  return <div className={`operations-panel panel${active ? " active" : ""}`} id="panel-contacts" role="tabpanel" aria-labelledby="sms-tab-contacts"><p className="hint" style={{ marginBottom: 14 }}>Register a number (or a group of numbers) once, then reuse it from the Send tab.</p><div className="contact-form"><div><label htmlFor="contact-name">Name</label><input id="contact-name" placeholder="e.g. Ahmed Ops" value={name} onChange={event => setName(event.target.value)} /></div><div><label htmlFor="contact-phone">Phone number</label><input id="contact-phone" placeholder="201000000000" value={phoneNumber} onChange={event => setPhoneNumber(event.target.value)} /></div><div><label htmlFor="contact-group">Group</label><input id="contact-group" placeholder="e.g. Ops Team" value={group} onChange={event => setGroup(event.target.value)} /></div><div><button disabled={busy} onClick={() => void add()}>Add</button></div></div>{error && <ErrorMessage text={error} />}<div className="sms-table-wrap"><table><thead><tr><th>Name</th><th>Number</th><th>Group</th><th></th></tr></thead><tbody id="contacts-body">{(!contacts||!contacts.length)&&<tr><td colSpan={4}>{error?"Contacts are unavailable.":contacts?"No saved contacts yet.":active?"Loading contacts…":"Contact data is not loaded."}</td></tr>}{contacts?.map(contact => <tr key={contact._id}><td>{contact.name}</td><td>{contact.phoneNumber}</td><td>{contact.group}</td><td><button className="danger-btn" disabled={busy} onClick={() => void remove(contact._id)}>Delete</button></td></tr>)}</tbody></table></div><div id="contacts-empty" className="empty-msg" style={{ display: contacts?.length === 0 ? "block" : "none" }}>No saved contacts yet.</div></div>;
}

// EDIT BY NADA: Date overrides month and all six exports reuse precisely the existing report query and disposition flags.
function Reports({ active, enabled }: { active: boolean; enabled:boolean }) {
  const now = new Date(); const [filters, setFilters] = useState<api.Filters>({ date: "", month: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`, channel: "", source: "" });
  const [data, setData] = useState<api.Report | null>(null); const [error, setError] = useState(""); const revision = useRef(0); const currentFilters = useRef(filters);
  useEffect(() => { currentFilters.current = filters; }, [filters]);
  const load = useCallback(async (value: api.Filters) => { if(!enabled)return;const id = ++revision.current; setError(""); try { const result = await api.loadReport(value); if (id === revision.current) setData(result); } catch (cause) { if (id === revision.current) { setData(null); setError(message(cause)); } } }, [enabled]);
  useEffect(() => { if (active && enabled) { const timer = setTimeout(() => void load(currentFilters.current), 0); return () => clearTimeout(timer); } }, [active, load, enabled]);
  const field = (key: keyof api.Filters, value: string) => setFilters(previous => ({ ...previous, [key]: value }));
  return <div className={`operations-panel panel${active ? " active" : ""}`} id="panel-report" role="tabpanel" aria-labelledby="sms-tab-report"><div className="report-controls"><div><label htmlFor="report-date">Day (optional — overrides month)</label><input type="date" id="report-date" value={filters.date} onChange={event => field("date", event.target.value)} /></div><div><label htmlFor="report-month">Month</label><input type="month" id="report-month" value={filters.month} onChange={event => field("month", event.target.value)} /></div><div><label htmlFor="report-channel">Channel</label><select id="report-channel" value={filters.channel} onChange={event => field("channel", event.target.value)}><option value="">All (SMS + WhatsApp)</option><option value="sms">SMS only</option><option value="whatsapp">WhatsApp only</option></select></div><div><label htmlFor="report-source">Source</label><select id="report-source" value={filters.source} onChange={event => field("source", event.target.value)}><option value="">All sources</option><option value="manual">Manual (sent from this app)</option><option value="alert">Auto alert (Wialon offline detection)</option></select></div><div className="sms-filter-action"><button onClick={() => void load(filters)}>Filter</button></div><div className="sms-filter-action"><button className="secondary-btn" onClick={() => { const value = { ...filters, date: "" }; setFilters(value); void load(value); }}>Clear day</button></div></div>
    <div className="report-export-row" style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "10px 0 4px" }}><span className="sms-export-label">Export:</span>{([ ["xlsx", "en", false, "Excel (EN)"], ["xlsx", "ar", false, "Excel (AR)"], ["pdf", "en", false, "View PDF (EN)"], ["pdf", "ar", false, "View PDF (AR)"], ["pdf", "en", true, "Download PDF (EN)"], ["pdf", "ar", true, "Download PDF (AR)"] ] as const).map(([format, lang, download, label]) => <button key={label} className="secondary-btn" onClick={() => window.open(api.exportUrl(filters, format, lang, download), "_blank", "noopener")}>{label}</button>)}</div>
    {error && <ErrorMessage text={error} />}<div className="cards operations-stats">{[["report-total", data?.total, "Total Attempts"], ["report-sent", data?.totalSent, "Submitted"], ["report-failed", data?.totalFailed, "Failed"]].map(([id, count, label]) => <div key={id} className="card"><div className="num" id={String(id)}>{count ?? "-"}</div><div className="label">{label}</div></div>)}</div><div className="sms-table-wrap"><table><thead><tr>{["Date", "Mobile Number", "Device ID", "Vehicle", "Customer", "Channel", "Source", "Status"].map(label => <th key={label}>{label}</th>)}</tr></thead><tbody id="report-body">{(!data||!data.logs.length)&&<tr><td colSpan={8}>{error?"Message history is unavailable.":data?"No messages sent in this period.":active?"Loading message history…":"Message history is not loaded."}</td></tr>}{data?.logs.map((row, index) => <tr key={row._id ?? index}><td>{new Date(row.createdAt).toLocaleString()}</td><td>{row.receiverMSISDN}</td><td>{row.unitId || "-"}</td><td>{row.unitName || "-"}</td><td>{row.customerName || "-"}</td><td>{row.channel === "whatsapp" ? "WhatsApp" : "SMS"}</td><td>{row.source === "alert" ? "Auto (Wialon)" : "Manual"}</td><td><span className={`status-badge status-${row.status}`}>{row.status}</span></td></tr>)}</tbody></table></div><div id="report-empty" className="empty-msg" style={{ display: data?.logs.length === 0 ? "block" : "none" }}>No messages sent in this period.</div></div>;
}

// EDIT BY NADA: Quota and status load only with their established permissions; writes remain explicit and admin-only.
function Quota({ active, canQuota, canStatus, admin, enabled }: { enabled:boolean; active: boolean; canQuota: boolean; canStatus: boolean; admin: boolean }) {
  const [quotaLoaded,setQuotaLoaded]=useState(false);const [total, setTotal] = useState(""); const [renewal, setRenewal] = useState("11"); const [status, setStatus] = useState<api.Status | null>(null); const [ip, setIp] = useState("Not loaded"); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const refreshStatus = useCallback(async () => { if(!enabled)return;let data:api.Status;try{data=await api.loadStatus();}catch(cause){setIp("Unavailable");throw cause;} setStatus(data); try { const response = await api.loadServerIp(); setIp(response.outboundIp); } catch { setIp("Could not detect"); } }, [enabled]);
  useEffect(() => {
    if (!active || !enabled) return;
    let live = true;
    const timer = setTimeout(() => {
      setError("");
      if (canQuota) void api.loadQuota().then(data => { if (live) { setQuotaLoaded(true);setTotal(data.settings.totalContracted ? String(data.settings.totalContracted) : ""); setRenewal(String(data.settings.renewalDay || 11)); } }).catch(cause => { if (live) setError(message(cause)); });
      if (canStatus) void refreshStatus().catch(cause => { if (live) setError(message(cause)); });
    }, 0);
    return () => { live = false; clearTimeout(timer); };
  }, [active, canQuota, canStatus, refreshStatus, enabled]);
  async function save() { if(!admin||!enabled)return;setBusy(true); setError(""); try { await api.saveQuota({ totalContracted: total, renewalDay: renewal }); window.alert("Saved."); if (canStatus) await refreshStatus(); } catch (cause) { setError(message(cause)); } finally { setBusy(false); } }
  const pct = status && status.totalContracted > 0 ? Math.min(100, Math.round(status.usedThisCycle / status.totalContracted * 100)) : 0;
  const last = status?.lastMessage;
  return <div className={`operations-panel panel${active ? " active" : ""}`} id="panel-quota" role="tabpanel" aria-labelledby="sms-tab-quota">{error && <ErrorMessage text={error} />}<div className="quota-grid">{canStatus && <div className="quota-overview-card"><div className="gauge-wrap"><div className="gauge" id="quota-gauge" style={{ "--pct": pct, "--gauge-color": pct >= 90 ? "#d32f2f" : pct >= 70 ? "#f57c00" : "#2e7d32" } as CSSProperties}><div className="gauge-center"><div className="gauge-pct" id="quota-pct">{status ? `${pct}%` : "—"}</div><div className="gauge-label">Used</div></div></div></div><div className="quota-stats">{[["blue", "Sent Today", "status-today", status?.sentToday], ["orange", "Used This Cycle", "status-used", status?.usedThisCycle], ["green", "Remaining", "status-remaining", status?.remainingThisCycle]].map(([color, label, id, value]) => <div className="quota-stat" key={id}><span><span className={`dot dot-${color}`} />{label}</span><b id={String(id)}>{value ?? "-"}</b></div>)}</div><div className="hint" id="status-cycle-range" style={{ marginTop: 14 }}>{status && `Current cycle: ${new Date(status.cycle.start).toLocaleDateString()} → ${new Date(status.cycle.end).toLocaleDateString()} (renews on day ${status.cycle.renewalDay} of each month)`}</div></div>}
    {canQuota && <div className="quota-settings-card"><h3><ObserverIcon name="clipboard-list" />Quota settings</h3><label htmlFor="quota-total">Total contracted SMS (from Vodafone)</label><input type="number" id="quota-total" min="0" placeholder="e.g. 5000" value={total} onChange={event => setTotal(event.target.value)} disabled={!admin} /><label htmlFor="quota-renewal-day">Renewal day of month</label><input type="number" id="quota-renewal-day" min="1" max="28" placeholder="11" value={quotaLoaded?renewal:""} onChange={event => setRenewal(event.target.value)} disabled={!admin} /><div className="hint">The quota automatically resets every cycle starting this day each Gregorian month (default: 11th).</div>{admin ? <button style={{ marginTop: 16 }} onClick={() => void save()} id="quota-save-btn" disabled={busy}>Save</button> : <div className="admin-only-note" id="quota-admin-note">Only admins can change this.</div>}</div>}</div>
    {canStatus && <div className="quota-bottom-grid"><div className="quota-last-msg-card"><h3><ObserverIcon name="message-square" />Last message sent</h3><div id="status-last" className="empty-msg">{status ? last ? <div className="sms-table-wrap"><table><tbody>{[["Number", last.number], ["Text", last.text], ["Vehicle", last.unitName || "-"], ["Status", <span key="status" className={`status-badge status-${last.status}`}>{last.status}</span>], ["Sent At", new Date(last.sentAt).toLocaleString()], ["Sent By", last.sentBy]].map(([label, value]) => <tr key={String(label)}><th>{label}</th><td>{value}</td></tr>)}</tbody></table></div> : "No messages sent yet." : "Loading..."}</div></div><div className="ip-box"><b>Outbound Server IP</b> (give this to Vodafone as the &quot;trusted IP&quot; for the SMS-API account):<br /><br /><code id="server-ip">{ip}</code></div></div>}</div>;
}
