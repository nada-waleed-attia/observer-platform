// EDIT BY NADA: Verify the local JSON identity stays a frontend-only test session and production keeps backend auth.
import assert from "node:assert/strict";
import { pbkdf2Sync, webcrypto } from "node:crypto";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const fixture = JSON.parse(read("../integration/json/fixture-auth-users.json"));
const session = read("../src/features/auth/development-session.ts");
const login = read("../src/features/auth/DevelopmentJsonLogin.tsx");
const loginRoute = read("../src/app/login.html/page.tsx");
const sidebar = read("../src/features/all-units/AllUnitsSidebar.tsx");
const header = read("../src/components/ObserverGlobalHeader.tsx");
const loginStyles = read("../public/observer-assets/empty-ui.css");
const authSource = read("../src/features/auth/development-session.ts")
  .replace('import { useSyncExternalStore } from "react";\r\n', "")
  .replace('import fixture from "../../../integration/json/fixture-auth-users.json";\r\n', "")
  .replace('import { isDevelopmentJsonMode } from "@/features/preview-data/dataMode";\r\n', "")
  .replace(/import \{ accountEmployeeRole, isEmployeeRole, type EmployeeRole \} from "\.\/employee-roles";\r?\n/, "");

test("the test identity and salted password verifier are synthetic JSON fixture data", () => {
  assert.equal(fixture.dataClassification, "synthetic");
  assert.deepEqual(fixture.users.find(({ email }) => email === "admin@gmail.com"), {
    id: "SYN-USER-ADMIN-NADA",
    username: "admin@gmail.com",
    email: "admin@gmail.com",
    displayName: "Development Test Admin",
    role: "admin",
    employeeRole: "technical_support",
    passwordSalt: "observer-test-admin-nada-v1",
    passwordHash: pbkdf2Sync(
      "nada12",
      "observer-test-admin-nada-v1",
      120_000,
      32,
      "sha256",
    ).toString("hex"),
  });
  assert.equal(fixture.users.find(({ email }) => email === "nada@gmail.com")?.role, "customer");
  assert.equal(fixture.users.find(({ email }) => email === "admin@gmail.com")?.passwordHash, pbkdf2Sync(
    "nada12",
    "observer-test-admin-nada-v1",
    120_000,
    32,
    "sha256",
  ).toString("hex"));
  assert.equal(JSON.stringify(fixture).includes('"password":'), false);
  assert.doesNotMatch(JSON.stringify(fixture), /token|secret/i);
});

test("local registration stays in browser storage and sign-in uses the Development session contract", () => {
  assert.match(session, /isDevelopmentJsonMode\(\)/);
  assert.match(session, /sessionStorage\.setItem/);
  assert.match(session, /sessionStorage\.removeItem/);
  assert.match(session, /localStorage\.getItem/);
  assert.match(session, /localStorage\.setItem/);
  assert.match(session, /crypto\.subtle\.deriveBits/);
  assert.match(session, /registerDevelopmentAccount/);
  assert.match(session, /export type DevelopmentAccountType = "customer" \| "admin"/);
  assert.match(session, /payload\.user\.role !== expectedRole/);
  assert.match(login, /name="email"/);
  assert.match(login, /name="password"/);
  assert.match(login, /name="displayName"/);
  assert.match(login, /Never use your real Wialon password/);
  assert.match(login, /CUSTOMER PORTAL/);
  assert.match(login, /\/employee-login\.html/);
  assert.doesNotMatch(login, /EmployeeRoleField|Select your employee role/);
  assert.match(login, /startDevelopmentSession\([\s\S]*?employee \? "admin" : "customer"/);
  assert.match(login, /registerDevelopmentAccount\(/);
  assert.doesNotMatch(login, /Choose account type|Change account type/);
  assert.match(login, /!employee &&/);
  assert.match(loginStyles, /development-json-login__account-types/);
  assert.match(loginStyles, /development-json-login__selected-type/);
  assert.doesNotMatch(login, /role="tablist"|role="tab"/);
  assert.match(login, /development-json-login__mode-switch/);
  assert.match(login, /mode === "login" \? "Create account" : "Sign in"/);
  assert.doesNotMatch(login, /\bfetch\s*\(|\/api\/login|credentialsLogin/);
  assert.match(loginRoute, /isDevelopmentJsonMode\(\) \? <DevelopmentJsonLogin \/> : <Login \/>/);
});

test("the JSON registration and login flow persists only local fixture data and starts the matching session", async () => {
  const compiled = ts.transpileModule(authSource, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const createStore = () => {
    const values = new Map();
    return {
      getItem: key => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, String(value)),
      removeItem: key => values.delete(key),
    };
  };
  const window = {
    localStorage: createStore(),
    sessionStorage: createStore(),
    dispatchEvent: () => true,
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  const calls = [];
  // EDIT BY NADA: Avoid shadowing Node's CommonJS module global while retaining the isolated transpiled fixture harness.
  const testModule = { exports: {} };
  vm.runInNewContext(compiled, {
    module: testModule,
    exports: testModule.exports,
    fixture,
    isEmployeeRole: value => ["admin", "technical_support", "hr"].includes(value),
    accountEmployeeRole: account => account.role === "admin" ? account.employeeRole ?? "admin" : undefined,
    isDevelopmentJsonMode: () => true,
    useSyncExternalStore: (_subscribe, getSnapshot) => getSnapshot(),
    window,
    crypto: webcrypto,
    TextEncoder,
    Uint8Array,
    fetch: async (url, options = {}) => {
      calls.push({ url, method: options.method ?? "GET" });
      if (options.method === "DELETE") return { ok: true, status: 200, json: async () => ({ signedOut: true }) };
      const body = options.body ? JSON.parse(options.body) : null;
      const localAccounts = JSON.parse(window.localStorage.getItem("observer-development-json-users") ?? "[]");
      const user = fixture.users.find((account) => account.email === body?.email)
        ?? localAccounts.find((account) => account.email === body?.email);
      return { ok: true, status: 200, json: async () => ({ user: { id: user?.id, role: user?.role } }) };
    },
    JSON,
    Array,
    Error,
    Event: class {},
  });
  const auth = testModule.exports;
  const created = await auth.registerDevelopmentAccount("Nada Example", "nada@example.test", "synthetic-pass-123");
  assert.equal(created.displayName, "Nada Example");
  assert.equal(created.email, "nada@example.test");
  assert.equal(auth.readDevelopmentSessionUser().id, created.id);

  const stored = JSON.parse(window.localStorage.getItem("observer-development-json-users"));
  const registered = stored.find(account => account.email === created.email);
  assert.equal(registered.passwordHash !== "synthetic-pass-123", true);
  assert.equal(JSON.stringify(stored).includes("synthetic-pass-123"), false);
  await assert.rejects(auth.startDevelopmentSession(created.email, "wrong-password", "customer"), /incorrect/);
  const signedIn = await auth.startDevelopmentSession(" NADA@example.test ", "synthetic-pass-123", "customer");
  assert.equal(signedIn.displayName, "Nada Example");
  assert.equal(auth.readDevelopmentSessionUser().id, created.id);
  await auth.endDevelopmentSession();
  assert.equal(auth.readDevelopmentSessionUser(), null);

  const admin = await auth.startDevelopmentSession("admin@gmail.com", "nada12", "admin");
  assert.equal(admin.role, "admin");
  assert.equal(auth.readDevelopmentSessionUser().id, admin.id);
  await auth.endDevelopmentSession();
  await assert.rejects(auth.startDevelopmentSession("admin@gmail.com", "nada12", "customer"), /Select Admin to continue/);
  assert.equal(auth.readDevelopmentSessionUser(), null);
  assert.equal(calls.filter(({ method }) => method === "DELETE").length, 3);
});

test("the shared sidebar switches between Login and Logout and the global header renders the active name", () => {
  assert.match(sidebar, /id="preview-login"/);
  assert.match(sidebar, /id="preview-logout"/);
  assert.match(sidebar, /endDevelopmentSession\(\)/);
  assert.match(sidebar, /const activeUser = developmentMode \? developmentUser : user/);
  assert.match(sidebar, /const canAccessWialonReports = activeUser\?\.role === "admin"/);
  assert.match(sidebar, /developmentMode && activeUser\?\.role === "customer"/);
  assert.match(header, /observer-global-header__admin/);
  assert.match(header, /user\.displayName/);
});
