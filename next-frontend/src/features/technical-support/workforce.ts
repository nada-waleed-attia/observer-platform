import type { CustomerTicketUnitWorkflow } from "@/features/operations/support-ticket-contract";

type Identity = { id: string; role?: string } | null | undefined;
export const trainingEmployees = [
  { id: "SYN-USER-WORKFLOW-SUPPORT", displayName: "Demo Support", email: "demo.support@observer.test", task: "support", technicianId: undefined },
  { id: "SYN-USER-WORKFLOW-TECH", displayName: "Demo Technician", email: "demo.technician@observer.test", task: "technician", technicianId: "SYN-TECH-001" },
  { id: "SYN-USER-WORKFLOW-TECH2", displayName: "Demo Technician Two", email: "demo.technician2@observer.test", task: "technician", technicianId: "SYN-TECH-002" },
  { id: "SYN-USER-WORKFLOW-REVIEW", displayName: "Demo Reviewer", email: "demo.reviewer@observer.test", task: "reviewer", technicianId: undefined },
] as const;
export function workflowRole(user: Identity) {
  if (!user?.id || user.role === "customer") return "customer";
  return trainingEmployees.find(employee => employee.id === user.id)?.task ?? "manager";
}
export const canHandleSupport = (user: Identity) => ["manager", "support"].includes(workflowRole(user));
export const canManageWorkforce = (user: Identity) => workflowRole(user) === "manager";
export function canRecordRepair(ticket: { ownerId?: string | null }, item: CustomerTicketUnitWorkflow, user: Identity) {
  if (!user || !item.technicianRequest) return false;
  const employee = trainingEmployees.find(person => person.id === user.id);
  return workflowRole(user) === "technician" ? employee?.technicianId === item.technicianRequest.technicianId : canHandleSupport(user) && ticket.ownerId === user.id;
}
export function canReviewRepair(ticket: { ownerId?: string | null }, item: CustomerTicketUnitWorkflow, user: Identity) {
  return Boolean(user && ["manager", "reviewer"].includes(workflowRole(user)) && user.id !== ticket.ownerId && user.id !== item.repair?.recordedById && item.repair?.status === "Pending Review");
}
export function canReadWorkflowTicket(ticket: { status: string; unitWorkflow?: CustomerTicketUnitWorkflow[] }, user: Identity) {
  const task = workflowRole(user);
  if (task === "customer") return false;
  if (task === "reviewer") return Boolean(ticket.unitWorkflow?.some(item => item.technicianRequest));
  if (task === "technician") return Boolean(ticket.unitWorkflow?.some(item => item.technicianRequest?.technicianId === trainingEmployees.find(person => person.id === user?.id)?.technicianId));
  return true;
}
