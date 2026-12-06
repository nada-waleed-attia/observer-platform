"use client";
// EDIT BY NADA: React port of public/assets/sms-unit-transfer.js; only Move/Remove/Clear commit recipient changes.
import { useEffect, useState } from "react";
import { phone, type Unit } from "./sms-api";
type Props = { units: Unit[]; selected: Unit[]; onChange: (units: Unit[]) => void; loading: boolean; pending: boolean; error: string; refresh: () => void };
const key = (unit: Unit) => String(unit.id);
const statusOf = (unit: Unit) => typeof unit.isOffline === "boolean" ? unit.isOffline ? "offline" : "online" : ["online", "offline"].includes(unit.status.toLowerCase()) ? unit.status.toLowerCase() : "";
export default function UnitTransfer({ units, selected, onChange, loading, pending, error, refresh }: Props) {
  const [availableSearch, setAvailableSearch] = useState("");
  const [selectedSearch, setSelectedSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [availableMarks, setAvailableMarks] = useState<string[]>([]);
  const [selectedMarks, setSelectedMarks] = useState<string[]>([]);
  const [feedback, setFeedback] = useState("");
  // EDIT BY NADA: Discard stale marks after refresh so vanished recipients cannot silently reappear marked later.
  useEffect(() => {
    const timer = setTimeout(() => {
      const chosen = new Set(selected.map(key));
      setAvailableMarks(values => { const next = values.filter(id => units.some(unit => key(unit) === id) && !chosen.has(id)); return next.length === values.length ? values : next; });
      setSelectedMarks(values => { const next = values.filter(id => chosen.has(id)); return next.length === values.length ? values : next; });
    }, 0);
    return () => clearTimeout(timer);
  }, [units, selected]);
  const selectedIds = new Set(selected.map(key));
  const available = units.filter(unit => !selectedIds.has(key(unit)));
  const markedAvailable = availableMarks.filter(id => available.some(unit => key(unit) === id));
  const markedSelected = selectedMarks.filter(id => selectedIds.has(id));
  const phase = loading ? "loading" : pending ? "pending" : error ? "error" : "connected";
  const ready = phase === "connected";
  const missing = selected.filter(unit => !phone(unit.mobileNumber)).length;
  const matches = (unit: Unit, search: string) => [unit.name, unit.id, unit.deviceType, unit.accountGroup, unit.serialNumber, unit.mobileNumber].join(" ").toLowerCase().includes(search.trim().toLowerCase());
  const visibleAvailable = available.filter(unit => matches(unit, availableSearch) && (status === "all" || statusOf(unit) === status));
  const visibleSelected = selected.filter(unit => matches(unit, selectedSearch));
  function toggle(id: string, checked: boolean, pane: "available" | "selected") {
    const set = pane === "available" ? setAvailableMarks : setSelectedMarks;
    set(values => checked ? [...new Set([...values, id])] : values.filter(value => value !== id));
  }
  function pane(which: "available" | "selected") {
    const chosen = which === "selected", records = chosen ? selected : available, rows = chosen ? visibleSelected : visibleAvailable, marks = chosen ? markedSelected : markedAvailable;
    const checked = rows.filter(unit => marks.includes(key(unit))).length;
    return <section className={`sms-transfer-pane${chosen ? " sms-transfer-chosen" : ""}`} aria-label={chosen ? "Selected units" : "Available units"}>
      <div className="sms-transfer-heading"><h4>{chosen ? "Selected units" : "Available units"}</h4><span data-count={which} role="status">{chosen ? selected.length : `${rows.length} / ${records.length}`}</span>{chosen && <button type="button" data-clear disabled={!selected.length} onClick={() => { onChange([]); setSelectedMarks([]); setFeedback("Selected units cleared."); }}>Clear all</button>}</div>
      <div className={`sms-transfer-tools${chosen ? " sms-transfer-selected-search" : ""}`}><label><span>{chosen ? "Search selected units" : "Search available units"}</span><input type="search" data-search={which} placeholder={chosen ? "Search selected…" : "Search units…"} autoComplete="off" value={chosen ? selectedSearch : availableSearch} disabled={chosen ? !selected.length : !ready} onChange={event => (chosen ? setSelectedSearch : setAvailableSearch)(event.target.value)} /></label>{!chosen && <label><span>Connection status</span><select data-status value={status} disabled={!ready} onChange={event => setStatus(event.target.value)}><option value="all">All statuses</option><option value="offline">Offline</option><option value="online">Online</option></select></label>}</div>
      <label className="sms-transfer-checkall"><input type="checkbox" data-all={which} checked={rows.length > 0 && checked === rows.length} ref={node => { if (node) node.indeterminate = checked > 0 && checked < rows.length; }} disabled={!rows.length || (!chosen && !ready)} onChange={event => { for (const unit of rows) toggle(key(unit), event.target.checked, which); }} />Select all shown<span data-marked={which}>{marks.length} marked</span></label>
      <div className="sms-transfer-list" data-list={which} role="group" aria-label={chosen ? "Selected unit recipients" : "Available units to move"} aria-busy={loading}>
        {!chosen && !ready ? <div className="sms-transfer-empty"><strong>{loading ? "Loading units…" : error ? "Unable to load units" : "Waiting for Wialon"}</strong><span>{error || (loading ? "Please wait." : "Units, device types and SIMs will appear after connection.")}</span></div> : !rows.length ? <p className="sms-transfer-empty">{chosen && !selected.length ? "Move units here to add them to this message." : records.length ? "No units match these filters." : chosen ? "No selected units." : "No more available units."}</p> : rows.map(unit => <label key={key(unit)} className="sms-transfer-row"><input type="checkbox" data-transfer-id={key(unit)} data-pane={which} checked={marks.includes(key(unit))} aria-label={`${chosen ? "Mark for removal: " : "Mark to move: "}${unit.name}`} onChange={event => toggle(key(unit), event.target.checked, which)} /><span className="sms-transfer-copy"><strong>{unit.name || key(unit)}</strong><small>{unit.deviceType || "—"} · {unit.accountGroup || "—"}</small><small className="sms-transfer-sim">{unit.mobileNumber ? `SIM: ${unit.mobileNumber}` : "SIM number missing"}</small></span>{statusOf(unit) && <span className="sms-transfer-status" data-status={statusOf(unit)}>{statusOf(unit) === "offline" ? "Offline" : "Online"}</span>}</label>)}
      </div>
    </section>;
  }
  return <section className="sms-live-picker" aria-label="Wialon unit recipients"><div className="sms-live-toolbar"><h3>Unit recipients</h3><button type="button" disabled={loading} onClick={refresh}>Refresh units</button></div><p>Mark units on the left, then Move them to Selected units.</p><span className="sms-live-connection" data-state={phase} hidden /><div className="sms-transfer" data-state={phase}>{pane("available")}<div className="sms-transfer-actions"><button type="button" data-move disabled={!ready || !markedAvailable.length} onClick={() => { onChange([...selected, ...markedAvailable.map(id => available.find(unit => key(unit) === id)!).filter(Boolean)]); setAvailableMarks([]); setFeedback(`${markedAvailable.length} unit${markedAvailable.length === 1 ? "" : "s"} moved to Selected units.`); }}>Move{markedAvailable.length ? ` (${markedAvailable.length})` : ""} <span aria-hidden="true">→</span></button><button type="button" data-remove disabled={!markedSelected.length} onClick={() => { onChange(selected.filter(unit => !markedSelected.includes(key(unit)))); setSelectedMarks([]); setFeedback(`${markedSelected.length} unit${markedSelected.length === 1 ? "" : "s"} removed.`); }}><span aria-hidden="true">←</span> Remove</button></div>{pane("selected")}<p className="sms-transfer-feedback" role="status" aria-live="polite">{feedback}</p></div><p className="sms-live-notice" role="status" hidden={!missing}>{missing} selected unit(s) have no valid SIM. Review or remove them before sending.</p></section>;
}
