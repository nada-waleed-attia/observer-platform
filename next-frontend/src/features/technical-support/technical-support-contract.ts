// EDIT BY NADA: Backend-neutral contracts for the internal Technical Support workspace; endpoint and permission contracts remain pending.
import type {
  CustomerSupportTicket,
  CustomerTicketActivity,
  CustomerTicketPriority,
  CustomerTicketStatus,
  DevelopmentWorkflowStep,
  OfflineUnitReference,
  TechnicianReference,
  TicketDataResult,
} from "@/features/operations/support-ticket-contract";
import type { LifecycleRequest } from "./ticket-lifecycle";
import type { SimulationRequest } from "./ticket-simulation";

export type TechnicalSupportStatus = CustomerTicketStatus;
export type TechnicalSupportPriority = CustomerTicketPriority;

export type SupportAccountReference = {
  id: string;
  name: string;
  reference?: string;
  customerName?: string;
  email?: string;
  customerUserId?: string;
};

export type TechnicalSupportUnitReference = OfflineUnitReference;

// EDIT BY NADA: This is a read-only frontend input model for Admin's prepared ticket request; it deliberately has no persistence endpoint.
export type AdminTicketCreationUnit = TechnicalSupportUnitReference & {
  accountId: string;
  isOffline: boolean;
  lastMessageTime?: string;
  noData?: boolean;
};

export type InternalSupportActionKind =
  | "ownership_taken"
  | "support_note"
  | "sms_prepared"
  | "remote_troubleshooting"
  | "onsite_requested"
  | "onsite_assigned"
  | "status_changed";

export type InternalSupportActivity = CustomerTicketActivity & {
  actionKind?: InternalSupportActionKind;
  actorId?: string;
  actorName?: string;
  visibility: "customer" | "internal";
};

export type InternalTechnicalSupportTicket = Omit<CustomerSupportTicket, "units" | "activity"> & {
  account: SupportAccountReference;
  units: TechnicalSupportUnitReference[];
  activity: InternalSupportActivity[];
  internalActions: InternalSupportActivity[];
  owner?: TechnicianReference;
  createdByAdminName?: string;
  createdOnBehalfOfName?: string;
  developmentOrigin?: "admin_on_behalf_mock";
};

export type AdminTicketCreationResult = TicketDataResult<InternalTechnicalSupportTicket | null> & { created?: boolean };

export type SupportWorkspaceData = {
  tickets: InternalTechnicalSupportTicket[];
  accounts: SupportAccountReference[];
  technicians: TechnicianReference[];
  supportEmployees?: TechnicianReference[];
  adminTicketCreation?: { customers: SupportAccountReference[]; units: AdminTicketCreationUnit[] };
};

export type TakeOwnershipRequest = { ticketId: string };
export type RecordSupportActionRequest = { ticketId: string; note: string; customerVisible: boolean };
export type SmsVerificationPreparation = { ticketId: string; unitIds: string[]; message: string };
export type RemoteTroubleshootingResult = "device_online" | "still_offline" | "unresolved";
export type RemoteTroubleshootingRequest = { ticketId: string; result: RemoteTroubleshootingResult; notes: string };
export type OnsiteAssignmentRequest = {
  ticketId: string;
  accountId: string;
  unitIds: string[];
  technicianId: string;
  visitDate: string;
  visitTime: string;
  customerLocation: string;
  mapUrl?: string;
  notes?: string;
};
// EDIT BY NADA: Development workflow skips and unit actions use the existing ticket PATCH route only.
export type UnitWorkflowRequest =
  | { action: "move_ticket"; ticketId: string; status: CustomerTicketStatus }
  | LifecycleRequest
  | SimulationRequest
  | { action: "refresh_recovery_status"; ticketId: string }
  | { action: "finish_recovered_ticket"; ticketId: string }
  // EDIT BY NADA: Reset is Development Admin-only and applies solely to the isolated synthetic ticket.
  | { action: "reset_test_workflow"; ticketId: string }
  | { action: "skip_workflow_step"; ticketId: string; step: DevelopmentWorkflowStep }
  | { action: "record_check_pending"; ticketId: string; unitId: string }
  | { action: "refresh_unit_status"; ticketId: string; unitId: string }
  // EDIT BY NADA: The browser supplies contact evidence only; the API records the authenticated employee identity.
  | { action: "record_customer_response"; ticketId: string; unitId: string; response: "stopped" | "problem"; contactMethod: "phone" | "whatsapp" | "email"; contactDetail: string; contactNote: string; contactDate: string }
  // EDIT BY NADA: Technical Support may explicitly document its own escalation assessment without attributing it to the customer.
  | { action: "record_support_escalation"; ticketId: string; unitId: string }
  | { action: "create_technician_request"; ticketId: string; unitId: string; technicianId: string; visitDate: string; visitTime: string; problemDescription: string };

export interface TechnicalSupportAdapter {
  loadWorkspace(): Promise<TicketDataResult<SupportWorkspaceData>>;
  takeOwnership(request: TakeOwnershipRequest): Promise<TicketDataResult<null>>;
  recordSupportAction(request: RecordSupportActionRequest): Promise<TicketDataResult<null>>;
  prepareVerificationSms(request: SmsVerificationPreparation): Promise<TicketDataResult<null>>;
  recordTroubleshooting(request: RemoteTroubleshootingRequest): Promise<TicketDataResult<null>>;
  requestOnsiteAssignment(request: OnsiteAssignmentRequest): Promise<TicketDataResult<null>>;
  updateUnitWorkflow(request: UnitWorkflowRequest): Promise<TicketDataResult<null>>;
  createAdminOnBehalfTicket(request: { customerUserId: string; accountId: string; unitIds: string[]; title: string; description: string; priority: TechnicalSupportPriority }): Promise<AdminTicketCreationResult>;
}

export const technicalSupportStatuses: readonly TechnicalSupportStatus[] = ["new", "working", "onsite_request", "resolved"];
