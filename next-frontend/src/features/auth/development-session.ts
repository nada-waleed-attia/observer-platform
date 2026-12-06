"use client";

// EDIT BY NADA: Synthetic account registration stays local; sign-in uses the existing same-origin Development session endpoint.
import { useSyncExternalStore } from "react";
import fixture from "../../../integration/json/fixture-auth-users.json";
import { isDevelopmentJsonMode } from "@/features/preview-data/dataMode";
import { accountEmployeeRole, isEmployeeRole, type EmployeeRole } from "./employee-roles";

export type DevelopmentSessionUser = {
  id: string;
  username: string;
  email: string;
  displayName: string;
  role: string;
  employeeRole?: EmployeeRole;
  accountId?: string;
};
export type DevelopmentAccountType = "customer" | "admin";

type JsonAccount = DevelopmentSessionUser & {
  passwordSalt: string;
  passwordHash: string;
};

const sessionKey = "observer-development-json-session";
const employeeRoleKey = "observer-development-employee-role";
const accountsKey = "observer-development-json-users";
const sessionEvent = "observer:development-json-session-change";
const fixtureUsers = fixture.users as JsonAccount[];
const fallbackAccountsJson = JSON.stringify(fixtureUsers);
const iterations = 120_000;

function notifySessionChange() {
  window.dispatchEvent(new Event(sessionEvent));
}

function isJsonAccount(value: unknown): value is JsonAccount {
  if (!value || typeof value !== "object") return false;
  const account = value as Partial<JsonAccount>;
  return typeof account.id === "string"
    && typeof account.username === "string"
    && typeof account.email === "string"
    && typeof account.displayName === "string"
    && typeof account.role === "string"
    && typeof account.passwordSalt === "string"
    && typeof account.passwordHash === "string";
}

function readAccounts(): JsonAccount[] {
  const stored = window.localStorage.getItem(accountsKey);
  const serialized = stored ?? fallbackAccountsJson;
  let parsed: unknown;
  try {
    parsed = JSON.parse(serialized);
  } catch {
    throw new Error("Local JSON account data is invalid. Clear the local test account data and try again.");
  }
  if (!Array.isArray(parsed) || !parsed.every(isJsonAccount)) {
    throw new Error("Local JSON account data has an invalid format.");
  }
  // EDIT BY NADA: Fixture test identities are authoritative by email too, so an older locally registered duplicate cannot mask its current password or account mapping.
  const fixtureEmails = new Set(fixtureUsers.map(account => account.email.toLowerCase()));
  const accountsById = new Map((parsed as JsonAccount[])
    .filter(account => !fixtureEmails.has(account.email.toLowerCase()))
    .map(account => [account.id, account]));
  for (const fixtureUser of fixtureUsers) accountsById.set(fixtureUser.id, fixtureUser);
  return [...accountsById.values()];
}

async function passwordHash(password: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations },
    key,
    256,
  );
  return Array.from(new Uint8Array(bits), byte => byte.toString(16).padStart(2, "0")).join("");
}

function writeAccounts(accounts: JsonAccount[]) {
  window.localStorage.setItem(accountsKey, JSON.stringify(accounts));
}

function publicUser(account: JsonAccount): DevelopmentSessionUser {
  return {
    id: account.id,
    username: account.username,
    email: account.email,
    displayName: account.displayName,
    role: account.role,
    ...(accountEmployeeRole(account) ? { employeeRole: accountEmployeeRole(account) } : {}),
    ...(account.accountId ? { accountId: account.accountId } : {}),
  };
}

export function readDevelopmentSessionUser(): DevelopmentSessionUser | null {
  if (!isDevelopmentJsonMode() || typeof window === "undefined") return null;
  const userId = readDevelopmentSessionId();
  if (!userId) return null;
  const account = readAccounts().find(account => account.id === userId);
  if (!account) return null;
  return publicUser(account);
}

export function clearDevelopmentSessionUser(): void {
  if (!isDevelopmentJsonMode() || typeof window === "undefined") return;
  window.sessionStorage.removeItem(sessionKey);
  window.sessionStorage.removeItem(employeeRoleKey);
  notifySessionChange();
}

export async function verifyDevelopmentSessionUser(): Promise<boolean> {
  const response = await fetch("/api/development/session", {
    cache: "no-store",
    credentials: "same-origin",
  });
  if (response.status === 401) {
    clearDevelopmentSessionUser();
    return false;
  }
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error("The Development session response is invalid.");
  }
  if (!response.ok) {
    const message = payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
      ? payload.error
      : "The Development session could not be verified.";
    throw new Error(message);
  }
  if (!payload || typeof payload !== "object" || !("user" in payload) ||
      !payload.user || typeof payload.user !== "object" || !("id" in payload.user) ||
      typeof payload.user.id !== "string" ||
      !("role" in payload.user) || typeof payload.user.role !== "string") {
    clearDevelopmentSessionUser();
    return false;
  }
  const serverUser = payload.user as { id: string; role: string; accountId?: unknown; employeeRole?: unknown };
  const fixtureUser = fixtureUsers.find((user) => user.id === serverUser.id);
  if (!fixtureUser || fixtureUser.role !== serverUser.role ||
      fixtureUser.accountId !== serverUser.accountId ||
      (fixtureUser.accountId !== undefined && typeof serverUser.accountId !== "string")) {
    clearDevelopmentSessionUser();
    return false;
  }
  const localUser = readDevelopmentSessionUser();
  if (localUser && (localUser.id !== fixtureUser.id || localUser.accountId !== fixtureUser.accountId)) {
    clearDevelopmentSessionUser();
    return false;
  }
  if (!localUser) {
    window.sessionStorage.setItem(sessionKey, fixtureUser.id);
    notifySessionChange();
  }
  const verifiedEmployeeRole = serverUser.role === "admin" && isEmployeeRole(serverUser.employeeRole) ? serverUser.employeeRole : null;
  if (window.sessionStorage.getItem(employeeRoleKey) !== verifiedEmployeeRole) {
    if (verifiedEmployeeRole) window.sessionStorage.setItem(employeeRoleKey, verifiedEmployeeRole);
    else window.sessionStorage.removeItem(employeeRoleKey);
    notifySessionChange();
  }
  return true;
}

function readDevelopmentSessionId(): string | null {
  if (!isDevelopmentJsonMode() || typeof window === "undefined") return null;
  return window.sessionStorage.getItem(sessionKey);
}

export function useDevelopmentSessionUser(): DevelopmentSessionUser | null {
  const userId = useSyncExternalStore(
    (notify) => {
      window.addEventListener(sessionEvent, notify);
      window.addEventListener("storage", notify);
      return () => {
        window.removeEventListener(sessionEvent, notify);
        window.removeEventListener("storage", notify);
      };
    },
    readDevelopmentSessionId,
    () => null as string | null,
  );
  return userId ? readDevelopmentSessionUser() : null;
}

export async function registerDevelopmentAccount(displayName: string, email: string, password: string): Promise<DevelopmentSessionUser> {
  if (!isDevelopmentJsonMode()) throw new Error("Local JSON registration is available only in Development.");
  const name = displayName.trim();
  const cleanEmail = email.trim().toLowerCase();
  if (name.length < 2) throw new Error("Enter your name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) throw new Error("Enter a valid email address.");
  if (password.length < 8) throw new Error("Use a password with at least 8 characters.");

  const accounts = readAccounts();
  if (accounts.some(account => account.email.toLowerCase() === cleanEmail)) {
    throw new Error("An account with this email already exists. Sign in instead.");
  }

  const passwordSalt = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join("");
  const account: JsonAccount = {
    id: `SYN-USER-${crypto.randomUUID()}`,
    username: cleanEmail,
    email: cleanEmail,
    displayName: name,
    role: "customer",
    passwordSalt,
    passwordHash: await passwordHash(password, passwordSalt),
  };
  writeAccounts([...accounts, account]);
  window.sessionStorage.setItem(sessionKey, account.id);
  notifySessionChange();
  return publicUser(account);
}

export async function startDevelopmentSession(email: string, password: string, expectedRole: DevelopmentAccountType): Promise<DevelopmentSessionUser> {
  if (!isDevelopmentJsonMode()) throw new Error("The JSON test session is available only in local Development.");
  if (expectedRole !== "customer" && expectedRole !== "admin") throw new Error("Choose an account type before signing in.");
  const cleanEmail = email.trim().toLowerCase();
  const account = readAccounts().find(user => user.email.toLowerCase() === cleanEmail);
  if (!account || !password || await passwordHash(password, account.passwordSalt) !== account.passwordHash) {
    throw new Error("The email or password is incorrect.");
  }
  const response = await fetch("/api/development/session", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: cleanEmail, password, accountType: expectedRole === "admin" ? "employee" : "customer" }),
  });
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message = payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
      ? payload.error
      : "The Development session could not be verified.";
    throw new Error(message);
  }
  if (!payload || typeof payload !== "object" || !("user" in payload) ||
      !payload.user || typeof payload.user !== "object" || !("id" in payload.user) ||
      payload.user.id !== account.id || !("role" in payload.user) ||
      typeof payload.user.role !== "string" || payload.user.role !== account.role) {
    await endDevelopmentSession();
    throw new Error("The Development session identity could not be verified.");
  }
  if (payload.user.role !== expectedRole) {
    await endDevelopmentSession();
    throw new Error(`This account is registered as ${payload.user.role === "admin" ? "an Admin" : "a Customer"}. Select ${payload.user.role === "admin" ? "Admin" : "Customer"} to continue.`);
  }
  window.sessionStorage.setItem(sessionKey, account.id);
  const employeeRole = expectedRole === "admin" && "employeeRole" in payload.user && isEmployeeRole(payload.user.employeeRole) ? payload.user.employeeRole : accountEmployeeRole(account);
  if (employeeRole) window.sessionStorage.setItem(employeeRoleKey, employeeRole);
  else window.sessionStorage.removeItem(employeeRoleKey);
  notifySessionChange();
  return { ...publicUser(account), ...(employeeRole ? { employeeRole } : {}) };
}

export async function endDevelopmentSession(): Promise<void> {
  if (!isDevelopmentJsonMode()) throw new Error("The JSON test session is available only in local Development.");
  const response = await fetch("/api/development/session", {
    method: "DELETE",
    credentials: "same-origin",
  });
  if (!response.ok) throw new Error("The Development session could not be closed.");
  window.sessionStorage.removeItem(sessionKey);
  window.sessionStorage.removeItem(employeeRoleKey);
  notifySessionChange();
}
