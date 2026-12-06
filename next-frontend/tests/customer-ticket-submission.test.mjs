// EDIT BY NADA: Validate customer-scoped Development fixture eligibility and submission without writing ticket data.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { findDuplicateOpenCustomerTicket, resolveCustomerTicketSubmission } from "../src/features/operations/customer-ticket-submission.ts";
import { getOfflineDurationHours, isEligibleTicketUnit } from "../src/features/operations/ticket-unit-eligibility.ts";
import { addTicketCreatedNotification } from "../src/features/notifications/ticket-notification-state.ts";

const auth = JSON.parse(readFileSync(new URL("../integration/json/fixture-auth-users.json", import.meta.url), "utf8"));
const entities = JSON.parse(readFileSync(new URL("../integration/json/fixture-entities.json", import.meta.url), "utf8"));
const users = auth.users;
const accountA = entities.accounts.find(({ id }) => id === "SYN-ACCOUNT-002");
const accountB = entities.accounts.find(({ id }) => id === "SYN-ACCOUNT-003");
const userA = { ...users.find(({ id }) => id === "SYN-USER-CUSTOMER-A"), accountName: accountA.name };
const userB = { ...users.find(({ id }) => id === "SYN-USER-CUSTOMER-B"), accountName: accountB.name };

function eligibleUnitsFor(accountId) {
  const now = Date.now();
  return entities.units.filter((unit) => unit.accountId === accountId && isEligibleTicketUnit(unit, now));
}

test("Development fixture users map to separate accounts and only see their own eligible units", () => {
  assert.ok(users.some(({ id, role }) => id === "SYN-USER-ADMIN" && role === "admin"));
  assert.equal(userA.accountId, accountA.id);
  assert.equal(userB.accountId, accountB.id);
  assert.notEqual(userA.accountId, userB.accountId);

  const unitsA = eligibleUnitsFor(userA.accountId);
  const unitsB = eligibleUnitsFor(userB.accountId);
  assert.ok(unitsA.length > 0);
  assert.ok(unitsB.length > 0);
  assert.ok(unitsA.every((unit) => unit.accountId === userA.accountId));
  assert.ok(unitsB.every((unit) => unit.accountId === userB.accountId));
  assert.ok(unitsA.every((unit) => unit.lastMessageTime && Number.isFinite(Date.parse(unit.lastMessageTime))));
  assert.ok(unitsB.every((unit) => unit.lastMessageTime && Number.isFinite(Date.parse(unit.lastMessageTime))));
  assert.ok(!unitsA.some((unit) => unit.accountId === userB.accountId));
  assert.ok(!unitsB.some((unit) => unit.accountId === userA.accountId));
});

test("eligibility requires valid last communication, confirmed offline and strictly more than 24 hours", () => {
  const now = Date.now();
  const unitAt = (hours, extra = {}) => ({
    isOffline: true,
    lastMessageTime: new Date(now - 48 * 60 * 60 * 1000).toISOString(),
    offlineDurationHours: hours,
    ...extra,
  });

  assert.equal(isEligibleTicketUnit(unitAt(23), now), false);
  assert.equal(isEligibleTicketUnit(unitAt(24), now), false);
  assert.equal(isEligibleTicketUnit(unitAt(24.01), now), true);
  assert.equal(isEligibleTicketUnit(unitAt(48, { isOffline: false }), now), false);
  assert.equal(isEligibleTicketUnit(unitAt(48, { lastMessageTime: "invalid" }), now), false);
  assert.equal(isEligibleTicketUnit({ isOffline: true }, now), false);
  assert.equal(isEligibleTicketUnit(unitAt(48, { lastMessageTime: new Date(now + 1000).toISOString() }), now), false);
  assert.equal(getOfflineDurationHours(unitAt(24), now), 24);
});

test("submission binds account ID and actual account to the authenticated customer, and rejects cross-account units", () => {
  const now = Date.now();
  const unitA = { id: "SYN-UNIT-A", name: "Unit A", accountId: userA.accountId, isOffline: true, offlineDurationHours: 48, lastMessageTime: new Date(now - 48 * 60 * 60 * 1000).toISOString() };
  const unitB = { id: "SYN-UNIT-B", name: "Unit B", accountId: userB.accountId, isOffline: true, offlineDurationHours: 48, lastMessageTime: new Date(now - 48 * 60 * 60 * 1000).toISOString() };

  const resultA = resolveCustomerTicketSubmission(userA, [unitA.id], [accountA, accountB], [unitA, unitB], now);
  const resultB = resolveCustomerTicketSubmission(userB, [unitB.id], [accountA, accountB], [unitA, unitB], now);
  assert.equal(resultA.account.id, userA.accountId);
  assert.equal(resultA.account.name, "Synthetic Customer A");
  assert.deepEqual(resultA.units.map(({ id }) => id), [unitA.id]);
  assert.equal(resultB.account.id, userB.accountId);
  assert.equal(resultB.account.name, "Synthetic Customer B");
  assert.deepEqual(resultB.units.map(({ id }) => id), [unitB.id]);

  assert.throws(() => resolveCustomerTicketSubmission(userA, [unitB.id], [accountA, accountB], [unitA, unitB], now), /do not belong to your account/);
  assert.throws(() => resolveCustomerTicketSubmission(userB, [unitA.id], [accountA, accountB], [unitA, unitB], now), /do not belong to your account/);
  assert.throws(() => resolveCustomerTicketSubmission({ ...userA, accountName: "Forged name" }, [unitA.id], [accountA, accountB], [unitA, unitB], now), /account record is unavailable/);
});

test("duplicate prevention applies only to the same open issue on an overlapping unit", () => {
  const ticket = {
    ticketNumber: "SYN-TICKET-015",
    accountId: userA.accountId,
    status: "working",
    unitIds: ["SYN-UNIT-025"],
    title: "Tracking device stopped reporting",
  };
  const tickets = [ticket];

  assert.equal(findDuplicateOpenCustomerTicket(tickets, userA.accountId, ["SYN-UNIT-025"], " tracking  device stopped reporting "), ticket);
  assert.equal(findDuplicateOpenCustomerTicket(tickets, userA.accountId, ["SYN-UNIT-025"], "Battery failure"), undefined);
  assert.equal(findDuplicateOpenCustomerTicket(tickets, userA.accountId, ["SYN-UNIT-026"], "Tracking device stopped reporting"), undefined);
  assert.equal(findDuplicateOpenCustomerTicket([{ ...ticket, status: "resolved" }], userA.accountId, ["SYN-UNIT-025"], ticket.title), undefined);
});

test("the account resolved during submission is retained in each customer's notification", () => {
  const now = Date.now();
  const unitA = { id: "SYN-UNIT-A", name: "Unit A", accountId: userA.accountId, isOffline: true, offlineDurationHours: 48, lastMessageTime: new Date(now - 48 * 60 * 60 * 1000).toISOString() };
  const unitB = { id: "SYN-UNIT-B", name: "Unit B", accountId: userB.accountId, isOffline: true, offlineDurationHours: 48, lastMessageTime: new Date(now - 48 * 60 * 60 * 1000).toISOString() };
  const resultA = resolveCustomerTicketSubmission(userA, [unitA.id], [accountA, accountB], [unitA, unitB], now);
  const resultB = resolveCustomerTicketSubmission(userB, [unitB.id], [accountA, accountB], [unitA, unitB], now);
  const ticketA = { id: "SYN-TEST-A", ticketNumber: "SYN-TEST-A", createdAt: new Date(now).toISOString(), unitIds: [unitA.id], units: [unitA], status: "new", title: "Test A", description: "Test A", activity: [], accountId: resultA.account.id, accountName: resultA.account.name };
  const ticketB = { id: "SYN-TEST-B", ticketNumber: "SYN-TEST-B", createdAt: new Date(now).toISOString(), unitIds: [unitB.id], units: [unitB], status: "new", title: "Test B", description: "Test B", activity: [], accountId: resultB.account.id, accountName: resultB.account.name };
  const notifications = addTicketCreatedNotification(addTicketCreatedNotification([], ticketA), ticketB);

  assert.equal(notifications.find(({ ticketId }) => ticketId === ticketA.id).accountName, accountA.name);
  assert.equal(notifications.find(({ ticketId }) => ticketId === ticketB.id).accountName, accountB.name);
});
