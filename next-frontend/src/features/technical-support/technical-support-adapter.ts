// EDIT BY NADA: Development ownership actions persist through the JSON provider; unapproved live actions remain unavailable.
import type { TicketDataResult } from "@/features/operations/support-ticket-contract";
import type { SupportWorkspaceData, TakeOwnershipRequest, TechnicalSupportAdapter, UnitWorkflowRequest } from "./technical-support-contract";
import { isDevelopmentJsonMode } from "@/features/preview-data/PreviewDataProvider";
import { developmentJsonProvider, unavailableFixtureMutation } from "@/features/preview-data/developmentJsonProvider";

const unavailableMessage = "Technical Support integration is not connected. No live tickets, accounts, units or technicians are available.";
const actionUnavailable = (action: string): TicketDataResult<null> => ({
  state: "integration_unavailable",
  data: null,
  message: `${action} was not saved because the approved Technical Support integration is not connected.`,
});

export const technicalSupportAdapter: TechnicalSupportAdapter = {
  async loadWorkspace(): Promise<TicketDataResult<SupportWorkspaceData>> {
    if (isDevelopmentJsonMode()) return developmentJsonProvider.loadTechnicalSupportWorkspace();
    return {
      state: "integration_unavailable",
      data: { tickets: [], accounts: [], technicians: [] },
      message: unavailableMessage,
    };
  },
  async takeOwnership(request: TakeOwnershipRequest) { return isDevelopmentJsonMode() ? developmentJsonProvider.takeCustomerTicketOwnership(request.ticketId) : actionUnavailable("Ticket ownership"); },
  async recordSupportAction() { return isDevelopmentJsonMode() ? actionUnavailable(unavailableFixtureMutation("Recording a support action").message) : actionUnavailable("Support action"); },
  async prepareVerificationSms() { return isDevelopmentJsonMode() ? actionUnavailable(unavailableFixtureMutation("Preparing SMS").message) : actionUnavailable("SMS preparation"); },
  async recordTroubleshooting() { return isDevelopmentJsonMode() ? actionUnavailable(unavailableFixtureMutation("Recording troubleshooting").message) : actionUnavailable("Troubleshooting result"); },
  async requestOnsiteAssignment() { return isDevelopmentJsonMode() ? actionUnavailable(unavailableFixtureMutation("Requesting onsite assignment").message) : actionUnavailable("Onsite request"); },
  async updateUnitWorkflow(request: UnitWorkflowRequest) { return isDevelopmentJsonMode() ? developmentJsonProvider.updateTechnicalTicketUnitWorkflow(request) : actionUnavailable("Unit workflow"); },
  async createAdminOnBehalfTicket(request) { return isDevelopmentJsonMode() ? developmentJsonProvider.createAdminOnBehalfTicket(request) : { state: "integration_unavailable", data: null, message: unavailableMessage }; },
};
