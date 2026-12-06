"use client";
import { useState, type FormEvent } from "react";
import type { InternalTechnicalSupportTicket } from "./technical-support-contract";
import type { ConfirmationResponse, LifecycleRequest } from "./ticket-lifecycle";
import { cairoInstant } from "./cairo-time";

export type ConfirmationDetails = Omit<Extract<LifecycleRequest, { action: "record_group_confirmation" }>, "action" | "ticketId">;
export default function CustomerConfirmationPanel({ ticket, units, busy, disabled, onSave }: { ticket: InternalTechnicalSupportTicket; units: InternalTechnicalSupportTicket["units"]; busy: boolean; disabled: boolean; onSave: (details: ConfirmationDetails) => Promise<void> }) {
  const previous = ticket.unitWorkflow?.find(item => item.customerContactMethod);
  const [contactMethod, setContactMethod] = useState<"" | "phone" | "whatsapp" | "email">(previous?.customerContactMethod ?? "");
  const [contactDetail, setContactDetail] = useState(previous?.customerContactDetail ?? "");
  const [response, setResponse] = useState<"" | ConfirmationResponse>("");
  const [exceptions, setExceptions] = useState<Record<string, ConfirmationResponse | "">>({});
  const [contactDate, setContactDate] = useState(new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" }));
  const [note, setNote] = useState("");
  const [followUp, setFollowUp] = useState("");
  const [error, setError] = useState("");
  const responses = units.map(unit => ({ unitId: unit.id, response: exceptions[unit.id] || response }));
  const waiting = responses.some(item => item.response === "no_reply");
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError("");
    if (!contactMethod || responses.some(item => !item.response)) return;
    try { void onSave({ responses: responses as ConfirmationDetails["responses"], contactMethod, contactDetail, contactNote: note, contactDate, ...(waiting ? { followUpAt: cairoInstant(followUp) } : {}) }); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Choose a valid follow-up time."); }
  };
  return <form className="ts-action-form ts-customer-confirmation-form" onSubmit={submit}>
    <label><span>Contact Method</span><select required value={contactMethod} onChange={event => { setContactMethod(event.target.value as typeof contactMethod); setContactDetail(""); }} disabled={disabled || busy}><option value="">Select contact method…</option><option value="phone">Phone</option><option value="whatsapp">WhatsApp</option><option value="email">Email</option></select></label>
    {contactMethod ? <label><span>{contactMethod === "email" ? "Email Address" : contactMethod === "whatsapp" ? "WhatsApp Number" : "Phone Number"}</span><input required type={contactMethod === "email" ? "email" : "tel"} maxLength={200} value={contactDetail} onChange={event => setContactDetail(event.target.value)} disabled={disabled || busy} /></label> : null}
    <label><span>Customer Response — all units</span><select required value={response} onChange={event => setResponse(event.target.value as typeof response)} disabled={disabled || busy}><option value="">Select actual response…</option><option value="stopped">Units are intentionally stopped</option><option value="problem">Customer reports an actual problem</option><option value="no_reply">Customer did not reply — follow up</option></select></label>
    <label><span>Contact Date</span><input required type="date" value={contactDate} max={new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" })} onChange={event => setContactDate(event.target.value)} disabled={disabled || busy} /></label>
    <details className="ts-wide ts-unit-exceptions"><summary>Different responses for some units ({units.length})</summary><div className="ts-unit-exceptions-scroll" role="region" aria-label="Unit response exceptions" tabIndex={0}>{units.map(unit => <label key={unit.id}><span>{unit.name}</span><select value={exceptions[unit.id] ?? ""} onChange={event => setExceptions(current => ({ ...current, [unit.id]: event.target.value as ConfirmationResponse | "" }))} disabled={disabled || busy}><option value="">Use response for all units</option><option value="stopped">Intentionally stopped</option><option value="problem">Actual problem</option><option value="no_reply">No reply</option></select></label>)}</div></details>
    {waiting ? <label className="ts-wide"><span>Next follow-up — Cairo time</span><input required type="datetime-local" value={followUp} onChange={event => setFollowUp(event.target.value)} disabled={disabled || busy} /></label> : null}
    <label className="ts-wide"><span>Contact notes / Problem Description</span><textarea required minLength={3} maxLength={1000} value={note} onChange={event => setNote(event.target.value)} disabled={disabled || busy} /></label>
    {error ? <p className="ts-wide" role="alert">{error}</p> : null}
    <button type="submit" disabled={disabled || busy || !units.length || !contactMethod || !contactDetail.trim() || responses.some(item => !item.response) || note.trim().length < 3 || (waiting && !followUp)}>{busy ? "Saving…" : "Confirm"}</button>
  </form>;
}
