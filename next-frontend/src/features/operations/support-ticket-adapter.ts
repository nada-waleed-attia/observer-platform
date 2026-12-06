// EDIT BY NADA: Development submissions persist to a synthetic JSON store; other modes require the approved support integration.
import type { CustomerSupportTicket, CustomerSupportTicketAdapter, CustomerTicketCreateRequest, CustomerTicketDetailRecord, OfflineUnitReference, TicketDataResult } from "./support-ticket-contract";
import { isDevelopmentJsonMode } from "@/features/preview-data/PreviewDataProvider";
import { developmentJsonProvider } from "@/features/preview-data/developmentJsonProvider";

const unavailable = "Support Tickets integration has not been connected. No live units or tickets are available yet.";
export const customerSupportTicketAdapter: CustomerSupportTicketAdapter = {
  async editTicket(request) { return isDevelopmentJsonMode() ? developmentJsonProvider.editCustomerTicket(request) : { state: "integration_unavailable", data: null, message: "Ticket editing is unavailable until the customer support integration is connected." }; },
  async replyToTicket(ticketId, message) {
    if (!isDevelopmentJsonMode()) return { state: "integration_unavailable", data: null, message: unavailable };
    const response = await fetch("/api/development/support-tickets", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "reply_ticket", ticketId, message }) });
    const payload = await response.json();
    if (!response.ok) return { state: "error", data: null, message: payload.error ?? "The reply could not be saved." };
    window.dispatchEvent(new Event("observer:ticket-updated"));
    return developmentJsonProvider.loadCustomerTicketDetails(ticketId);
  },
  async listEligibleOfflineUnits(): Promise<TicketDataResult<OfflineUnitReference[]>> { if (isDevelopmentJsonMode()) return developmentJsonProvider.listEligibleOfflineUnits(); return { state: "integration_unavailable", data: [], message: unavailable }; },
  async listMyTickets(): Promise<TicketDataResult<CustomerSupportTicket[]>> { if (isDevelopmentJsonMode()) return developmentJsonProvider.listCustomerTickets(); return { state: "integration_unavailable", data: [], message: unavailable }; },
  async loadTicketDetails(ticketId: string): Promise<TicketDataResult<CustomerTicketDetailRecord | null>> { if (isDevelopmentJsonMode()) return developmentJsonProvider.loadCustomerTicketDetails(ticketId); return { state: "integration_unavailable", data: null, message: unavailable }; },
  async createTicket(request: CustomerTicketCreateRequest): Promise<TicketDataResult<CustomerSupportTicket | null>> { if (isDevelopmentJsonMode()) return developmentJsonProvider.createCustomerTicket(request); return { state: "integration_unavailable", data: null, message: "Ticket submission is not available until the approved customer support integration is connected." }; },
};
