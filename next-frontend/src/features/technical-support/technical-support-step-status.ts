// EDIT BY NADA: Keep Step 4 completion tied to actual eligible-unit assignments.
export type Step4WorkflowUnit = {
  customerResponse?: "stopped" | "problem";
  supportEscalationAt?: string;
  technicianRequest?: unknown;
};

export type Step4Status = "blocked" | "no_technician_required" | "active" | "completed";

export function getStep4State<T extends Step4WorkflowUnit>(
  prerequisitesComplete: boolean,
  offlineUnits: readonly T[],
): { status: Step4Status; technicianUnits: T[] } {
  const technicianUnits = offlineUnits.filter(
    (unit) => unit.customerResponse === "problem" || Boolean(unit.supportEscalationAt),
  );
  if (!prerequisitesComplete) return { status: "blocked", technicianUnits };
  if (technicianUnits.length === 0) return { status: "no_technician_required", technicianUnits };
  if (technicianUnits.every((unit) => Boolean(unit.technicianRequest))) {
    return { status: "completed", technicianUnits };
  }
  return { status: "active", technicianUnits };
}
