// EDIT BY NADA: Development-only HttpOnly sessions bind customer actions to fixture-verified accounts.
import { pbkdf2Sync, randomBytes, timingSafeEqual } from "node:crypto";
import usersFixture from "../../integration/json/fixture-auth-users.json";
import entitiesFixture from "../../integration/json/fixture-entities.json";
import type { EmployeeRole } from "@/features/auth/employee-roles";
import { accountEmployeeRole } from "@/features/auth/employee-roles";

export const developmentSessionCookieName = "observer-development-session";
export const developmentSessionLifetimeSeconds = 8 * 60 * 60;

export type DevelopmentAuthenticatedUser = {
  id: string;
  username: string;
  email: string;
  displayName: string;
  role: string;
  employeeRole?: EmployeeRole;
  accountId?: string;
  accountName?: string;
};

type DevelopmentFixtureUser = DevelopmentAuthenticatedUser & {
  passwordSalt: string;
  passwordHash: string;
};

type SessionRecord = { userId: string; expiresAt: number };
type SessionGlobal = typeof globalThis & { __observerDevelopmentSessions?: Map<string, SessionRecord> };
const sessionGlobal = globalThis as SessionGlobal;
const sessions = sessionGlobal.__observerDevelopmentSessions ??= new Map<string, SessionRecord>();
const fixtureUsers = usersFixture.users as DevelopmentFixtureUser[];
const fixtureAccounts = entitiesFixture.accounts;

export function isDevelopmentCustomerSessionEnabled(): boolean {
  return process.env.NODE_ENV === "development" &&
    process.env.NEXT_PUBLIC_OBSERVER_DATA_PROVIDER !== "backend";
}

function publicUser(user: DevelopmentFixtureUser): DevelopmentAuthenticatedUser {
  const identity: DevelopmentAuthenticatedUser = {
    id: user.id,
    username: user.username,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    ...(accountEmployeeRole(user) ? { employeeRole: accountEmployeeRole(user) } : {}),
    ...(user.accountId ? { accountId: user.accountId } : {}),
  };
  if (!identity.accountId) return identity;
  const account = fixtureAccounts.find((item) => item.id === identity.accountId);
  return account ? { ...identity, accountName: account.name } : identity;
}

export function authenticateDevelopmentUser(email: string, password: string): DevelopmentAuthenticatedUser | null {
  const normalizedEmail = email.trim().toLowerCase();
  const user = fixtureUsers.find((item) => item.email.toLowerCase() === normalizedEmail);
  if (!user || !password || !/^[a-f\d]{64}$/i.test(user.passwordHash)) return null;
  const candidate = pbkdf2Sync(password, user.passwordSalt, 120_000, 32, "sha256");
  const expected = Buffer.from(user.passwordHash, "hex");
  if (candidate.length !== expected.length || !timingSafeEqual(candidate, expected)) return null;
  return publicUser(user);
}

export function createDevelopmentSession(userId: string): { token: string; maxAge: number } {
  const token = randomBytes(32).toString("base64url");
  const maxAge = developmentSessionLifetimeSeconds;
  sessions.set(token, { userId, expiresAt: Date.now() + maxAge * 1000 });
  return { token, maxAge };
}

export function readDevelopmentSession(token: string | undefined): DevelopmentAuthenticatedUser | null {
  if (!token) return null;
  const session = sessions.get(token);
  if (!session) return null;
  if (session.expiresAt <= Date.now()) {
    sessions.delete(token);
    return null;
  }
  const user = fixtureUsers.find((item) => item.id === session.userId);
  return user ? publicUser(user) : null;
}

export function revokeDevelopmentSession(token: string | undefined): void {
  if (token) sessions.delete(token);
}

export function findDevelopmentAccount(accountId: string) {
  return fixtureAccounts.find((item) => item.id === accountId) ?? null;
}
