"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { CustomerSupportTicket, OfflineUnitReference } from "./support-ticket-contract";
import { customerSupportTicketAdapter } from "./support-ticket-adapter";

export default function CustomerTicketEditor({ ticket: initialTicket, onSaved, onConflict, onCancel }: { ticket: CustomerSupportTicket; onSaved: (ticket: CustomerSupportTicket) => void; onConflict: (message: string) => void; onCancel: () => void }) {
  const [ticket] = useState(initialTicket);
  const [title, setTitle] = useState(ticket.title ?? ticket.description);
  const [selected, setSelected] = useState([...ticket.unitIds]);
  const [eligible, setEligible] = useState<OfflineUnitReference[]>([]);
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const inFlight = useRef(false), alive = useRef(true);
  const loadUnits = async () => {
    setLoading(true); setError("");
    try {
      const result = await customerSupportTicketAdapter.listEligibleOfflineUnits();
      if (result.state !== "ready" && result.state !== "empty") throw new Error(result.message ?? "Available units could not be loaded.");
      if (alive.current) { setEligible(result.data); setSelected(current => current.filter(id => ticket.unitIds.includes(id) || result.data.some(unit => unit.id === id))); }
    } catch (cause) { if (alive.current) setError(cause instanceof Error ? cause.message : "Available units could not be loaded."); }
    finally { if (alive.current) setLoading(false); }
  };
  useEffect(() => {
    alive.current = true;
    let active = true;
    void customerSupportTicketAdapter.listEligibleOfflineUnits().then(result => {
      if (!active) return;
      if (result.state === "ready" || result.state === "empty") setEligible(result.data);
      else setError(result.message ?? "Available units could not be loaded. You can still edit the title or keep existing units.");
      setLoading(false);
    }, () => { if (active) { setError("Available units could not be loaded. Retry to add more units."); setLoading(false); } });
    return () => { active = false; alive.current = false; };
  }, []);
  const candidates = [...ticket.units, ...eligible.filter(unit => !ticket.unitIds.includes(unit.id))];
  const changed = title.trim() !== (ticket.title ?? ticket.description) || selected.length !== ticket.unitIds.length || selected.some(id => !ticket.unitIds.includes(id));
  const submit = async (event: FormEvent) => {
    event.preventDefault(); if (inFlight.current || !changed || !selected.length || !title.trim()) return;
    inFlight.current = true; setBusy(true); setError("");
    try {
      const result = await customerSupportTicketAdapter.editTicket({ ticketId: ticket.id, title: title.trim(), unitIds: selected, expectedEditVersion: ticket.editVersion ?? 0 });
      if (!alive.current) return;
      if (result.state !== "ready" || !result.data) {
        if (result.statusCode === 409) { onConflict(result.message ?? "The ticket changed. Reload its latest details."); return; }
        throw new Error(result.message ?? "The ticket changes could not be saved.");
      }
      onSaved(result.data);
    } catch (cause) { if (alive.current) setError(cause instanceof Error ? cause.message : "The ticket changes could not be saved."); }
    finally { inFlight.current = false; if (alive.current) setBusy(false); }
  };
  return <form className="ticket-detail-edit customer-ticket-editor" aria-labelledby="customer-ticket-editor-title" onSubmit={event => void submit(event)}>
    <h3 id="customer-ticket-editor-title">Edit ticket</h3>
    <p>You can change the title and units while this ticket is New and has not been accepted by support. Changes are recorded in its history.</p>
    <label>Problem title<input required maxLength={200} value={title} onChange={event => setTitle(event.target.value)} disabled={busy} /></label>
    <fieldset disabled={busy}><legend>Ticket units · {selected.length} selected{!loading ? ` / ${candidates.length} available` : " · Loading available units…"}</legend><p>Keep or remove existing units. Newly added units must be offline for more than 24 hours.</p>
      <div className="customer-ticket-edit-units" role="region" aria-label="Edit ticket units" tabIndex={0}>{candidates.map(unit => <label key={unit.id} className={selected.includes(unit.id) ? "is-selected" : ""}><input type="checkbox" checked={selected.includes(unit.id)} disabled={!selected.includes(unit.id) && selected.length >= 25} onChange={event => setSelected(current => event.target.checked ? [...current, unit.id] : current.filter(id => id !== unit.id))} /><span><strong>{unit.name}</strong><small>{unit.identifier ?? unit.id} · {ticket.unitIds.includes(unit.id) ? "Already in this ticket" : "Eligible to add"}</small></span></label>)}</div>
    </fieldset>
    <button type="button" className="ticket-secondary-action" disabled={busy || loading} onClick={() => void loadUnits()}>{loading ? "Loading available units…" : "Refresh available units"}</button>
    {error ? <p className="operations-form-error" role="alert">{error}</p> : null}
    <div><button type="button" className="ticket-secondary-action" disabled={busy} onClick={onCancel}>Cancel</button><button type="submit" disabled={busy || !changed || !selected.length || !title.trim()}>{busy ? "Saving…" : "Save changes"}</button></div>
  </form>;
}
