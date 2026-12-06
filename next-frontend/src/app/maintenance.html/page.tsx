// EDIT BY NADA: Keep Support Tickets on its existing OperationsWorkspace route, separate from Technical Support.
import type { Metadata, Viewport } from "next";
import { OperationsWorkspace } from "@/features/operations/OperationsWorkspace";

export const metadata: Metadata = { title: "Support Tickets" };
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default async function Page({ searchParams }: { searchParams: Promise<{ ticket?: string | string[] }> }) {
  const { ticket } = await searchParams;
  const requestedTicketId = Array.isArray(ticket) ? ticket[0] ?? null : ticket ?? null;
  return <OperationsWorkspace kind="maintenance" requestedTicketId={requestedTicketId} />;
}
