"use client";
import { useState, type FormEvent } from "react";
import type { InternalTechnicalSupportTicket } from "./technical-support-contract";
import type { TechnicianReference, TicketVisit } from "@/features/operations/support-ticket-contract";
import { useDevelopmentSessionUser } from "@/features/auth/development-session";
import { canHandleSupport, canManageWorkforce } from "./workforce";
import { ticketVisits } from "./ticket-visits";
import { technicalSupportAdapter } from "./technical-support-adapter";
import { cairoDateTime } from "./cairo-time";

export default function TicketManagementPanel({ ticket, technicians, employees, onUpdated }: { ticket: InternalTechnicalSupportTicket; technicians: TechnicianReference[]; employees: TechnicianReference[]; onUpdated: () => void }) {
  const user = useDevelopmentSessionUser();
  const [employeeId, setEmployeeId] = useState(""), [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  const allowed = canHandleSupport(user) && (ticket.owner?.id === user?.id || canManageWorkforce(user));
  if (!allowed || !ticket.owner || ticket.status === "resolved" || ticket.id === "SYN-TICKET-900") return null;
  const transfer = async (event: FormEvent) => {
    event.preventDefault(); if (busy || !employeeId || !reason.trim()) return;
    setBusy(true); setMessage("");
    try {
      const result = await technicalSupportAdapter.updateUnitWorkflow({ action: "transfer_ticket", ticketId: ticket.id, employeeId, reason: reason.trim(), expectedOwnerId: ticket.owner!.id });
      if (result.state !== "ready") throw new Error(result.message);
      setMessage("Responsibility transferred. The previous owner can no longer edit the support workflow."); setReason(""); onUpdated();
    } catch (error) { setMessage(error instanceof Error ? error.message : "The transfer could not be saved."); }
    finally { setBusy(false); }
  };
  return <section className="ts-management-panel">
    <h3>Manage responsibility &amp; visits</h3>
    <details><summary>Transfer ticket responsibility</summary><form className="ts-action-form" onSubmit={event => void transfer(event)}>
      <label><span>New support owner</span><select required value={employeeId} onChange={event => setEmployeeId(event.target.value)} disabled={busy}><option value="">Select employee…</option>{employees.filter(person => person.id !== ticket.owner?.id).map(person => <option key={person.id} value={person.id}>{person.displayName}</option>)}</select></label>
      <label><span>Reason</span><input required maxLength={1000} value={reason} onChange={event => setReason(event.target.value)} disabled={busy} /></label>
      <button type="submit" disabled={busy || !employeeId || !reason.trim()}>Transfer responsibility</button>
    </form></details>
    {ticketVisits(ticket).map(visit => <VisitEditor key={`${visit.id}:${visit.revision}`} visit={visit} ticket={ticket} technicians={technicians} disabled={ticket.owner?.id !== user?.id} onUpdated={onUpdated} />)}
    {message ? <p role="status">{message}</p> : null}
  </section>;
}

function VisitEditor({ visit, ticket, technicians, disabled, onUpdated }: { visit: TicketVisit; ticket: InternalTechnicalSupportTicket; technicians: TechnicianReference[]; disabled: boolean; onUpdated: () => void }) {
  const local = visit.visitAt ? cairoDateTime(visit.visitAt) : "";
  const [technicianId, setTechnicianId] = useState(visit.technician?.id ?? ""), [date, setDate] = useState(local.slice(0, 10)), [time, setTime] = useState(local.slice(11));
  const [location, setLocation] = useState(visit.locationLabel ?? ""), [map, setMap] = useState(visit.mapUrl ?? ""), [agreement, setAgreement] = useState(visit.agreementNote ?? ""), [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  const locked = disabled || visit.unitIds.some(id => ticket.unitWorkflow?.some(item => item.unitId === id && ["Approved", "Pending Review"].includes(item.repair?.status ?? "")));
  const submit = async (event: FormEvent) => {
    event.preventDefault(); if (busy || locked) return; setBusy(true); setMessage("");
    try {
      const result = await technicalSupportAdapter.updateUnitWorkflow({ action: "reschedule_visit", ticketId: ticket.id, visitId: visit.id, expectedRevision: visit.revision, technicianId, visitDate: date, visitTime: time, locationLabel: location, agreementNote: agreement, reason, mapUrl: map });
      if (result.state !== "ready") throw new Error(result.message);
      setMessage("Visit updated. The previous details and change reason are recorded in history."); onUpdated();
    } catch (error) { setMessage(error instanceof Error ? error.message : "The visit could not be updated."); }
    finally { setBusy(false); }
  };
  return <details className="ts-visit-editor"><summary>Change visit · {visit.unitIds.length} units · {visit.technician?.displayName} · {local.replace("T", " ")}</summary>
    {locked ? <p>Visit changes are available to its support owner before a report is pending review or approved.</p> : <form className="ts-action-form" onSubmit={event => void submit(event)}>
      <label><span>Technician</span><select required value={technicianId} onChange={event => setTechnicianId(event.target.value)} disabled={busy}>{technicians.map(person => <option key={person.id} value={person.id}>{person.displayName}</option>)}</select></label>
      <label><span>Visit date</span><input type="date" required value={date} onChange={event => setDate(event.target.value)} disabled={busy} /></label>
      <label><span>Visit time — Cairo</span><input type="time" required value={time} onChange={event => setTime(event.target.value)} disabled={busy} /></label>
      <label><span>Location</span><input required maxLength={300} value={location} onChange={event => setLocation(event.target.value)} disabled={busy} /></label>
      <label><span>Map link</span><input type="url" value={map} onChange={event => setMap(event.target.value)} disabled={busy} /></label>
      <label><span>Updated customer agreement</span><input required maxLength={1000} value={agreement} onChange={event => setAgreement(event.target.value)} disabled={busy} /></label>
      <label className="ts-wide"><span>Change reason</span><textarea required maxLength={1000} value={reason} onChange={event => setReason(event.target.value)} disabled={busy} /></label>
      <button type="submit" disabled={busy || !reason.trim()}>Save visit changes</button>
    </form>}{message ? <p role="status">{message}</p> : null}
  </details>;
}
