// EDIT BY NADA: Return only session-owned units with valid recent offline evidence in Development.
import { NextResponse, type NextRequest } from "next/server";
import entities from "../../../../../../integration/json/fixture-entities.json";
import { developmentSessionCookieName, findDevelopmentAccount, isDevelopmentCustomerSessionEnabled, readDevelopmentSession } from "@/lib/development-customer-session";
import { isEligibleTicketUnit } from "@/features/operations/ticket-unit-eligibility";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  if (!isDevelopmentCustomerSessionEnabled()) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const user = readDevelopmentSession(request.cookies.get(developmentSessionCookieName)?.value);
  if (!user) return NextResponse.json({ error: "Sign in to your Development customer account." }, { status: 401 });
  if (user.role !== "customer" || !user.accountId) {
    return NextResponse.json({ error: "This Development user is not mapped to a customer account." }, { status: 403 });
  }
  if (!findDevelopmentAccount(user.accountId)) {
    return NextResponse.json({ error: "The signed-in customer's account record is unavailable." }, { status: 403 });
  }

  const units = entities.units.filter((unit) =>
    unit.accountId === user.accountId && isEligibleTicketUnit(unit),
  ).map((unit) => ({
    id: unit.id,
    name: unit.name,
    identifier: unit.identifier,
    offlineSince: unit.lastMessageTime!,
    offlineDurationHours: unit.offlineDurationHours,
    eligible: true,
  }));
  return NextResponse.json({
    user: { id: user.id, accountId: user.accountId },
    units,
  }, { headers: { "Cache-Control": "no-store" } });
}
