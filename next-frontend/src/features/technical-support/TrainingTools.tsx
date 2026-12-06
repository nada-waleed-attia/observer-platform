"use client";
import { useState } from "react";
import { useDevelopmentSessionUser } from "@/features/auth/development-session";
import { canHandleSupport, trainingEmployees, workflowRole } from "./workforce";
import { technicalSupportAdapter } from "./technical-support-adapter";
import type { InternalTechnicalSupportTicket } from "./technical-support-contract";
import type { SimulationDelivery } from "@/features/operations/support-ticket-contract";
import { ticketVisits } from "./ticket-visits";

export function TrainingTools({ onCreated }: { onCreated: (id: string) => void }) {
  const user = useDevelopmentSessionUser();
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const create = async () => {
    if (busy) return; setBusy(true); setError("");
    try {
      const response = await fetch("/api/development/support-tickets", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "create_simulation_ticket" }) });
      const payload = await response.json();
      if (!response.ok || !payload.ticket?.id) throw new Error(payload.error ?? "The simulation could not be created.");
      window.dispatchEvent(new Event("observer:ticket-updated")); onCreated(payload.ticket.id);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not start training."); }
    finally { setBusy(false); }
  };
  return <details className="ts-training-tools"><summary>Training workspace · your task: {workflowRole(user)}</summary>
    <p>Practice with a separate simulation ticket. Message delivery and device communication in these scenarios are simulated.</p>
    {canHandleSupport(user) ? <button type="button" disabled={busy} onClick={() => void create()}>{busy ? "Creating…" : "Start a new simulation"}</button> : null}
    <p>Use Employee sign-in with these Development accounts. Shared training password: <code>ObserverDemo12!</code></p>
    <ul>{trainingEmployees.map(employee => <li key={employee.id}><strong>{employee.displayName}</strong> · {employee.email} · {employee.task}{employee.technicianId ? ` (Synthetic Technician ${employee.technicianId === "SYN-TECH-002" ? "Two" : "One"})` : ""}</li>)}</ul>
    {error ? <p role="alert">{error}</p> : null}
  </details>;
}

export function TicketSimulationPanel({ ticket, onUpdated }: { ticket: InternalTechnicalSupportTicket; onUpdated: () => void }) {
  const user = useDevelopmentSessionUser();
  const [selected, setSelected] = useState<string[]>(ticket.unitIds), [result, setResult] = useState<SimulationDelivery["status"]>("delivered");
  const [visitId, setVisitId] = useState(""), [techResult, setTechResult] = useState<SimulationDelivery["status"]>("delivered");
  const [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  if (process.env.NODE_ENV !== "development" || process.env.NEXT_PUBLIC_OBSERVER_TRAINING_WORKSPACE !== "true" || !ticket.simulation) return null;
  const allowed = ticket.owner?.id === user?.id && canHandleSupport(user) && ticket.status !== "resolved";
  const visits = ticketVisits(ticket), targetVisit = visits.some(visit => visit.id === visitId) ? visitId : visits[0]?.id;
  const run = async (request: Parameters<typeof technicalSupportAdapter.updateUnitWorkflow>[0]) => {
    if (busy || !allowed) return; setBusy(true); setMessage("");
    try { const saved = await technicalSupportAdapter.updateUnitWorkflow(request); if (saved.state !== "ready") throw new Error(saved.message); setMessage(saved.message ?? "Simulation saved."); onUpdated(); }
    catch (cause) { setMessage(cause instanceof Error ? cause.message : "The scenario failed."); }
    finally { setBusy(false); }
  };
  return <details className="ts-simulation-panel"><summary>SIMULATION ONLY · delivery &amp; device scenarios</summary>
    <p>These controls affect this simulation ticket only. No real command, SMS or technician notification is sent. Run Step 2 first to record check attempts.</p>
    <div className="ts-simulation-units" role="region" aria-label="Simulation units" tabIndex={0}>{ticket.units.map(unit => <label key={unit.id}><input type="checkbox" checked={selected.includes(unit.id)} disabled={busy || !allowed} onChange={event => setSelected(current => event.target.checked ? [...current, unit.id] : current.filter(id => id !== unit.id))} /><span>{unit.name} · {ticket.simulation?.units.find(item => item.id === unit.id)?.isOffline ? "Offline" : "Online"} · device message: {ticket.simulation?.deliveries.find(item => item.channel === "device" && item.targetId === unit.id)?.status ?? "not attempted"}</span></label>)}</div>
    <label>Device message result<select value={result} onChange={event => setResult(event.target.value as typeof result)} disabled={busy || !allowed}>{["pending", "delayed", "failed", "delivered"].map(value => <option key={value}>{value}</option>)}</select></label>
    <div className="ts-simulation-actions"><button disabled={busy || !allowed || !selected.length} onClick={() => void run({ action: "simulate_delivery", ticketId: ticket.id, channel: "device", targetIds: selected, result })}>Simulate send / retry</button><button disabled={busy || !allowed || !selected.length} onClick={() => void run({ action: "simulate_connectivity", ticketId: ticket.id, unitIds: selected, online: true })}>Simulate recovered Online</button><button disabled={busy || !allowed || !selected.length} onClick={() => void run({ action: "simulate_connectivity", ticketId: ticket.id, unitIds: selected, online: false })}>Simulate still Offline</button></div>
    {targetVisit ? <div className="ts-simulation-visit"><label>Visit<select value={targetVisit} onChange={event => setVisitId(event.target.value)} disabled={busy || !allowed}>{visits.map(visit => <option key={visit.id} value={visit.id}>{visit.technician?.displayName} · {visit.unitIds.length} units · {visit.visitAt}</option>)}</select></label><label>Technician delivery result<select value={techResult} onChange={event => setTechResult(event.target.value as typeof techResult)} disabled={busy || !allowed}>{["pending", "delayed", "failed", "delivered", "acknowledged"].map(value => <option key={value}>{value}</option>)}</select></label><p>Current: {ticket.simulation.deliveries.find(item => item.channel === "technician" && item.targetId === targetVisit)?.status ?? "not delivered"}</p><button disabled={busy || !allowed} onClick={() => void run({ action: "simulate_delivery", ticketId: ticket.id, channel: "technician", targetIds: [targetVisit], result: techResult })}>Apply technician scenario</button></div> : null}
    {message ? <p role="status">{message}</p> : null}
  </details>;
}
