// EDIT BY NADA: Shared Development-only account scoping primitives require a verified session identity.
export type DevelopmentDataIdentity = { id: string; role: string; accountId?: string };
export type AccountOwnedRecord = { accountId?: string };
export type UnitOwnedRecord = { id: string; accountId: string };
export type TicketOwnedRecord = { accountId: string; unitIds: string[]; customerUserId?: string };

const customerRoutes = new Set([
  "/index.html",
  "/dashboard",
  "/units.html",
  "/unit.html",
  "/observer-reports.html",
  "/offline-units.html",
  "/battery.html",
  "/maintenance.html",
]);

export function isDevelopmentCustomerRouteAllowed(pathname: string): boolean {
  return customerRoutes.has(pathname);
}

export function unitsForDevelopmentIdentity<T extends UnitOwnedRecord>(
  units: T[],
  user: DevelopmentDataIdentity | null,
): T[] {
  if (user?.role === "admin") return units;
  if (user?.role !== "customer" || !user.id || !user.accountId) return [];
  return units.filter((unit) => unit.accountId === user.accountId);
}

export function canDevelopmentIdentityReadAccount(
  user: DevelopmentDataIdentity | null,
  accountId: string,
  customerUserId?: string,
): boolean {
  if (!user || !accountId) return false;
  if (user.role === "admin") return true;
  if (user.role !== "customer" || !user.id || user.accountId !== accountId) return false;
  return customerUserId === undefined || customerUserId === user.id;
}

export function recordsForDevelopmentIdentity<T extends AccountOwnedRecord>(
  records: T[],
  user: DevelopmentDataIdentity | null,
): T[] {
  if (user?.role === "admin") return records;
  if (user?.role !== "customer" || !user.id || !user.accountId) return [];
  return records.filter((record) => record.accountId === user.accountId);
}

export function canDevelopmentIdentityReadTicket(
  user: DevelopmentDataIdentity | null,
  ticket: TicketOwnedRecord,
  units: UnitOwnedRecord[],
): boolean {
  if (!canDevelopmentIdentityReadAccount(user, ticket.accountId, ticket.customerUserId)) return false;
  return user?.role === "admin" || ticket.unitIds.every((id) =>
    units.some((unit) => unit.id === id && unit.accountId === ticket.accountId),
  );
}
