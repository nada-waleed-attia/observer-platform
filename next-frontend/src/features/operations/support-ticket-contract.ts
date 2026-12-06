// EDIT BY NADA: Backend-neutral contracts for the customer Support Tickets UI; endpoint, payload, and notification transport approval remain pending.
export type CustomerTicketStatus = "new" | "working" | "onsite_request" | "resolved";
export type CustomerTicketPriority = "low" | "medium" | "high" | "critical";
export type DevelopmentWorkflowStep = "initial_check" | "customer_confirmation" | "send_to_technician";
export type SupportTicketNotificationEvent = "ticket_created" | "ticket_status_changed" | "ticket_onsite_assigned" | "ticket_resolved";
export type UnitRefreshResult = "online" | "offline" | "unavailable";
export type CustomerUnitResponse = "stopped" | "problem";
export type TicketClosureReason = "remote_recovered" | "intentional_stop" | "onsite_repaired" | "legacy";
export type TicketRepairReview = {
  status: "Waiting for Technician" | "Pending Review" | "Approved" | "Needs Rework" | "Resubmission Requested";
  technicianCompletedAt?: string;
  photoUrl?: string;
  repairNotes?: string;
  recordedById?: string;
  recordedByName?: string;
  reviewHistory: Array<{ decision: "Approved" | "Needs Rework"; reviewerId: string; reviewerName: string; decidedAt: string; reason?: string }>;
};
// EDIT BY NADA: Customer-contact evidence is recorded independently from Technical Support's internal onsite assessment.
export type CustomerContactMethod = "phone" | "whatsapp" | "email";
export type DevelopmentTechnicianRequest = { technicianId: string; technicianName: string; visitAt: string; problemDescription: string; status: "development_saved"; recordedAt: string; visitId?: string };
export type CustomerTicketUnitWorkflow = {
  unitId: string;
  checkMessageAttemptedAt?: string;
  checkMessageStatus?: "pending_integration";
  refreshResult?: UnitRefreshResult;
  refreshedAt?: string;
  lastMessageTime?: string;
  customerResponse?: CustomerUnitResponse;
  customerRespondedAt?: string;
  // EDIT BY NADA: Actual customer contact time is distinct from the server record timestamp.
  customerContactedAt?: string;
  customerContactMethod?: CustomerContactMethod;
  customerContactDetail?: string;
  customerContactNote?: string;
  customerResponseRecorderId?: string;
  customerResponseRecorderName?: string;
  // EDIT BY NADA: This is an explicitly recorded internal assessment, not a fabricated customer response.
  supportEscalationAt?: string;
  supportEscalationSource?: "technical_support_assessment";
  technicianRequest?: DevelopmentTechnicianRequest;
  waitingForCustomerAt?: string;
  followUpAt?: string;
  waitingNote?: string;
  repair?: TicketRepairReview;
};

 export type OfflineUnitReference = { id: string; name: string; identifier?: string; offlineSince: string; offlineDurationHours: number; eligible: boolean; unavailableReason?: string };
export type TechnicianReference = { id: string; displayName: string; phone?: string };
export type OnsiteAssignment = { technician?: TechnicianReference; visitAt?: string; locationLabel?: string; mapUrl?: string; agreementNote?: string };
export type TicketVisit = OnsiteAssignment & { id: string; unitIds: string[]; revision: number; createdAt: string };
export type SimulationDelivery = { id: string; channel: "device" | "technician"; targetId: string; status: "pending" | "delayed" | "failed" | "delivered" | "acknowledged"; attempt: number; updatedAt: string };
export type TicketSimulation = { enabled: true; units: Array<{ id: string; isOffline: boolean; lastMessageTime: string }>; deliveries: SimulationDelivery[] };
export type CustomerTicketEditRequest = { ticketId: string; title: string; unitIds: string[]; expectedEditVersion: number };
export type CustomerTicketEdit = { version: number; editedAt: string; editorId: string; editorName: string; before: { title: string; unitIds: string[] }; after: { title: string; unitIds: string[] } };
export type CustomerTicketActivity = { id: string; occurredAt: string; status?: CustomerTicketStatus; message?: string; customerVisible: boolean; notificationEvent?: SupportTicketNotificationEvent; onsite?: OnsiteAssignment };
export type CustomerSupportTicket = { id: string; ticketNumber: string; createdAt: string; unitIds: string[]; units: OfflineUnitReference[]; status: CustomerTicketStatus; priority?: CustomerTicketPriority; title?: string; description: string; activity: CustomerTicketActivity[]; onsite?: OnsiteAssignment; visits?: TicketVisit[]; simulation?: TicketSimulation; accountId?: string; accountName?: string; ownerId?: string | null; createdByUserId?: string; editVersion?: number; unitWorkflow?: CustomerTicketUnitWorkflow[]; skippedWorkflowSteps?: DevelopmentWorkflowStep[]; closureReason?: TicketClosureReason; customerUserId?: string; createdByAdminName?: string; createdByAdminId?: string; createdOnBehalfOfName?: string };
export type TicketDetailMessage = { senderName: string; senderRole: string; message: string; createdAt: string };
export type TicketDetailHistory = { action: string; byName: string; createdAt: string; details?: string };
export type CustomerTicketDetailRecord = { title: string; problem: string; conversation: TicketDetailMessage[]; activityHistory: TicketDetailHistory[] };
export type CustomerTicketCreateRequest = { unitIds: string[]; title: string; description?: string; priority?: CustomerTicketPriority };
export type PersistedCustomerTicket = {
  id: string;
  ticketNumber: string;
  createdAt: string;
  unitIds: string[];
  accountId: string;
  status: CustomerTicketStatus;
  priority: CustomerTicketPriority;
  title: string;
  description: string;
  accountName?: string;
  createdByUserId?: string;
  customerUserId?: string;
  createdByAdminId?: string;
  createdByAdminName?: string;
  createdOnBehalfOfName?: string;
  legacyBrowserId?: string;
  onsite?: OnsiteAssignment;
  visits?: TicketVisit[];
  simulation?: TicketSimulation;
  closureReason?: TicketClosureReason;
  messages?: TicketDetailMessage[];
  editVersion?: number;
  editHistory?: CustomerTicketEdit[];
  activity: Array<{ id: string; occurredAt: string; status: CustomerTicketStatus; message: string; customerVisible: boolean; actionKind?: string; notificationEvent?: SupportTicketNotificationEvent; actorId?: string; actorName?: string }>;
  ownerId: string | null;
  ownerName?: string;
  unitWorkflow?: CustomerTicketUnitWorkflow[];
  skippedWorkflowSteps?: DevelopmentWorkflowStep[];
};
export type TicketDataState = "ready" | "empty" | "error" | "integration_unavailable";
export type TicketDataResult<T> = { state: TicketDataState; data: T; message?: string; source?: "development-json" | "backend"; statusCode?: number };

export interface CustomerSupportTicketAdapter {
  editTicket(request: CustomerTicketEditRequest): Promise<TicketDataResult<CustomerSupportTicket | null>>;
  listEligibleOfflineUnits(): Promise<TicketDataResult<OfflineUnitReference[]>>;
  listMyTickets(): Promise<TicketDataResult<CustomerSupportTicket[]>>;
  loadTicketDetails(ticketId: string): Promise<TicketDataResult<CustomerTicketDetailRecord | null>>;
  createTicket(request: CustomerTicketCreateRequest): Promise<TicketDataResult<CustomerSupportTicket | null>>;
  replyToTicket(ticketId: string, message: string): Promise<TicketDataResult<CustomerTicketDetailRecord | null>>;
}
