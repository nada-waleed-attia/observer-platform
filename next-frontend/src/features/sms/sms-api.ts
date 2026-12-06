// EDIT BY NADA: Contracts read from public/sms.html, routes/sms.js and routes/contacts.js; no provider calls or mock fallback.
export type Channel = "sms" | "whatsapp";
export type Unit = { id: string | number; name: string; accountGroup: string; deviceType: string; mobileNumber: string; serialNumber: string; status: string; isOffline?: boolean };
export type Contact = { _id: string; name: string; phoneNumber: string; group: string };
export type UnitsResponse = { success: true; source?: string; integrationAvailable?: boolean; units: Unit[] };
export type SendPayload = { numbers: string; text: string; unitId: string; unitName: string; channel: Channel };
export type SendResponse = { success: true; sent: number; failed: number; results: { number: string; success: boolean; error?: string }[] };
export type Log = { _id?: string; createdAt: string; receiverMSISDN: string; unitId?: string; unitName?: string; customerName?: string; channel: Channel; source: string; status: string };
export type Report = { success: true; filter: string; total: number; totalSent: number; totalFailed: number; logs: Log[]; perNumber: { number: string; unitName: string; customerName: string; sent: number; failed: number }[] };
export type Settings = { totalContracted: number; renewalDay: number };
export type Status = { success: true; sentToday: number; usedThisCycle: number; remainingThisCycle: number; totalContracted: number; cycle: { start: string; end: string; renewalDay: number }; lastMessage: null | { number: string; text: string; unitName: string; status: string; sentAt: string; sentBy: string } };
export type Filters = { date: string; month: string; channel: string; source: string };

async function request<T>(url: string, method = "GET", body?: object): Promise<T> {
  const response = await fetch(url, { method, credentials: "same-origin", cache: "no-store", redirect: "error", ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}) });
  if (!response.headers.get("content-type")?.includes("application/json")) throw new Error("The messaging service returned an unexpected response.");
  const data = await response.json();
  if (!response.ok || data.success !== true) throw new Error(typeof data.error === "string" ? data.error : "The messaging service could not complete this request.");
  return data as T;
}
export const loadUnits = () => request<UnitsResponse>("/api/sms/units");
export const loadGroups = () => request<{ success: true; groups: string[] }>("/api/contacts/groups");
export const loadContacts = (group?: string) => request<{ success: true; contacts: Contact[] }>(`/api/contacts${group ? `?group=${encodeURIComponent(group)}` : ""}`);
export const addContact = (body: { name: string; phoneNumber: string; group: string }) => request<{ success: true; contact: Contact }>("/api/contacts", "POST", body);
export const deleteContact = (id: string) => request<{ success: true }>(`/api/contacts/${encodeURIComponent(id)}`, "DELETE");
export const sendMessage = (body: SendPayload) => request<SendResponse>("/api/sms/send", "POST", body);
export const loadQuota = () => request<{ success: true; settings: Settings }>("/api/sms/quota-settings");
export const saveQuota = (body: { totalContracted: string; renewalDay: string }) => request<{ success: true; settings: Settings }>("/api/sms/quota-settings", "PUT", body);
export const loadStatus = () => request<Status>("/api/sms/status");
export const loadServerIp = () => request<{ success: true; outboundIp: string }>("/api/server-ip");
export const logout = () => request<{ success: true }>("/api/logout", "POST");
export function reportQuery(filters: Filters) {
  const now = new Date();
  const month = filters.month || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const query = new URLSearchParams(filters.date ? { date: filters.date } : { month });
  if (filters.channel) query.set("channel", filters.channel);
  if (filters.source) query.set("source", filters.source);
  return query.toString();
}
export const loadReport = (filters: Filters) => request<Report>(`/api/sms/report?${reportQuery(filters)}`);
export const exportUrl = (filters: Filters, format: "xlsx" | "pdf", lang: "en" | "ar", download = false) => `/api/sms/report/export?${reportQuery(filters)}&format=${format}&lang=${lang}${format === "xlsx" || download ? "&download=1" : ""}`;
// EDIT BY NADA: Match the existing picker normalizer and explicit selected-unit association, never left-hand marks.
export function phone(value: string) {
  let number = String(value || "").trim().replace(/[\s().-]/g, "").replace(/^\+/, "").replace(/^00/, "");
  if (/^01[0125]\d{8}$/.test(number)) number = "20" + number.slice(1);
  return /^\d{10,15}$/.test(number) ? number : "";
}
export function prepareMessage(selected: Unit[], additional: string, text: string, channel: Channel): SendPayload {
  if (selected.some(unit => !phone(unit.mobileNumber))) throw new Error("A selected unit has no valid SIM number.");
  const extra = additional.split(/[,;\n]+/).map(value => value.trim()).filter(Boolean);
  if (extra.some(value => !phone(value))) throw new Error("Review the additional phone numbers.");
  const numbers = [...new Set([...selected.map(unit => phone(unit.mobileNumber)), ...extra.map(phone)])].join(",");
  if (!numbers || !text.trim()) throw new Error("Please enter both numbers and message text.");
  return { numbers, text: text.trim(), channel, unitId: selected.length === 1 ? String(selected[0].id) : "", unitName: selected.length === 1 ? selected[0].name : "" };
}
