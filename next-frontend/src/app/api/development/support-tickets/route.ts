// EDIT BY NADA: Keep Development ticket reads and writes behind the verified local customer session.
import { NextResponse, type NextRequest } from "next/server";
import { createSubmittedSupportTicket, listCustomerSupportTickets, takeSubmittedSupportTicketOwnership, updateSubmittedSupportTicketWorkflow, updateSubmittedTicketRecovery, updateSubmittedTicketLifecycle, importLegacyAdminTicket, moveSubmittedSupportTicket, addTicketReply } from "@/lib/support-ticket-json-store";
import { developmentSessionCookieName, isDevelopmentCustomerSessionEnabled, readDevelopmentSession } from "@/lib/development-customer-session";
import { DevelopmentTicketRequestError } from "@/lib/development-ticket-request";
import { readDevelopmentWorkflowSkips, skipDevelopmentWorkflowStep } from "@/lib/development-workflow-skips";
import { readDevelopmentTestTicket, resetDevelopmentTestWorkflow, takeDevelopmentTestTicketOwnership, updateDevelopmentTestWorkflow, updateDevelopmentTestRecovery } from "@/lib/development-test-workflow-store";
import { finishRecoveredTicket, refreshTicketRecovery } from "@/features/technical-support/ticket-recovery";
import { applyTicketLifecycle, finishApprovedRepairs } from "@/features/technical-support/ticket-lifecycle";
import testTechnicians from "../../../../../integration/json/technical-support-test-technicians.json";
import { createTicketSimulation, updateSubmittedTicketSimulation } from "@/lib/support-ticket-json-store";
import { editSubmittedCustomerTicket } from "@/lib/support-ticket-json-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function developmentOnly() {
  return isDevelopmentCustomerSessionEnabled();
}

function hasSameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function GET(request: NextRequest) {
  if (!developmentOnly()) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const user = readDevelopmentSession(request.cookies.get(developmentSessionCookieName)?.value);
  if (!user) return NextResponse.json({ error: "Sign in to your Development customer account." }, { status: 401 });
  try {
    const tickets = await listCustomerSupportTickets(user);
    const testTicket = await readDevelopmentTestTicket(user);
    const workflowSkips = user.role === "admin" ? await readDevelopmentWorkflowSkips() : {};
    return NextResponse.json({ tickets: testTicket ? [...tickets, testTicket] : tickets, workflowSkips }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json({ error: "Saved support tickets could not be loaded." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  if (!developmentOnly()) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (!hasSameOrigin(request)) {
    return NextResponse.json({ error: "The local support-ticket request origin is invalid." }, { status: 403 });
  }
  const user = readDevelopmentSession(request.cookies.get(developmentSessionCookieName)?.value);
  if (!user) return NextResponse.json({ error: "Sign in to your Development customer account." }, { status: 401 });
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "The support-ticket request body must be valid JSON." }, { status: 400 });
  }
  try {
    if (payload && typeof payload === "object" && "action" in payload && payload.action === "create_simulation_ticket") return NextResponse.json({ ticket: await createTicketSimulation(user) }, { status: 201, headers: { "Cache-Control": "no-store" } });
    if (payload && typeof payload === "object" && "action" in payload && payload.action === "import_legacy_admin_ticket") {
      const ticket = await importLegacyAdminTicket("ticket" in payload ? payload.ticket : null, user);
      return NextResponse.json({ ticket }, { headers: { "Cache-Control": "no-store" } });
    }
    const ticket = await createSubmittedSupportTicket(payload, user);
    return NextResponse.json({ ticket }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof DevelopmentTicketRequestError) return NextResponse.json({ error: error.message }, { status: error.status });
    const message = error instanceof Error ? error.message : "The support ticket could not be saved.";
    const status = message.startsWith("Choose eligible") || message.startsWith("One or more") ||
      message.startsWith("The signed-in") || message.startsWith("The selected units") ||
      message.startsWith("A support ticket") ? 400 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function PATCH(request: NextRequest) {
  if (!developmentOnly()) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (!hasSameOrigin(request)) {
    return NextResponse.json({ error: "The local support-ticket request origin is invalid." }, { status: 403 });
  }
  const user = readDevelopmentSession(request.cookies.get(developmentSessionCookieName)?.value);
  if (!user) return NextResponse.json({ error: "Sign in to your Development employee account." }, { status: 401 });
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "The support-ticket request body must be valid JSON." }, { status: 400 });
  }
  try {
    const payloadRecord = typeof payload === "object" && payload !== null ? payload as Record<string, unknown> : null;
    if (payloadRecord?.action === "edit_customer_ticket") return NextResponse.json({ ticket: await editSubmittedCustomerTicket(payloadRecord, user) }, { headers: { "Cache-Control": "no-store" } });
    if (payloadRecord?.action === "reply_ticket") {
      const ticket = await addTicketReply(payloadRecord.ticketId, payloadRecord.message, user);
      return NextResponse.json({ ticket }, { headers: { "Cache-Control": "no-store" } });
    }
    if (user.role !== "admin") return NextResponse.json({ error: "An authenticated administrator is required." }, { status: 403 });
    if (payloadRecord && ["simulate_delivery", "simulate_connectivity"].includes(String(payloadRecord.action))) return NextResponse.json({ ticket: await updateSubmittedTicketSimulation(payloadRecord, user) }, { headers: { "Cache-Control": "no-store" } });
    if (payloadRecord?.action === "move_ticket") {
      const ticket = await moveSubmittedSupportTicket(payloadRecord.ticketId, payloadRecord.status, user);
      return NextResponse.json({ ticket }, { headers: { "Cache-Control": "no-store" } });
    }
    if (payloadRecord && ["record_group_confirmation", "close_no_fault", "assign_technician_group", "record_technician_completion", "record_engineer_decision", "request_repair_resubmission", "transfer_ticket", "reschedule_visit"].includes(String(payloadRecord.action))) {
      const ticket = payloadRecord.ticketId === "SYN-TICKET-900"
        ? await updateDevelopmentTestRecovery(payloadRecord.ticketId, user, (stored, units) => applyTicketLifecycle(stored, payloadRecord, user, units, testTechnicians.technicians), ["record_engineer_decision", "request_repair_resubmission"].includes(String(payloadRecord.action)))
        : await updateSubmittedTicketLifecycle(payloadRecord, user);
      return NextResponse.json({ ticket }, { headers: { "Cache-Control": "no-store" } });
    }
    if (payloadRecord?.action === "refresh_recovery_status" || payloadRecord?.action === "finish_recovered_ticket") {
      const update = payloadRecord.ticketId === "SYN-TICKET-900" ? updateDevelopmentTestRecovery : updateSubmittedTicketRecovery;
      const operation = payloadRecord.action === "finish_recovered_ticket" ? finishRecoveredTicket : refreshTicketRecovery;
      const ticket = await update(payloadRecord.ticketId, user, (stored, units) => { operation(stored, { id: user.id, displayName: user.displayName }, units); finishApprovedRepairs(stored, user, units); });
      return NextResponse.json({ ticket }, { headers: { "Cache-Control": "no-store" } });
    }
    if (payloadRecord?.action === "reset_test_workflow") {
      const ticket = await resetDevelopmentTestWorkflow(payloadRecord.ticketId, user);
      return NextResponse.json({ ticket, message: "Test workflow history and test assignments were reset." }, { headers: { "Cache-Control": "no-store" } });
    }
    if (payloadRecord?.action === "skip_workflow_step") {
      const skippedWorkflowSteps = await skipDevelopmentWorkflowStep(payloadRecord.ticketId, payloadRecord.step, user);
      return NextResponse.json({ ticketId: payloadRecord.ticketId, skippedWorkflowSteps }, { headers: { "Cache-Control": "no-store" } });
    }
    const isTestTicket = payloadRecord?.ticketId === "SYN-TICKET-900";
    const ticket = isTestTicket
      ? (payloadRecord && "action" in payloadRecord ? await updateDevelopmentTestWorkflow(payloadRecord, user) : await takeDevelopmentTestTicketOwnership(payloadRecord?.ticketId, user))
      : (payloadRecord && "action" in payloadRecord ? await updateSubmittedSupportTicketWorkflow(payloadRecord, user) : await takeSubmittedSupportTicketOwnership(payloadRecord?.ticketId, user));
    return NextResponse.json({ ticket }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof DevelopmentTicketRequestError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    const message = error instanceof Error ? error.message : "The ticket could not be accepted.";
    const status = message.startsWith("The selected") || message.startsWith("Only New") || message.startsWith("Take ownership") || message.startsWith("Record the check") || message.includes("required") || message.includes("already recorded") || message.includes("invalid") ? 400 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
