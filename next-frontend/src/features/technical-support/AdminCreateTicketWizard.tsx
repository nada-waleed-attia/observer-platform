"use client";
// EDIT BY NADA: Admin-only wizard that creates shared Development tickets through the authenticated ticket service.
import { useMemo, useRef, useState } from "react";
import type { CustomerTicketPriority } from "@/features/operations/support-ticket-contract";
import type { AdminTicketCreationUnit, SupportAccountReference } from "./technical-support-contract";
import { adminTicketPriorities, eligibleUnitsForCustomer, validateAdminPreparedTicket } from "./admin-ticket-creation-model";

type Step = 1 | 2 | 3 | 4;
const priorityLabels: Record<CustomerTicketPriority, string> = { low: "Low", medium: "Medium", high: "High", critical: "Critical" };
type CreatedAdminTicketNotice = { ticketId: string; ticketReference: string; ticketNumber: string; ticketTitle: string; createdAt: string; accountName: string; customerName: string; customerUserId: string };

type AdminCreateTicketWizardProps = {
  customers: SupportAccountReference[];
  units: AdminTicketCreationUnit[];
  onCreate: (request: { customerUserId: string; accountId: string; unitIds: string[]; title: string; description: string; priority: CustomerTicketPriority }) => Promise<{ message?: string; state: string; created?: boolean; ticketReference?: string; ticket?: { id: string; title?: string; createdAt: string; accountName?: string } }>;
  onCreated: (ticket: CreatedAdminTicketNotice) => void;
  initiallyOpen?: boolean;
  hideTrigger?: boolean;
  onClose?: () => void;
  loading?: boolean;
  loadError?: string;
};

export default function AdminCreateTicketWizard({ customers, units, onCreate, onCreated, initiallyOpen = false, hideTrigger = false, onClose, loading = false, loadError = "" }: AdminCreateTicketWizardProps) {
  const [open, setOpen] = useState(initiallyOpen);
  const [step, setStep] = useState<Step>(1);
  const [customerId, setCustomerId] = useState("");
  const [unitIds, setUnitIds] = useState<string[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<CustomerTicketPriority>("medium");
  const [notice, setNotice] = useState("");
  const [creating, setCreating] = useState(false);
  const creationInProgress = useRef(false);
  const customer = customers.find((item) => item.id === customerId);
  const eligibleUnits = useMemo(() => eligibleUnitsForCustomer(units, customerId), [units, customerId]);
  const selectedUnits = eligibleUnits.filter((unit) => unitIds.includes(unit.id));
  const reset = () => { setStep(1); setCustomerId(""); setUnitIds([]); setTitle(""); setDescription(""); setPriority("medium"); setNotice(""); };
  const close = () => { setOpen(false); reset(); onClose?.(); };
  const startWorkflow = () => { reset(); setOpen(true); };
  const next = () => {
    if (step === 1 && !customer) { setNotice("Select a customer account to continue."); return; }
    if (step === 2 && !selectedUnits.length) { setNotice("Select at least one eligible offline unit to continue."); return; }
    if (step === 3) { const issue = validateAdminPreparedTicket({ customer, units: selectedUnits, title, description, priority }); if (issue) { setNotice(issue); return; } }
    setNotice(""); setStep((current) => Math.min(4, current + 1) as Step);
  };
  const prepare = async () => {
    if (creationInProgress.current) return;
    const issue = validateAdminPreparedTicket({ customer, units: selectedUnits, title, description, priority });
    if (issue) { setNotice(issue); return; }
    if (!customer?.email || !customer.customerUserId) { setNotice("The selected Development customer has no mapped email identity."); return; }
    creationInProgress.current = true;
    setCreating(true);
    try {
      const result = await onCreate({ customerUserId: customer.customerUserId, accountId: customerId, unitIds, title, description, priority });
      if (result.state === "ready" && result.created === true && result.ticketReference?.trim() && result.ticket?.id.trim() && result.ticket.createdAt) {
        const createdTicket = {
          ticketId: result.ticket.id,
          ticketReference: result.ticketReference,
          ticketNumber: result.ticketReference,
          ticketTitle: result.ticket.title ?? title.trim(),
          createdAt: result.ticket.createdAt,
          accountName: result.ticket.accountName ?? customer.customerName ?? customer.name,
          customerName: customer.customerName ?? customer.name,
          customerUserId: customer.customerUserId,
        };
        onCreated(createdTicket);
        close();
      } else {
        setNotice(result.message ?? "The ticket could not be created.");
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The ticket could not be created.");
    } finally { creationInProgress.current = false; setCreating(false); }
  };
  return <section className="ts-admin-create" aria-labelledby="admin-create-ticket-title">
    <div><p>ADMIN TOOLS</p><h2 id="admin-create-ticket-title">Create ticket on behalf of customer</h2><span>Create a ticket for the selected customer and affected units.</span></div>
    {!hideTrigger ? <button type="button" disabled={creating} onClick={startWorkflow}>Create ticket for customer</button> : null}
    {open ? <div className="ts-admin-create__overlay" role="dialog" aria-modal="true" aria-labelledby="admin-ticket-wizard-title">
      <section className="ts-admin-create__dialog">
        <header><div><p>ADMIN REQUEST PREPARATION</p><h2 id="admin-ticket-wizard-title">Create ticket on behalf of customer</h2></div><button type="button" aria-label="Close" disabled={creating} onClick={close}>×</button></header>
        <ol aria-label="Ticket preparation steps">{["Customer", "Units", "Details", "Review"].map((label, index) => <li className={step === index + 1 ? "is-current" : step > index + 1 ? "is-done" : ""} key={label}>{index + 1}. {label}</li>)}</ol>
        {loadError ? <p className="ts-admin-create__notice" role="alert">{loadError}</p> : loading ? <p className="ts-admin-create__notice" role="status">Loading customers and eligible offline units…</p> : <>
          {step === 1 ? <label>Customer account<select value={customerId} onChange={(event) => { setCustomerId(event.target.value); setUnitIds([]); }}><option value="">Select customer…</option>{customers.map((item) => <option value={item.id} key={item.id}>{item.customerName ?? item.name}{item.email ? ` — ${item.email}` : ""}</option>)}</select></label> : null}
          {step === 2 ? <section><h3>Eligible offline units</h3><p>Only units offline for more than 24 hours are available. Online, exactly-24-hour, and unknown-status units are excluded.</p>{eligibleUnits.length ? <div className="ts-admin-create__units">{eligibleUnits.map((unit) => <label key={unit.id}><input type="checkbox" checked={unitIds.includes(unit.id)} onChange={() => setUnitIds((current) => current.includes(unit.id) ? current.filter((id) => id !== unit.id) : [...current, unit.id])} /> <span><strong>{unit.name}</strong><small>{unit.identifier ?? unit.id} · offline {unit.offlineDurationHours}h · last message {unit.lastMessageTime ?? unit.offlineSince}</small></span></label>)}</div> : <p className="ts-admin-create__empty">No eligible offline units are available for this customer.</p>}</section> : null}
          {step === 3 ? <section className="ts-admin-create__fields"><label>Ticket title<input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} /></label><label>Description<textarea value={description} onChange={(event) => setDescription(event.target.value)} /></label><label>Priority<select value={priority} onChange={(event) => setPriority(event.target.value as CustomerTicketPriority)}>{adminTicketPriorities.map((item) => <option key={item} value={item}>{priorityLabels[item]}</option>)}</select></label></section> : null}
          {step === 4 ? <section className="ts-admin-create__review"><h3>Review ticket</h3><dl><dt>Customer</dt><dd>{customer?.name}</dd><dt>Units</dt><dd>{selectedUnits.map((unit) => `${unit.name} (${unit.identifier ?? unit.id})`).join(", ")}</dd><dt>Title</dt><dd>{title}</dd><dt>Description</dt><dd>{description}</dd><dt>Priority</dt><dd>{priorityLabels[priority]}</dd></dl><p>The ticket will appear in the customer workspace and the support queue. External message delivery remains pending integration.</p></section> : null}
        </>}
        {notice ? <p className="ts-admin-create__notice" role="status">{notice}</p> : null}
        <footer><button type="button" disabled={creating} onClick={step === 1 ? close : () => { setNotice(""); setStep((current) => (current - 1) as Step); }}>{step === 1 ? "Cancel" : "Back"}</button>{loadError ? null : step === 4 ? <button type="button" disabled={creating || loading} onClick={() => void prepare()}>{creating ? "Creating…" : "Create ticket"}</button> : <button type="button" disabled={creating || loading} onClick={next}>Continue</button>}</footer>
      </section>
    </div> : null}
  </section>;
}
