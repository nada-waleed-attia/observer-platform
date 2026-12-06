// EDIT BY NADA: Local report rendering uses the same stationery as backend exports and requires a verified session.
import { NextResponse, type NextRequest } from "next/server";
import { buildReportBuffer } from "../../../../../../lib/reportDocument.js";
import { developmentSessionCookieName, isDevelopmentCustomerSessionEnabled, readDevelopmentSession } from "@/lib/development-customer-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function hasSameOrigin(request: NextRequest) {
  try {
    return new URL(request.headers.get("origin") ?? "").host === request.headers.get("host");
  } catch { return false; }
}

export async function POST(request: NextRequest) {
  if (!isDevelopmentCustomerSessionEnabled()) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (!readDevelopmentSession(request.cookies.get(developmentSessionCookieName)?.value)) return NextResponse.json({ error: "Sign in to export a report." }, { status: 401 });
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Invalid report request origin." }, { status: 403 });
  if (Number(request.headers.get("content-length")) > 8_000_000) return NextResponse.json({ error: "Report is too large." }, { status: 413 });
  try {
    const raw = await request.text();
    if (raw.length > 8_000_000) return NextResponse.json({ error: "Report is too large." }, { status: 413 });
    const payload: unknown = JSON.parse(raw);
    if (!payload || typeof payload !== "object") throw new Error("Invalid report.");
    const report = payload as { title: unknown; subtitle?: unknown; headers: unknown; rows: unknown; lang?: unknown };
    if (typeof report.title !== "string" || report.title.length > 240 ||
      (report.subtitle !== undefined && (typeof report.subtitle !== "string" || report.subtitle.length > 1000)) ||
      !Array.isArray(report.headers) || !report.headers.length || report.headers.length > 30 ||
      !report.headers.every(value => typeof value === "string" && value.length <= 240) ||
      !Array.isArray(report.rows) || report.rows.length > 20_000) throw new Error("Invalid report.");
    const headers = report.headers;
    if (!report.rows.every(row => Array.isArray(row) && row.length === headers.length && row.every(value => typeof value === "string" && value.length <= 5000))) throw new Error("Invalid report.");
    const buffer = await buildReportBuffer({ title: report.title, subtitle: typeof report.subtitle === "string" ? report.subtitle : "", headers: report.headers, rows: report.rows, lang: report.lang === "ar" ? "ar" : "en" });
    return new Response(new Uint8Array(buffer as Buffer), { headers: { "Content-Type": "application/pdf", "Content-Disposition": 'attachment; filename="observer-report.pdf"', "Cache-Control": "no-store" } });
  } catch (cause) {
    console.error("Report PDF export failed:", cause instanceof Error ? cause.message : "Invalid report");
    return NextResponse.json({ error: "The report could not be prepared. Please try again." }, { status: 400 });
  }
}
