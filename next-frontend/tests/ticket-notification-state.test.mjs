// EDIT BY NADA: Exercise notification state transitions with isolated in-memory records and no persisted tickets.
import assert from "node:assert/strict";
import test from "node:test";
import {
  addTicketCreatedNotification,
  countUnreadTicketNotifications,
  isTicketNotificationUnread,
  markTicketNotificationRead,
} from "../src/features/notifications/ticket-notification-state.ts";

const ticket = (id, accountName) => ({
  id,
  ticketNumber: id,
  createdAt: "2026-11-21T00:00:00.000Z",
  unitIds: [],
  units: [],
  status: "new",
  title: `Title for ${id}`,
  description: `Description for ${id}`,
  activity: [],
  accountName,
});

test("two distinct ticket events remain independently unread and are cleared one at a time", () => {
  const firstTicket = ticket("SYN-TEST-001", "Account One");
  const secondTicket = ticket("SYN-TEST-002", "Account Two");
  const first = addTicketCreatedNotification([], firstTicket);
  const both = addTicketCreatedNotification(first, secondTicket);

  assert.equal(countUnreadTicketNotifications(both), 2);
  assert.equal(isTicketNotificationUnread(both, firstTicket.id), true);
  assert.equal(isTicketNotificationUnread(both, secondTicket.id), true);
  assert.equal(both[0].ticketNumber, secondTicket.ticketNumber);
  assert.equal(both[0].title, secondTicket.title);
  assert.equal(both[0].accountName, "Account Two");

  const firstRead = markTicketNotificationRead(both, firstTicket.id);
  assert.equal(countUnreadTicketNotifications(firstRead), 1);
  assert.equal(isTicketNotificationUnread(firstRead, firstTicket.id), false);
  assert.equal(isTicketNotificationUnread(firstRead, secondTicket.id), true);

  const bothRead = markTicketNotificationRead(firstRead, secondTicket.id);
  assert.equal(countUnreadTicketNotifications(bothRead), 0);
  assert.equal(isTicketNotificationUnread(bothRead, firstTicket.id), false);
  assert.equal(isTicketNotificationUnread(bothRead, secondTicket.id), false);
});

test("replaying a created event for the same ticket does not add a duplicate", () => {
  const created = addTicketCreatedNotification([], ticket("SYN-TEST-003"));
  const replayed = addTicketCreatedNotification(created, ticket("SYN-TEST-003"));

  assert.strictEqual(replayed, created);
  assert.equal(replayed.length, 1);
  assert.equal(countUnreadTicketNotifications(replayed), 1);
});
