import { NextResponse, type NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { developmentSessionCookieName, isDevelopmentCustomerSessionEnabled, readDevelopmentSession } from "@/lib/development-customer-session";
import { listCustomerSupportTickets } from "@/lib/support-ticket-json-store";
import { readDevelopmentTestTicket } from "@/lib/development-test-workflow-store";
import { canRecordRepair } from "@/features/technical-support/workforce";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const validTicket = (id: string) => /^(?:SYN-TICKET-\d{3,}|SYN-ADMIN-TICKET-[a-f0-9-]{36})$/i.test(id);
const directory = (id: string) => path.join(process.cwd(), "integration", "uploads", "support-tickets", id);
function sameOrigin(request: NextRequest) {
  try { return new URL(request.headers.get("origin") ?? "").host === request.headers.get("host"); }
  catch { return false; }
}

export async function POST(request: NextRequest) {
  if (!isDevelopmentCustomerSessionEnabled()) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const user = readDevelopmentSession(request.cookies.get(developmentSessionCookieName)?.value);
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (user.role !== "admin" || !sameOrigin(request)) return NextResponse.json({ error: "An authenticated same-origin employee request is required." }, { status: 403 });
  if (Number(request.headers.get("content-length")) > 2_200_000) return NextResponse.json({ error: "The photo must be no larger than 2 MB." }, { status: 400 });
  const form = await request.formData(), id = String(form.get("ticketId") ?? ""), file = form.get("photo");
  if (!validTicket(id) || !(file instanceof File) || file.size > 2_000_000 || file.size < 12) return NextResponse.json({ error: "Choose a PNG, JPEG or WebP photo up to 2 MB." }, { status: 400 });
  const ticket = id === "SYN-TICKET-900" ? await readDevelopmentTestTicket(user) : (await listCustomerSupportTickets(user)).find(item => item.id === id);
  const unitId = String(form.get("unitId") ?? "");
  const reportUnits = unitId ? ticket?.unitWorkflow?.filter(item => item.unitId === unitId) : ticket?.unitWorkflow;
  if (!ticket || ticket.status !== "onsite_request" || (unitId ? !reportUnits?.some(item => canRecordRepair(ticket, item, user)) : ticket.ownerId !== user.id)) return NextResponse.json({ error: "Only the assigned technician or support owner can attach repair evidence for this unit." }, { status: 403 });
  const bytes = Buffer.from(await file.arrayBuffer());
  const extension = bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) ? "png" : bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 ? "jpg" : bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP" ? "webp" : null;
  if (!extension) return NextResponse.json({ error: "The file is not a supported repair photo." }, { status: 400 });
  const filename = `${randomUUID()}.${extension}`;
  await mkdir(directory(id), { recursive: true }); await writeFile(path.join(directory(id), filename), bytes, { flag: "wx" });
  return NextResponse.json({ photoUrl: `/api/development/support-tickets/photo?ticketId=${encodeURIComponent(id)}&file=${filename}` }, { headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: NextRequest) {
  if (!isDevelopmentCustomerSessionEnabled()) return new NextResponse(null, { status: 404 });
  const user = readDevelopmentSession(request.cookies.get(developmentSessionCookieName)?.value);
  if (!user) return new NextResponse(null, { status: 401 });
  const id = request.nextUrl.searchParams.get("ticketId") ?? "", filename = request.nextUrl.searchParams.get("file") ?? "";
  if (!validTicket(id) || !/^[a-f0-9-]{36}\.(png|jpg|webp)$/.test(filename)) return new NextResponse(null, { status: 404 });
  const allowed = id === "SYN-TICKET-900" ? await readDevelopmentTestTicket(user) : (await listCustomerSupportTickets(user)).some(item => item.id === id);
  if (!allowed) return new NextResponse(null, { status: 403 });
  try {
    const bytes = await readFile(path.join(directory(id), filename));
    return new NextResponse(bytes, { headers: { "Content-Type": filename.endsWith("png") ? "image/png" : filename.endsWith("webp") ? "image/webp" : "image/jpeg", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch { return new NextResponse(null, { status: 404 }); }
}
