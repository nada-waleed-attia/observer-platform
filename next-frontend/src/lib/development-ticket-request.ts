// EDIT BY NADA: Development ticket ownership and request validation use explicit typed client errors, never fallback technician identities.
import type { DevelopmentAuthenticatedUser } from "./development-customer-session";

export type DevelopmentTicketOwner = { id: string; displayName: string };
export type ValidatedTechnicianRequest = { technicianId: string; visitDate: string; visitTime: string; problemDescription: string };

export class DevelopmentTicketRequestError extends Error {
  readonly status: 400 | 401 | 403 | 404 | 409;

  constructor(status: 400 | 401 | 403 | 404 | 409, message: string) {
    super(message);
    this.name = "DevelopmentTicketRequestError";
    this.status = status;
  }
}

export function requireDevelopmentTicketOwner(user: DevelopmentAuthenticatedUser | null | undefined): DevelopmentTicketOwner {
  if (!user) {
    throw new DevelopmentTicketRequestError(401, "Sign in to your Development employee account before taking ownership.");
  }
  if (user.role !== "admin") {
    throw new DevelopmentTicketRequestError(403, "An authenticated administrator is required to take ownership.");
  }
  if (typeof user.id !== "string" || !user.id.trim() ||
      typeof user.displayName !== "string" || !user.displayName.trim()) {
    throw new DevelopmentTicketRequestError(401, "A valid authenticated Technical Support employee identity is required to take ownership.");
  }
  return { id: user.id, displayName: user.displayName };
}

export function validateDevelopmentTechnicianRequest(value: { technicianId: unknown; visitDate: unknown; visitTime: unknown; problemDescription: unknown }): ValidatedTechnicianRequest {
  if (typeof value.technicianId !== "string" || !value.technicianId.trim() ||
      typeof value.visitDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value.visitDate) ||
      typeof value.visitTime !== "string" || !/^\d{2}:\d{2}$/.test(value.visitTime) ||
      typeof value.problemDescription !== "string" || !value.problemDescription.trim() || value.problemDescription.trim().length > 2000) {
    throw new DevelopmentTicketRequestError(400, "Select a technician, visit date and time, and enter a problem description.");
  }
  return { technicianId: value.technicianId.trim(), visitDate: value.visitDate, visitTime: value.visitTime, problemDescription: value.problemDescription.trim() };
}
