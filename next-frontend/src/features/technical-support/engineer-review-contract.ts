// EDIT BY NADA: Proposed per-unit Engineer Review shapes; photo transport, reviewer authority, and persistence require Backend/Mobile approval.
import type { TicketDataResult } from "@/features/operations/support-ticket-contract";

export type EngineerReviewStatus =
  | "Waiting for Technician"
  | "Completed by Technician"
  | "Pending Review"
  | "Resubmission Requested"
  | "Resubmitted — Pending Review"
  | "Approved"
  | "Needs Rework";

export type EngineerReviewDecision = "Approved" | "Needs Rework";

export type EngineerReviewDecisionRecord = {
  decision: EngineerReviewDecision;
  reviewerId: string | null;
  reviewerName: string | null;
  decidedAt: string;
  reason?: string;
};

export type EngineerReviewVisit = {
  id: string;
  ticketId: string;
  ticketNumber: string;
  accountId: string;
  accountName: string;
  customerName?: string;
  technicianId: string;
  technicianName: string;
  visitDate: string;
  visitTime: string;
  locationLabel: string;
  mapUrl?: string;
  ticketStatusBeforeReview: "new" | "working" | "onsite_request" | "resolved";
  unitIds: string[];
};

export type EngineerReviewUnit = {
  id: string;
  visitId: string;
  ticketId: string;
  ticketNumber: string;
  accountId: string;
  accountName: string;
  customerName?: string;
  technicianId: string;
  technicianName: string;
  visitDate: string;
  visitTime: string;
  locationLabel: string;
  mapUrl?: string;
  ticketStatusBeforeReview: EngineerReviewVisit["ticketStatusBeforeReview"];
  unitId: string;
  unitName: string;
  ownerId?: string | null;
  recordedById?: string;
  unitIdentifier?: string;
  status: EngineerReviewStatus;
  technicianCompletedAt?: string;
  photoUrl?: string;
  repairNotes?: string;
  reviewHistory: EngineerReviewDecisionRecord[];
};

export type EngineerReviewWorkspaceData = {
  visits: EngineerReviewVisit[];
  units: EngineerReviewUnit[];
};

export type EngineerReviewDecisionRequest = {
  unitReviewId: string;
  decision: EngineerReviewDecision;
  reason?: string;
};

export interface EngineerReviewAdapter {
  loadWorkspace(): Promise<TicketDataResult<EngineerReviewWorkspaceData>>;
  recordDecision(request: EngineerReviewDecisionRequest): Promise<TicketDataResult<EngineerReviewWorkspaceData>>;
  requestResubmission(unitReviewId: string, reason: string): Promise<TicketDataResult<EngineerReviewWorkspaceData>>;
  resetDevelopmentWorkspace(): Promise<TicketDataResult<EngineerReviewWorkspaceData>>;
}
