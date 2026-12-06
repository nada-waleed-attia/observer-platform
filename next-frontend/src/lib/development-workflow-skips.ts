// EDIT BY NADA: Persist only Development workflow skip markers outside all ticket JSON records.
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import support from "../../integration/json/fixture-support-tickets.json";
import type { DevelopmentWorkflowStep } from "@/features/operations/support-ticket-contract";
import type { DevelopmentAuthenticatedUser } from "./development-customer-session";
import { DevelopmentTicketRequestError, requireDevelopmentTicketOwner } from "./development-ticket-request";
import { listSubmittedSupportTickets } from "./support-ticket-json-store";

type WorkflowSkipData = { dataClassification: "synthetic"; tickets: Record<string, DevelopmentWorkflowStep[]> };
const workflowSteps: DevelopmentWorkflowStep[] = ["initial_check", "customer_confirmation", "send_to_technician"];
const projectRoot = path.basename(process.cwd()) === "next-frontend" ? path.dirname(process.cwd()) : process.cwd();
const storePath = path.join(projectRoot, "tmp", "development-ticket-workflow-skips.json");
let writeQueue: Promise<void> = Promise.resolve();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseStore(source: string): WorkflowSkipData {
  const parsed: unknown = JSON.parse(source);
  if (!isRecord(parsed) || parsed.dataClassification !== "synthetic" || !isRecord(parsed.tickets)) {
    throw new Error("The Development workflow-skip metadata is invalid.");
  }
  for (const [ticketId, steps] of Object.entries(parsed.tickets)) {
    if (!/^SYN-TICKET-\d{3,}$/.test(ticketId) || !Array.isArray(steps) ||
        !steps.every((step) => typeof step === "string" && workflowSteps.includes(step as DevelopmentWorkflowStep)) ||
        new Set(steps).size !== steps.length) {
      throw new Error("The Development workflow-skip metadata is invalid.");
    }
  }
  return parsed as WorkflowSkipData;
}

async function readStore(): Promise<WorkflowSkipData> {
  try {
    return parseStore(await readFile(storePath, "utf8"));
  } catch (error) {
    if (isRecord(error) && error.code === "ENOENT") return { dataClassification: "synthetic", tickets: {} };
    throw error;
  }
}

async function withWriteLock<T>(operation: () => Promise<T>): Promise<T> {
  let release!: () => void;
  const turn = new Promise<void>((resolve) => { release = resolve; });
  const previous = writeQueue;
  writeQueue = previous.then(() => turn);
  await previous;
  try {
    return await operation();
  } finally {
    release();
  }
}

async function writeStore(data: WorkflowSkipData): Promise<void> {
  await mkdir(path.dirname(storePath), { recursive: true });
  const temporaryPath = `${storePath}.${randomUUID()}.tmp`;
  await writeFile(temporaryPath, `${JSON.stringify(data, null, 2)}\n`, { encoding: "utf8", flag: "wx" });
  try {
    await rename(temporaryPath, storePath);
  } catch (error) {
    try {
      await unlink(temporaryPath);
    } catch (cleanupError) {
      if (!isRecord(cleanupError) || cleanupError.code !== "ENOENT") throw cleanupError;
    }
    throw error;
  }
}

export async function readDevelopmentWorkflowSkips(): Promise<Record<string, DevelopmentWorkflowStep[]>> {
  return (await readStore()).tickets;
}

export async function skipDevelopmentWorkflowStep(ticketId: unknown, step: unknown, user: DevelopmentAuthenticatedUser): Promise<DevelopmentWorkflowStep[]> {
  const owner = requireDevelopmentTicketOwner(user);
  if (typeof ticketId !== "string" || !/^SYN-TICKET-\d{3,}$/.test(ticketId)) {
    throw new DevelopmentTicketRequestError(400, "The selected ticket identifier is invalid.");
  }
  if (typeof step !== "string" || !workflowSteps.includes(step as DevelopmentWorkflowStep)) {
    throw new DevelopmentTicketRequestError(400, "The selected workflow step is invalid.");
  }
  return withWriteLock(async () => {
    const savedTickets = await listSubmittedSupportTickets();
    const ticket = savedTickets.find((item) => item.id === ticketId);
    if (!ticket && !support.tickets.some((item) => item.id === ticketId)) throw new DevelopmentTicketRequestError(404, "The selected synthetic ticket was not found.");
    if (!ticket || ticket.status === "new" || !ticket.ownerId) throw new DevelopmentTicketRequestError(400, "Take ownership before skipping a ticket workflow step.");
    if (ticket.ownerId !== owner.id) throw new DevelopmentTicketRequestError(403, "Only the authenticated Technical Support ticket owner can skip this workflow step.");
    const store = await readStore();
    const skipped = store.tickets[ticketId] ?? [];
    if (!skipped.includes(step as DevelopmentWorkflowStep)) {
      store.tickets[ticketId] = [...skipped, step as DevelopmentWorkflowStep];
      await writeStore(store);
    }
    return store.tickets[ticketId];
  });
}
