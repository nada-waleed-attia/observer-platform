// EDIT BY NADA: Browser-local Development Operation Report store; immutable fixtures and production data are never written.
export type DevelopmentOperationReportItem = { unitId: string; unitName: string; imei: string; serialNumber: string; simNumber: string; oldImei: string; oldSerialNumber: string; oldSimNumber: string; notes: string };
export type DevelopmentOperationReportPhoto = { name: string; type: string; dataUrl: string };
export type DevelopmentOperationReportRecord = {
  _id: string; reportNumber: string; ownerId: string; ownerRole: string; accountId?: string; companyId: string; companyName: string;
  maintenanceDate: string; employeeName: string; jobTitle: string; createdByName: string; createdAt: string; items: DevelopmentOperationReportItem[]; photos: DevelopmentOperationReportPhoto[];
};
export type DevelopmentStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export type DevelopmentOperationReportIdentity = { id: string; role: string; accountId?: string };
const storageKey = "observer-development-operation-reports-v1";
type StoredPayload = { version: 1; reports: DevelopmentOperationReportRecord[] };

function validItem(value: unknown): value is DevelopmentOperationReportItem {
  return !!value && typeof value === "object" && ["unitId", "unitName", "imei", "serialNumber", "simNumber", "oldImei", "oldSerialNumber", "oldSimNumber", "notes"].every((key) => typeof (value as Record<string, unknown>)[key] === "string");
}
function validRecord(value: unknown): value is DevelopmentOperationReportRecord {
  return !!value && typeof value === "object" && ["_id", "reportNumber", "ownerId", "ownerRole", "companyId", "companyName", "maintenanceDate", "employeeName", "jobTitle", "createdByName", "createdAt"].every((key) => typeof (value as Record<string, unknown>)[key] === "string") && Array.isArray((value as { items?: unknown }).items) && (value as { items: unknown[] }).items.every(validItem) && Array.isArray((value as { photos?: unknown }).photos);
}
function read(storage: DevelopmentStorage): StoredPayload {
  const raw = storage.getItem(storageKey);
  if (!raw) return { version: 1, reports: [] };
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || (value as { version?: unknown }).version !== 1 || !Array.isArray((value as { reports?: unknown }).reports) || !(value as { reports: unknown[] }).reports.every(validRecord)) throw new Error("invalid");
    return value as StoredPayload;
  } catch { throw new Error("Saved Development Operation Report data is invalid. Clear only this browser's Development report storage and retry."); }
}
function write(storage: DevelopmentStorage, payload: StoredPayload) { storage.setItem(storageKey, JSON.stringify(payload)); }
function id() { return `SYN-OP-REPORT-${crypto.randomUUID()}`; }
export function operationReportStore(storage: DevelopmentStorage) {
  return {
    list() { return read(storage).reports.map((report) => ({ ...report, items: report.items.map((item) => ({ ...item })), photos: report.photos.map((photo) => ({ ...photo })) })); },
    create(input: Omit<DevelopmentOperationReportRecord, "_id" | "reportNumber" | "createdAt">) {
      const payload = read(storage), sequence = payload.reports.length + 1;
      const report: DevelopmentOperationReportRecord = { ...input, _id: id(), reportNumber: `SYN-OP-${String(sequence).padStart(4, "0")}`, createdAt: new Date().toISOString(), items: input.items.map((item) => ({ ...item })), photos: input.photos.map((photo) => ({ ...photo })) };
      write(storage, { version: 1, reports: [...payload.reports, report] }); return report;
    },
    remove(reportId: string, ownerId: string) {
      const payload = read(storage), report = payload.reports.find((item) => item._id === reportId);
      if (!report || report.ownerId !== ownerId) return false;
      write(storage, { version: 1, reports: payload.reports.filter((item) => item._id !== reportId) }); return true;
    },
    clearForTest() { storage.removeItem(storageKey); },
  };
}
export function operationReportsForDevelopmentIdentity(records: DevelopmentOperationReportRecord[], user: DevelopmentOperationReportIdentity) {
  return user.role === "admin" ? records : records.filter((record) => record.ownerId === user.id && record.accountId === user.accountId);
}
export function browserOperationReportStore() {
  if (typeof window === "undefined") throw new Error("Development Operation Report storage is available only in the browser.");
  return operationReportStore(window.localStorage);
}
export function developmentOperationReportPdfUrl(reportId: string, download = false) {
  return '/report-document.html?kind=operation&id=' + encodeURIComponent(reportId) + (download ? '&download=1' : '');
}
