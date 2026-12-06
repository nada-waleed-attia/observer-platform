// EDIT BY NADA: Verify Development-only Admin ticket notification recipient isolation, deduplication, persistence, and read state without creating tickets.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";

const stateSource = readFileSync(new URL("../src/features/notifications/admin-ticket-notification-state.ts", import.meta.url), "utf8");
const storeSource = readFileSync(new URL("../src/features/notifications/admin-ticket-notification-store.ts", import.meta.url), "utf8");
function loadCommonJs(source, localRequire = () => { throw new Error("Unexpected module dependency."); }) {
  const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const commonJsModule = { exports: {} };
  const context = { module: commonJsModule, exports: commonJsModule.exports, require: localRequire, Event };
  Object.defineProperty(context, "window", { get: () => globalThis.window });
  vm.runInNewContext(output, context);
  return commonJsModule.exports;
}
const state = loadCommonJs(stateSource);
const store = loadCommonJs(storeSource, (specifier) => {
  if (specifier === "./admin-ticket-notification-state") return state;
  throw new Error(`Unexpected module dependency: ${specifier}`);
});
const { addAdminTicketNotificationPair, countUnreadAdminTicketNotifications, listAdminTicketNotificationsForUser, markAdminTicketNotificationRead } = state;
const { markAdminTicketNotificationAsRead, readAdminTicketNotifications, saveAdminTicketNotificationPair } = store;

const input = {
  adminUserId: "admin-user",
  customerUserId: "customer-user",
  ticketId: "SYN-ADMIN-TICKET-TEST",
  ticketNumber: "SYN-ADMIN-TICKET-TEST",
  ticketTitle: "Test-only ticket fixture",
  accountName: "Test account",
  customerName: "Test customer",
  createdAt: "2026-11-24T00:00:00.000Z",
};

test("one new ticket produces exactly one notification for each recipient and deduplicates replay", () => {
  const pair = addAdminTicketNotificationPair([], input);
  assert.equal(pair.length, 2);
  assert.deepEqual(Array.from(pair, (notification) => notification.recipientUserId).sort(), ["admin-user", "customer-user"]);
  assert.equal(pair.filter((notification) => notification.recipientRole === "admin").length, 1);
  assert.equal(pair.filter((notification) => notification.recipientRole === "customer").length, 1);
  assert.equal(listAdminTicketNotificationsForUser(pair, "admin-user").length, 1);
  assert.equal(listAdminTicketNotificationsForUser(pair, "customer-user").length, 1);
  assert.equal(listAdminTicketNotificationsForUser(pair, "other-customer").length, 0);
  assert.equal(listAdminTicketNotificationsForUser(pair, "admin-user")[0].title, "New ticket created for Test customer.");
  assert.equal(listAdminTicketNotificationsForUser(pair, "customer-user")[0].title, "A new support ticket has been created for your account.");
  assert.strictEqual(addAdminTicketNotificationPair(pair, input), pair);
});

test("unread counts and read state are isolated per recipient", () => {
  const pair = addAdminTicketNotificationPair([], input);
  const adminNotification = listAdminTicketNotificationsForUser(pair, "admin-user")[0];
  const customerNotification = listAdminTicketNotificationsForUser(pair, "customer-user")[0];
  const adminRead = markAdminTicketNotificationRead(pair, "admin-user", adminNotification.id);
  assert.equal(countUnreadAdminTicketNotifications(listAdminTicketNotificationsForUser(adminRead, "admin-user")), 0);
  assert.equal(countUnreadAdminTicketNotifications(listAdminTicketNotificationsForUser(adminRead, "customer-user")), 1);
  assert.equal(listAdminTicketNotificationsForUser(adminRead, "customer-user")[0].unread, true);
  assert.equal(markAdminTicketNotificationRead(adminRead, "customer-user", adminNotification.id)[1].unread, true);
  assert.equal(customerNotification.recipientUserId, "customer-user");
});

test("notification records and read status persist across Development account changes", () => {
  const storage = new Map();
  const originalWindow = globalThis.window;
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      localStorage: {
        getItem: (key) => storage.get(key) ?? null,
        setItem: (key, value) => storage.set(key, value),
      },
      dispatchEvent: () => true,
    },
  });
  try {
    saveAdminTicketNotificationPair(input);
    assert.equal(readAdminTicketNotifications("admin-user").length, 1);
    assert.equal(readAdminTicketNotifications("customer-user").length, 1);
    assert.equal(readAdminTicketNotifications("other-customer").length, 0);
    const customerNotification = readAdminTicketNotifications("customer-user")[0];
    markAdminTicketNotificationAsRead("customer-user", customerNotification.id);
    assert.equal(readAdminTicketNotifications("customer-user")[0].unread, false);
    assert.equal(readAdminTicketNotifications("admin-user")[0].unread, true);
  } finally {
    if (originalWindow === undefined) delete globalThis.window;
    else Object.defineProperty(globalThis, "window", { configurable: true, value: originalWindow });
  }
});
