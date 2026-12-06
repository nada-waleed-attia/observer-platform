export type PreviewContact = { id: string; name: string; phoneNumber: string; group: string };
export type PreviewMessage = { id: string; createdAt: string; recipient: string; unitId: string; unitName: string; channel: string; source: string; status: string; message: string; deviceId?: string; customerName?: string };
export type PreviewSmsState = { fixtureRevision: string; contacts: PreviewContact[]; quota: { totalContracted: number; renewalDay: number }; attempts: PreviewMessage[] };
export type HistoryFilters = { date: string; month: string; channel: string; source: string; status: string };
const storageKey = (userId: string) => `observer:sms-preview:v1:${userId}`;
export function readPreviewSms(storage: Pick<Storage, "getItem">, userId: string, fixture: PreviewSmsState): PreviewSmsState {
  try {
    const value = JSON.parse(storage.getItem(storageKey(userId)) ?? "null") as PreviewSmsState | null;
    if (!value || value.fixtureRevision !== fixture.fixtureRevision || !Array.isArray(value.contacts) || !value.contacts.every(contact => contact && [contact.id, contact.name, contact.phoneNumber, contact.group].every(field => typeof field === "string")) || !validPreviewQuota(value.quota) || !Array.isArray(value.attempts) || !value.attempts.every(row => row && [row.id, row.createdAt, row.recipient, row.unitId, row.unitName, row.channel, row.source, row.status, row.message].every(field => typeof field === "string") && row.status === "simulated")) return structuredClone(fixture);
    return value;
  } catch { return structuredClone(fixture); }
}
export function validPreviewQuota(value: PreviewSmsState["quota"] | undefined) {
  return Boolean(value && Number.isInteger(value.totalContracted) && value.totalContracted >= 0 && value.totalContracted <= 1_000_000 && Number.isInteger(value.renewalDay) && value.renewalDay >= 1 && value.renewalDay <= 31);
}
export function savePreviewSms(storage: Pick<Storage, "setItem">, userId: string, state: PreviewSmsState) {
  if (!userId || !validPreviewQuota(state.quota)) throw new Error("Choose a valid message allowance and renewal day (1–31).");
  storage.setItem(storageKey(userId), JSON.stringify(state));
}
export function cairoDay(value: string | Date = new Date()) {
  if (!Number.isFinite(new Date(value).getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value));
}
export function previewCycle(renewalDay: number, now = new Date()) {
  const [year, month, day] = cairoDay(now).split("-").map(Number);
  const boundary = (offset: number) => { const first = new Date(Date.UTC(year, month - 1 + offset, 1)); const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate(); return new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(renewalDay, last))).toISOString().slice(0, 10); };
  const startOffset = day >= Number(boundary(0).slice(8)) ? 0 : -1;
  return { start: boundary(startOffset), end: boundary(startOffset + 1) };
}
export function filterPreviewMessages(rows: PreviewMessage[], filters: HistoryFilters) {
  return rows.filter(row => { const date = cairoDay(row.createdAt); return Boolean(date) && (filters.date ? date === filters.date : !filters.month || date.startsWith(filters.month)) && (filters.channel === "all" || row.channel === filters.channel) && (filters.source === "all" || row.source === filters.source) && (filters.status === "all" || row.status === filters.status); });
}
