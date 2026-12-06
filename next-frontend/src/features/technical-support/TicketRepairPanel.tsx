"use client";
import { useRef, useState, type FormEvent } from "react";
import type { InternalTechnicalSupportTicket } from "./technical-support-contract";
import { canRecordRepair } from "./workforce";
import { technicalSupportAdapter } from "./technical-support-adapter";
import { useDevelopmentSessionUser } from "@/features/auth/development-session";

export default function TicketRepairPanel({ ticket, onUpdated }: { ticket: InternalTechnicalSupportTicket; onUpdated: () => void }) {
  const user = useDevelopmentSessionUser();
  const assigned = ticket.unitWorkflow?.filter(item => ticket.unitIds.includes(item.unitId) && item.technicianRequest) ?? [];
  const allApproved = assigned.length > 0 && assigned.every(item => item.repair?.status === "Approved");
  const pending = ticket.units.filter(unit => { const item = ticket.unitWorkflow?.find(entry => entry.unitId === unit.id); return item && canRecordRepair({ ownerId: ticket.owner?.id }, item, user) && item.technicianRequest && item.repair?.status !== "Approved" && item.repair?.status !== "Pending Review"; });
  const [selected, setSelected] = useState("");
  const [notes, setNotes] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  const unitId = pending.some(unit => unit.id === selected) ? selected : pending[0]?.id ?? "";
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (busy || !unitId || !photo || !notes.trim()) return;
    setBusy(true); setMessage("");
    try {
      const form = new FormData(); form.set("ticketId", ticket.id); form.set("unitId", unitId); form.set("photo", photo);
      const response = await fetch("/api/development/support-tickets/photo", { method: "POST", body: form });
      const payload = await response.json();
      if (!response.ok || typeof payload.photoUrl !== "string") throw new Error(payload.error ?? "The photo could not be uploaded.");
      const result = await technicalSupportAdapter.updateUnitWorkflow({ action: "record_technician_completion", ticketId: ticket.id, unitIds: [unitId], repairNotes: notes, photoUrl: payload.photoUrl });
      if (result.state !== "ready") throw new Error(result.message);
      setMessage("Repair report saved. This unit is awaiting Engineer Review."); setNotes(""); setPhoto(null); if (fileInput.current) fileInput.current.value = ""; onUpdated();
    } catch (error) { setMessage(error instanceof Error ? error.message : "The repair report could not be saved."); }
    finally { setBusy(false); }
  };
  if (ticket.status !== "onsite_request") return null;
  return <section className="ts-repair-panel">
    <h4>Technician reports &amp; review</h4>
    {allApproved ? <p role="status">All repair reviews are approved. Use Refresh Status in Step 3 to verify current communication. The ticket closes when the repaired units are confirmed Online.</p> : null}
    <div className="ts-repair-unit-statuses" role="region" aria-label="Repair status per unit" tabIndex={0}>{ticket.units.filter(unit => ticket.unitWorkflow?.some(item => item.unitId === unit.id && item.technicianRequest)).map(unit => <p key={unit.id}><strong>{unit.name}</strong><span>{ticket.unitWorkflow?.find(item => item.unitId === unit.id)?.repair?.status ?? "Waiting for Technician"}</span></p>)}</div>
    {pending.length > 0 ? <details><summary>Record technician report</summary><p>Record actual evidence received from the assigned technician. The employee recording it is included in the history.</p><form className="ts-action-form ts-technician-report-form" onSubmit={event => void submit(event)}>
      <label><span>Unit</span><select value={unitId} onChange={event => { setSelected(event.target.value); setNotes(""); setPhoto(null); if (fileInput.current) fileInput.current.value = ""; }} disabled={busy}>{pending.map(unit => <option key={unit.id} value={unit.id}>{unit.name}</option>)}</select></label>
      <label><span>Repair photo — PNG, JPEG or WebP, up to 2 MB</span><input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" required disabled={busy} onChange={event => { const file = event.target.files?.[0]; if (file && file.size > 2_000_000) { setMessage("Choose a photo no larger than 2 MB."); setPhoto(null); event.target.value = ""; } else setPhoto(file ?? null); }} /></label>
      <label className="ts-wide"><span>Actual repair notes</span><textarea required minLength={3} maxLength={2000} value={notes} onChange={event => setNotes(event.target.value)} disabled={busy} /></label>
      <button type="submit" disabled={busy || !photo || notes.trim().length < 3}>{busy ? "Saving…" : "Submit for Engineer Review"}</button>
    </form></details> : <p>Review submitted reports below in Engineer Review. Closure also requires current Online communication from every repaired unit.</p>}
    <a href="#engineer-review">Open Engineer Review</a>
    {message ? <p role="status">{message}</p> : null}
  </section>;
}
