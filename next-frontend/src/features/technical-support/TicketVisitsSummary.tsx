import type { CustomerSupportTicket } from "@/features/operations/support-ticket-contract";
import { ticketVisits } from "./ticket-visits";
export default function TicketVisitsSummary({ ticket }: { ticket: CustomerSupportTicket }) {
  const visits = ticketVisits(ticket);
  return <div className="ts-visit-summaries">{visits.map((visit, index) => <section key={visit.id} className="ts-visit-summary">
    <h4>Visit {index + 1} · {visit.unitIds.length} units</h4>
    <p><strong>{visit.technician?.displayName}</strong> · {visit.visitAt ? new Date(visit.visitAt).toLocaleString("en-GB", { timeZone: "Africa/Cairo" }) : "Date not recorded"} · Cairo time</p>
    <p>{visit.locationLabel ?? "Location not recorded"}</p>
    <details><summary>Units in this visit</summary><ul>{visit.unitIds.map(id => <li key={id}>{ticket.units.find(unit => unit.id === id)?.name ?? id}</li>)}</ul></details>
    {visit.mapUrl ? <a href={visit.mapUrl} target="_blank" rel="noreferrer">Open map</a> : null}
  </section>)}</div>;
}
