// EDIT BY NADA: Local fixture sign-in is isolated to Development and uses an HttpOnly server-verified session.
import { NextResponse, type NextRequest } from "next/server";
import { isEmployeeRole } from "@/features/auth/employee-roles";
import {
  authenticateDevelopmentUser,
  createDevelopmentSession,
  developmentSessionCookieName,
  isDevelopmentCustomerSessionEnabled,
  readDevelopmentSession,
  revokeDevelopmentSession,
} from "@/lib/development-customer-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function hasSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

function unavailable() {
  return NextResponse.json({ error: "Not found." }, { status: 404 });
}

export async function GET(request: NextRequest) {
  if (!isDevelopmentCustomerSessionEnabled()) return unavailable();
  const user = readDevelopmentSession(request.cookies.get(developmentSessionCookieName)?.value);
  if (!user) return NextResponse.json({ error: "Sign in to your Development customer account." }, { status: 401 });
  return NextResponse.json({ user }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  if (!isDevelopmentCustomerSessionEnabled()) return unavailable();
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "The local sign-in request origin is invalid." }, { status: 403 });
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "The sign-in request must be valid JSON." }, { status: 400 });
  }
  if (!payload || typeof payload !== "object" || !("email" in payload) || !("password" in payload) ||
      typeof payload.email !== "string" || typeof payload.password !== "string") {
    return NextResponse.json({ error: "Enter a valid Development email and password." }, { status: 400 });
  }
  const user = authenticateDevelopmentUser(payload.email, payload.password);
  if (!user) return NextResponse.json({ error: "The email or password is incorrect." }, { status: 401 });
  const portal = payload as { accountType?: unknown; employeeRole?: unknown };
  if (portal.accountType !== undefined && portal.accountType !== "customer" && portal.accountType !== "employee") {
    return NextResponse.json({ error: "Choose a valid sign-in portal." }, { status: 400 });
  }
  if (portal.employeeRole !== undefined && (portal.accountType !== "employee" || !isEmployeeRole(portal.employeeRole))) {
    return NextResponse.json({ error: "Select a valid employee role." }, { status: 400 });
  }
  if ((portal.accountType === "employee" && user.role !== "admin") || (portal.accountType === "customer" && user.role !== "customer")) {
    return NextResponse.json({ error: user.role === "admin" ? "Select Admin to continue in the Employee portal." : "Use Customer sign in for this account." }, { status: 403 });
  }
  revokeDevelopmentSession(request.cookies.get(developmentSessionCookieName)?.value);
  const session = createDevelopmentSession(user.id);
  const response = NextResponse.json({ user }, { headers: { "Cache-Control": "no-store" } });
  response.cookies.set(developmentSessionCookieName, session.token, {
    httpOnly: true,
    sameSite: "strict",
    secure: false,
    path: "/",
    maxAge: session.maxAge,
  });
  return response;
}

export async function DELETE(request: NextRequest) {
  if (!isDevelopmentCustomerSessionEnabled()) return unavailable();
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "The local sign-out request origin is invalid." }, { status: 403 });
  revokeDevelopmentSession(request.cookies.get(developmentSessionCookieName)?.value);
  const response = NextResponse.json({ signedOut: true }, { headers: { "Cache-Control": "no-store" } });
  response.cookies.set(developmentSessionCookieName, "", {
    httpOnly: true,
    sameSite: "strict",
    secure: false,
    path: "/",
    maxAge: 0,
  });
  return response;
}
