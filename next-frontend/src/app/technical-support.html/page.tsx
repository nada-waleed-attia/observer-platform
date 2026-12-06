// EDIT BY NADA: Separate internal Technical Support route; the existing session provider remains the authentication authority.
import type { Metadata, Viewport } from "next";
import TechnicalSupportWorkspace from "@/features/technical-support/TechnicalSupportWorkspace";
import { isDevelopmentJsonMode } from "@/features/preview-data/dataMode";

export const metadata: Metadata = { title: "Observer - Technical Support" };
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default async function TechnicalSupportPage({ searchParams }: { searchParams: Promise<{ ticket?: string | string[] }> }) {
  const { ticket } = await searchParams;
  const requestedTicketId = Array.isArray(ticket) ? ticket[0] ?? null : ticket ?? null;
  return <TechnicalSupportWorkspace key={requestedTicketId ?? "ticket-queue"} previewMode={isDevelopmentJsonMode()} requestedTicketId={requestedTicketId} />;
}
