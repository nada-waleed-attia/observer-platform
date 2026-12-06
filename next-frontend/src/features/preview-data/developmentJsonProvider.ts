import { canHandleSupport, canReadWorkflowTicket } from "@/features/technical-support/workforce";
import { repairWorkspace } from "@/features/technical-support/repair-workspace";
import { recoveryStatusMessage } from "@/features/technical-support/ticket-recovery";
import { withOfflineDuration } from "../../../../lib/offlineDuration.js";
// EDIT BY NADA: Development adapters map central synthetic fixtures and saved local ticket JSON to frontend view models.
import type { InstallationCompany, InstallationReport, InstallationUnit, MaintenanceRequest, MaintenanceVehicle } from "@/features/operations/operations-api";
import type { CustomerSupportTicket, CustomerTicketCreateRequest, CustomerTicketDetailRecord, CustomerTicketPriority, DevelopmentWorkflowStep, OfflineUnitReference, PersistedCustomerTicket, TicketDataResult } from "@/features/operations/support-ticket-contract";
import type { Company, Report, Unit } from "@/features/maintenance-report/maintenance-report-api";
import type { AdminTicketCreationResult, InternalSupportActionKind, InternalTechnicalSupportTicket, SupportAccountReference, SupportWorkspaceData, TechnicalSupportStatus, UnitWorkflowRequest } from "@/features/technical-support/technical-support-contract";
import type { FleetDashboard, FleetUnit } from "@/features/observer-reports/report-api";
import type { EngineerReviewWorkspaceData } from "@/features/technical-support/engineer-review-contract";
import { loadDevelopmentFixtures } from "./PreviewDataProvider";
import { clearDevelopmentSessionUser, readDevelopmentSessionUser, verifyDevelopmentSessionUser } from "@/features/auth/development-session";
import { readAdminOnBehalfTickets } from "./admin-on-behalf-ticket-store";

import { canDevelopmentIdentityReadAccount, canDevelopmentIdentityReadTicket, recordsForDevelopmentIdentity, unitsForDevelopmentIdentity } from "./customer-data-scope";
import { browserOperationReportStore, type DevelopmentOperationReportItem, developmentOperationReportPdfUrl, operationReportsForDevelopmentIdentity } from "./operation-report-development-store";

const ready = <T,>(data: T): TicketDataResult<T> => ({ state: Array.isArray(data) && data.length === 0 ? "empty" : "ready", data, source: "development-json", message: "Synthetic development data. No live backend is connected." });
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

function isPersistedCustomerTicket(value: unknown): value is PersistedCustomerTicket {
  return isRecord(value) && typeof value.id === "string" && typeof value.ticketNumber === "string" &&
    typeof value.createdAt === "string" && Array.isArray(value.unitIds) &&
    value.unitIds.every((id) => typeof id === "string") && typeof value.accountId === "string" &&
    typeof value.title === "string" && typeof value.description === "string" &&
    (value.accountName === undefined || typeof value.accountName === "string") &&
    (value.ownerName === undefined || typeof value.ownerName === "string") &&
    (value.createdByUserId === undefined || typeof value.createdByUserId === "string") &&
    ["new", "working", "onsite_request", "resolved"].includes(String(value.status)) &&
    ["low", "medium", "high", "critical"].includes(String(value.priority)) &&
    Array.isArray(value.activity) && (value.ownerId === null || typeof value.ownerId === "string") &&
    value.activity.every((activity) => isRecord(activity) &&
      typeof activity.id === "string" && typeof activity.occurredAt === "string" &&
      ["new", "working", "onsite_request", "resolved"].includes(String(activity.status)) &&
      typeof activity.message === "string" && typeof activity.customerVisible === "boolean" &&
      (activity.actionKind === undefined || typeof activity.actionKind === "string") &&
      (activity.actorId === undefined || typeof activity.actorId === "string") &&
      (activity.actorName === undefined || typeof activity.actorName === "string"));
}

async function loadSubmittedTickets(): Promise<{ tickets: PersistedCustomerTicket[]; workflowSkips: Record<string, DevelopmentWorkflowStep[]> }> {
  const response = await fetch("/api/development/support-tickets", { cache: "no-store" });
  if (!response.ok) throw new Error("Locally saved support tickets could not be loaded.");
  const payload: unknown = await response.json();
  if (!isRecord(payload) || !Array.isArray(payload.tickets) || !payload.tickets.every(isPersistedCustomerTicket) ||
      !isRecord(payload.workflowSkips) || Object.values(payload.workflowSkips).some((steps) =>
        !Array.isArray(steps) || !steps.every((step) =>
          step === "initial_check" || step === "customer_confirmation" || step === "send_to_technician",
        ),
      )) {
    throw new Error("The locally saved support-ticket response is invalid.");
  }
  const localUser = readDevelopmentSessionUser();
  if (localUser?.role === "admin") {
    const { adminOnBehalfTickets } = await loadDevelopmentFixtures("adminOnBehalfTickets");
    for (const legacy of readAdminOnBehalfTickets(adminOnBehalfTickets)) {
      if (legacy.createdByAdminId !== localUser.id || payload.tickets.some(ticket => ticket.id === legacy.id)) continue;
      const imported = await fetch("/api/development/support-tickets", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "import_legacy_admin_ticket", ticket: legacy }) });
      const result: unknown = await imported.json();
      if (imported.ok && isRecord(result) && isPersistedCustomerTicket(result.ticket)) payload.tickets.push(result.ticket);
    }
  }
  return { tickets: payload.tickets, workflowSkips: payload.workflowSkips as Record<string, DevelopmentWorkflowStep[]> };
}

type DevelopmentIdentity = { id: string; role: string; email: string; accountId?: string };
type DevelopmentAccountScope = { user: DevelopmentIdentity; entities: Awaited<ReturnType<typeof loadDevelopmentFixtures<"entities">>>["entities"]; units: Awaited<ReturnType<typeof loadDevelopmentFixtures<"entities">>>["entities"]["units"] };

async function loadDevelopmentIdentity(): Promise<DevelopmentIdentity | null> {
  const response = await fetch("/api/development/session", { cache: "no-store", credentials: "same-origin" });
  if (response.status === 401) return null;
  const payload: unknown = await response.json();
  const sessionUser = isRecord(payload) && isRecord(payload.user) ? payload.user : null;
  if (!response.ok || !sessionUser ||
      typeof sessionUser.id !== "string" || typeof sessionUser.role !== "string" || typeof sessionUser.email !== "string" ||
      (sessionUser.accountId !== undefined && typeof sessionUser.accountId !== "string")) {
    throw new Error("The authenticated Development identity response is invalid.");
  }
  const { authUsers, entities } = await loadDevelopmentFixtures("authUsers", "entities");
  const fixtureUser = authUsers.users.find((item) => item.id === sessionUser.id);
  if (!fixtureUser || fixtureUser.role !== sessionUser.role || fixtureUser.email !== sessionUser.email ||
      fixtureUser.accountId !== sessionUser.accountId ||
      (fixtureUser.role === "customer" && (!fixtureUser.accountId || !entities.accounts.some((account) => account.id === fixtureUser.accountId)))) {
    return null;
  }
  return { id: fixtureUser.id, role: fixtureUser.role, email: fixtureUser.email, accountId: fixtureUser.accountId };
}

async function loadDevelopmentAccountScope(): Promise<DevelopmentAccountScope | null> {
  const user = await loadDevelopmentIdentity();
  if (!user) return null;
  const { entities } = await loadDevelopmentFixtures("entities");
  if (user.role !== "admin" && (user.role !== "customer" || !user.accountId || !entities.accounts.some((account) => account.id === user.accountId))) return null;
  return { user, entities, units: unitsForDevelopmentIdentity(entities.units, user) };
}

function customerTicketFromFixture(ticket: PersistedCustomerTicket, entities: { units: Array<{ id: string; name: string; identifier?: string; offlineSince: string; offlineDurationHours: number; eligible?: boolean }>; accounts: Array<{ id: string; name: string }> }, skippedWorkflowSteps?: DevelopmentWorkflowStep[]): CustomerSupportTicket {
  const account = entities.accounts.find((item) => item.id === ticket.accountId);
  if (!account) throw new Error(`Locally saved ticket ${ticket.ticketNumber} references an unknown account.`);
  return {
    id: ticket.id,
    ticketNumber: ticket.ticketNumber,
    createdAt: ticket.createdAt,
    unitIds: ticket.unitIds,
    units: ticket.unitIds.map((id) => {
      const unit = entities.units.find((item) => item.id === id);
      if (!unit) throw new Error(`Locally saved ticket ${ticket.ticketNumber} references an unknown unit.`);
      return { id: unit.id, name: unit.name, identifier: unit.identifier, offlineSince: unit.offlineSince, offlineDurationHours: unit.offlineDurationHours, eligible: unit.eligible === true };
    }),
    status: assertCustomerStatus(ticket.status),
    priority: assertCustomerPriority(ticket.priority),
    title: ticket.title,
    description: ticket.description,
    activity: ticket.activity.filter((item) => item.customerVisible).map((item) => ({ ...item, status: assertCustomerStatus(item.status) })),
    accountId: ticket.accountId,
    accountName: account.name,
    ownerId: ticket.ownerId,
    createdByUserId: ticket.createdByUserId,
    editVersion: ticket.editVersion,
    unitWorkflow: ticket.unitWorkflow,
    skippedWorkflowSteps,
    onsite: ticket.onsite,
    closureReason: ticket.closureReason,
    customerUserId: ticket.customerUserId,
    visits: ticket.visits,
    simulation: ticket.simulation,
    createdByAdminName: ticket.createdByAdminName,
    createdByAdminId: ticket.createdByAdminId,
    createdOnBehalfOfName: ticket.createdOnBehalfOfName,
  };
}

function assertTechnicalStatus(value: string): TechnicalSupportStatus {
  if (value === "new" || value === "working" || value === "onsite_request" || value === "resolved") return value;
  throw new Error(`Unsupported synthetic ticket status: ${value}`);
}

function assertInternalActionKind(value: string): InternalSupportActionKind {
  if (value === "ownership_taken" || value === "support_note" || value === "sms_prepared" ||
      value === "remote_troubleshooting" || value === "onsite_requested" ||
      value === "onsite_assigned" || value === "status_changed") return value;
  throw new Error(`Unsupported synthetic support action: ${value}`);
}

function assertCustomerStatus(value: string): CustomerSupportTicket["status"] {
  if (value === "new" || value === "working" || value === "onsite_request" || value === "resolved") return value;
  throw new Error(`Unsupported synthetic customer ticket status: ${value}`);
}

function assertCustomerPriority(value: string | undefined): CustomerSupportTicket["priority"] {
  if (value === undefined || value === "low" || value === "medium" || value === "high" || value === "critical") return value;
  throw new Error(`Unsupported synthetic ticket priority: ${value}`);
}



export const developmentJsonProvider = {
  async loadUnit(id: string): Promise<FleetUnit | null> {
    const scope = await loadDevelopmentAccountScope();
    if (!scope) return null;
    const { fleet } = await loadDevelopmentFixtures("fleet");
    const unit = scope.units.find((item) => item.id === id && (scope.user.role === "admin" ? fleet.unitIds.includes(item.id) : true));
    if (!unit) return null;
    return {
      ...withOfflineDuration(unit),
      accountGroup: scope.entities.accounts.find((account) => account.id === unit.accountId)?.name,
    };
  },
  async loadDashboard(): Promise<FleetDashboard & { batteryZeroUnits: number; lowBatteryUnits: number; noDataUnits: number }> {
    const scope = await loadDevelopmentAccountScope();
    if (!scope) throw new Error("A verified Development account with a valid customer scope is required.");
    const { fleet } = await loadDevelopmentFixtures("fleet");
    const scopedUnits = scope.user.role === "admin"
      ? scope.units.filter((unit) => fleet.unitIds.includes(unit.id))
      : scope.units;
    const units = scopedUnits.map((unit) => ({
      ...withOfflineDuration(unit),
      accountGroup: scope.entities.accounts.find((account) => account.id === unit.accountId)?.name,
    }));
    if (scope.user.role !== "admin") {
      const onlineUnits = units.filter((unit) => !unit.isOffline && !unit.noData && Boolean(unit.lastMessageTime)).length;
      const offlineUnits = units.filter((unit) => unit.isOffline).length;
      const noDataUnits = units.filter((unit) => unit.noData || !unit.lastMessageTime).length;
      const lowBatteryUnits = units.filter((unit) => unit.batteryStatus === "low" || (Number(unit.batteryVolts) > 0 && Number(unit.batteryVolts) < 8000)).length;
      const batteryZeroUnits = units.filter((unit) => Number(unit.batteryVolts) === 0).length;
      return {
        units,
        counters: { totalUnits: units.length, onlineUnits, offlineUnits },
        batteryZeroUnits,
        lowBatteryUnits,
        noDataUnits,
      };
    }
    return {
      units,
      counters: fleet.counters,
      batteryZeroUnits: fleet.counters.batteryZeroUnits,
      lowBatteryUnits: fleet.counters.lowBatteryUnits,
      noDataUnits: fleet.counters.noDataUnits,
    };
  },
  async loadObserverReports() {
    const scope = await loadDevelopmentAccountScope();
    if (!scope) return [];
    const { observerReports } = await loadDevelopmentFixtures("observerReports");
    return observerReports.reports.map((report) => {
      const scopedUnitIds = report.unitIds.filter((id) => scope.units.some((unit) => unit.id === id));
      const rows = scopedUnitIds.map((id) => {
        const unit = scope.units.find((item) => item.id === id);
        if (!unit) throw new Error(`Synthetic Observer report references unknown unit ${id}.`);
        return {
          unitId: unit.id,
          unitName: unit.name,
          accountName: scope.entities.accounts.find((account) => account.id === unit.accountId)?.name ?? "—",
          status: unit.noData ? "No Data" : unit.isOffline ? "Offline" : "Online",
          lastMessageTime: unit.lastMessageTime ?? "No data",
          location: unit.location ?? "—",
          batteryVolts: unit.batteryVolts ?? null,
        };
      });
      if (scope.user.role === "admin") return { ...report, rows };
      if (rows.length === 0) return null;
      const online = rows.filter((row) => row.status === "Online").length;
      const offline = rows.filter((row) => row.status === "Offline").length;
      return { ...report, unitIds: scopedUnitIds, summary: "Customer account fleet status.", result: `${rows.length} units · ${online} online · ${offline} offline`, rows };
    }).filter((report) => report !== null);
  },
  async loadObserverReportCenter() {
    const scope = await loadDevelopmentAccountScope();
    const reportCenter = (await loadDevelopmentFixtures("observerReports")).observerReports.reportCenter;
    if (!scope) return { ...reportCenter, sensorReadings: [] };
    if (scope.user.role === "admin") return reportCenter;
    const unitIds = new Set(scope.units.map((unit) => unit.id));
    return { ...reportCenter, sensorReadings: reportCenter.sensorReadings.filter((reading) => unitIds.has(reading.unitId)) };
  },
  async loadSmsMessages() {
    const scope = await loadDevelopmentAccountScope();
    if (!scope) return [];
    const { smsMessages } = await loadDevelopmentFixtures("smsMessages");
    return smsMessages.messages.filter((message) => scope.units.some((unit) => unit.id === message.unitId)).map((message) => {
      const unit = scope.units.find((item) => item.id === message.unitId);
      if (!unit) throw new Error(`Synthetic SMS fixture references unknown unit ${message.unitId}.`);
      return { ...message, unitName: unit.name };
    });
  },
  async loadSmsWorkspace() {
    const scope = await loadDevelopmentAccountScope();
    if (!scope) throw new Error("A verified Development account is required to load messaging data.");
    const { smsMessages, smsContacts, smsUnits, smsQuota } = await loadDevelopmentFixtures("smsMessages", "smsContacts", "smsUnits", "smsQuota");
    const visibleIds = new Set(scope.units.map(unit => unit.id));
    return {
      fixtureRevision: smsQuota.fixtureRevision,
      quota: smsQuota.settings,
      contacts: smsContacts.contacts.filter(contact => canDevelopmentIdentityReadAccount(scope.user, contact.accountId)),
      units: smsUnits.units.filter(unit => visibleIds.has(unit.id) && canDevelopmentIdentityReadAccount(scope.user, unit.accountId)),
      messages: smsMessages.messages.filter(message => visibleIds.has(message.unitId)).map(message => {
        const unit = scope.units.find(item => item.id === message.unitId)!;
        return { ...message, unitName: unit.name, deviceId: unit.identifier, customerName: scope.entities.accounts.find(account => account.id === unit.accountId)?.name };
      }),
    };
  },
  async loadMaintenanceRequests(): Promise<MaintenanceRequest[]> {
    const scope = await loadDevelopmentAccountScope();
    if (!scope) return [];
    const { maintenance } = await loadDevelopmentFixtures("maintenance");
    const requests: MaintenanceRequest[] = [];
    for (const { vehicleIds, ...request } of maintenance.requests) {
      const visibleVehicleIds = scope.user.role === "admin" ? vehicleIds : vehicleIds.filter((id) => scope.units.some((unit) => unit.id === id));
      if (visibleVehicleIds.length === 0 || (scope.user.role !== "admin" && visibleVehicleIds.length !== vehicleIds.length)) continue;
      requests.push({
      ...request,
      vehicles: visibleVehicleIds.map((id) => {
        const unit = scope.entities.units.find((item) => item.id === id);
        if (!unit) throw new Error(`Synthetic maintenance request references unknown unit ${id}.`);
        return { unitId: id, unitName: unit.name };
      }),
      });
    }
    return requests;
  },
  async loadMaintenanceRequest(id: string): Promise<MaintenanceRequest> {
    const request = (await this.loadMaintenanceRequests()).find((item) => item._id === id);
    if (!request) throw new Error("The requested synthetic fixture record was not found.");
    return request;
  },
  async loadMaintenanceVehicles(): Promise<MaintenanceVehicle[]> {
    const scope = await loadDevelopmentAccountScope();
    return scope ? scope.units.map((unit) => ({ id: unit.id, unitName: unit.name })) : [];
  },
  async loadInstallationCompanies(): Promise<InstallationCompany[]> {
    const scope = await loadDevelopmentAccountScope();
    if (!scope) return [];
    const companyIds = new Set(scope.units.map((unit) => unit.companyId));
    return scope.user.role === "admin" ? scope.entities.companies : scope.entities.companies.filter((company) => companyIds.has(company._id));
  },
  async loadInstallationReports(companyId = "", from = "", to = ""): Promise<InstallationReport[]> {
    const scope = await loadDevelopmentAccountScope();
    if (!scope) return [];
    const { installations } = await loadDevelopmentFixtures("installations");
    const unitIds = new Set(scope.units.map((unit) => unit.id));
    const companyIds = new Set(scope.units.map((unit) => unit.companyId));
    return installations.reports.filter((report) =>
      (!companyId || report.companyId === companyId) && (scope.user.role === "admin" || companyIds.has(report.companyId)) &&
      (!from || (report.installationDate ?? "") >= from) && (!to || (report.installationDate ?? "") <= to) &&
      (scope.user.role === "admin" || report.items.every((item) => unitIds.has(item.unitId))),
    ).map((report) => {
      const items = scope.user.role === "admin" ? report.items : report.items.filter((item) => unitIds.has(item.unitId));
      return {
        ...report,
        companyName: scope.entities.companies.find((company) => company._id === report.companyId)?.name,
        items: items.map((item) => ({ ...item, unitName: scope.entities.units.find((unit) => unit.id === item.unitId)?.name })),
      };
    }).filter((report) => scope.user.role === "admin" || report.items.length > 0);
  },
  async loadInstallationUnits(companyId: string): Promise<InstallationUnit[]> {
    const scope = await loadDevelopmentAccountScope();
    if (!scope) return [];
    return scope.units.filter((unit) => unit.companyId === companyId).map((unit) => ({ id: unit.id, name: unit.name }));
  },
  async listEligibleOfflineUnits(): Promise<TicketDataResult<OfflineUnitReference[]>> {
    if (!await verifyDevelopmentSessionUser()) {
      return { state: "error", data: [], source: "development-json", message: "Sign in to your Development customer account to load eligible units." };
    }
    const response = await fetch("/api/development/support-tickets/eligible-units", { cache: "no-store", credentials: "same-origin" });
    const payload: unknown = await response.json();
    if (!response.ok) {
      if (response.status === 401) clearDevelopmentSessionUser();
      const message = isRecord(payload) && typeof payload.error === "string" ? payload.error : "Eligible offline units could not be loaded.";
      return { state: "error", data: [], source: "development-json", message };
    }
    const localUser = readDevelopmentSessionUser();
    if (!isRecord(payload) || !isRecord(payload.user) ||
      typeof payload.user.id !== "string" || typeof payload.user.accountId !== "string" ||
      !localUser || localUser.id !== payload.user.id || localUser.accountId !== payload.user.accountId) {
      clearDevelopmentSessionUser();
      return { state: "error", data: [], source: "development-json", message: "Your Development session changed or expired. Sign in again to load eligible units." };
    }
    if (!Array.isArray(payload.units) || !payload.units.every((unit) =>
      isRecord(unit) && typeof unit.id === "string" && typeof unit.name === "string" &&
      typeof unit.offlineSince === "string" && typeof unit.offlineDurationHours === "number" &&
      unit.offlineDurationHours > 24 && unit.eligible === true,
    )) {
      throw new Error("The authenticated eligible-unit response is invalid.");
    }
    return ready(payload.units as OfflineUnitReference[]);
  },
  async listCustomerTickets(): Promise<TicketDataResult<CustomerSupportTicket[]>> {
    const { entities, support, adminOnBehalfTickets } = await loadDevelopmentFixtures("entities", "support", "adminOnBehalfTickets");
    const [submitted, user] = await Promise.all([loadSubmittedTickets(), loadDevelopmentIdentity()]);
    const { tickets: savedTickets, workflowSkips } = submitted;
    if (!user || (user.role !== "admin" && (user.role !== "customer" || !user.accountId))) {
      return { state: "error", data: [], source: "development-json", message: "Sign in to a mapped Development account to view support tickets." };
    }
    const visibleSavedTickets = recordsForDevelopmentIdentity(savedTickets, user)
      .filter((ticket) => canDevelopmentIdentityReadTicket(user, ticket, entities.units));
    const savedIds = new Set(savedTickets.map((ticket) => ticket.id));
    const visibleFixtureTickets = recordsForDevelopmentIdentity(support.tickets, user)
      .filter((ticket) => canDevelopmentIdentityReadTicket(user, ticket, entities.units));
    const simulatedTickets = readAdminOnBehalfTickets(adminOnBehalfTickets);
    const visibleSimulatedTickets = simulatedTickets.filter((ticket) => !savedIds.has(ticket.id) && canDevelopmentIdentityReadTicket(user, ticket, entities.units));
    const tickets: CustomerSupportTicket[] = [...visibleFixtureTickets.filter((ticket) => !savedIds.has(ticket.id)).map((ticket) => ({
      id: ticket.id,
      ticketNumber: ticket.ticketNumber,
      createdAt: ticket.createdAt,
      unitIds: ticket.unitIds,
      units: ticket.unitIds.map((id) => {
        const unit = entities.units.find((item) => item.id === id);
        if (!unit) throw new Error(`Synthetic ticket ${ticket.ticketNumber} references unknown unit ${id}.`);
        return { id: unit.id, name: unit.name, identifier: unit.identifier, offlineSince: unit.offlineSince, offlineDurationHours: unit.offlineDurationHours, eligible: unit.eligible };
      }),
      status: assertCustomerStatus(ticket.status),
      description: ticket.description,
      activity: ticket.activity.map((item) => ({ ...item, status: item.status ? assertCustomerStatus(item.status) : undefined })),
      priority: assertCustomerPriority(ticket.priority),
      onsite: ticket.onsite,
      accountId: ticket.accountId,
      accountName: entities.accounts.find((account) => account.id === ticket.accountId)?.name,
    })), ...visibleSavedTickets.map((ticket) => customerTicketFromFixture(ticket, entities, user.role === "admin" ? workflowSkips[ticket.id] : undefined)), ...visibleSimulatedTickets.map((ticket) => customerTicketFromFixture(ticket, entities))];
    tickets.sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt));
    return ready(tickets);
  },
  async loadCustomerTicketDetails(ticketId: string): Promise<TicketDataResult<CustomerTicketDetailRecord | null>> {
    const user = await loadDevelopmentIdentity();
    const visibleTickets = await this.listCustomerTickets();
    if (!user || visibleTickets.state === "error" || !visibleTickets.data.some((ticket) => ticket.id === ticketId)) {
      return { state: "error", data: null, source: "development-json", message: "This ticket is not available to the current Development account." };
    }
    const { supportTicketDetails, adminOnBehalfTickets } = await loadDevelopmentFixtures("supportTicketDetails", "adminOnBehalfTickets");
    const record = Object.entries(supportTicketDetails.tickets).find(([id]) => id === ticketId)?.[1];
    const { tickets: submittedTickets } = await loadSubmittedTickets();
    const savedTicket = submittedTickets.find((ticket) => ticket.id === ticketId);
    if (savedTicket) {
      if (!canDevelopmentIdentityReadAccount(user, savedTicket.accountId)) {
        return { state: "error", data: null, source: "development-json", message: "This ticket is not available to the current Development account." };
      }
      return ready({
        title: savedTicket.title,
        problem: savedTicket.description,
        conversation: [...(record?.conversation ?? []), ...(savedTicket.messages ?? [])],
        activityHistory: savedTicket.activity.filter((item) => item.customerVisible).map((item) => ({
          action: savedTicket.editHistory?.some(edit => item.id === `${savedTicket.id}-EDIT-${edit.version}`) ? "edited" : item.status === "new" ? "created" : "status_changed",
          byName: item.actorName ?? "Customer",
          createdAt: item.occurredAt,
          details: item.message,
        })),
      });
    }
    const simulatedTicket = readAdminOnBehalfTickets(adminOnBehalfTickets).find((ticket) => ticket.id === ticketId);
    if (simulatedTicket) {
      if (!canDevelopmentIdentityReadAccount(user, simulatedTicket.accountId, simulatedTicket.customerUserId)) {
        return { state: "error", data: null, source: "development-json", message: "This ticket is not available to the current Development account." };
      }
      return ready({
        title: simulatedTicket.title,
        problem: simulatedTicket.description,
        conversation: [],
        activityHistory: simulatedTicket.activity.map((item) => ({
          action: "created",
          byName: simulatedTicket.createdOnBehalfOfName,
          createdAt: item.occurredAt,
          details: "A support ticket was created for your account.",
        })),
      });
    }
    if (!record) throw new Error(`Synthetic support ticket details are missing for ${ticketId}.`);
    return ready(record);
  },
  async editCustomerTicket(request: import("@/features/operations/support-ticket-contract").CustomerTicketEditRequest): Promise<TicketDataResult<CustomerSupportTicket | null>> {
    const response = await fetch("/api/development/support-tickets", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "edit_customer_ticket", ...request }) });
    const payload: unknown = await response.json();
    if (!response.ok) return { state: "error", data: null, statusCode: response.status, source: "development-json", message: isRecord(payload) && typeof payload.error === "string" ? payload.error : "The ticket could not be edited." };
    if (!isRecord(payload) || !isPersistedCustomerTicket(payload.ticket)) throw new Error("The saved ticket edit response is invalid.");
    const { entities } = await loadDevelopmentFixtures("entities");
    const ticket = customerTicketFromFixture(payload.ticket, entities);
    window.dispatchEvent(new Event("observer:ticket-updated"));
    return { state: "ready", data: ticket, source: "development-json", message: "Ticket changes saved and recorded in its history." };
  },
  async createCustomerTicket(request: CustomerTicketCreateRequest): Promise<TicketDataResult<CustomerSupportTicket | null>> {
    const response = await fetch("/api/development/support-tickets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
    });
    const payload: unknown = await response.json();
    if (!response.ok) {
      const message = isRecord(payload) && typeof payload.error === "string" ? payload.error : "The support ticket could not be saved to local JSON.";
      return { state: "error", data: null, source: "development-json", message };
    }
    if (!isRecord(payload) || !isPersistedCustomerTicket(payload.ticket)) {
      throw new Error("The locally saved support-ticket response is invalid.");
    }
    const { entities } = await loadDevelopmentFixtures("entities");
    const ticket = customerTicketFromFixture(payload.ticket, entities);
    return { state: "ready", data: ticket, source: "development-json", message: `Ticket ${ticket.ticketNumber} was saved to local JSON.` };
  },
  async createAdminOnBehalfTicket(request: { customerUserId: string; accountId: string; unitIds: string[]; title: string; description: string; priority: CustomerTicketPriority }): Promise<AdminTicketCreationResult> {
    const response = await fetch("/api/development/support-tickets", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "create_on_behalf", ...request }) });
    const payload: unknown = await response.json();
    if (!response.ok || !isRecord(payload) || !isPersistedCustomerTicket(payload.ticket)) return { state: "error", data: null, message: isRecord(payload) && typeof payload.error === "string" ? payload.error : "Ticket creation failed." };
    const { entities, authUsers } = await loadDevelopmentFixtures("entities", "authUsers");
    const saved = payload.ticket;
    const account = entities.accounts.find(item => item.id === saved.accountId)!;
    const customer = authUsers.users.find(item => item.id === request.customerUserId);
    const mapped = customerTicketFromFixture(payload.ticket, entities);
    window.dispatchEvent(new Event("observer:ticket-updated"));
    return { state: "ready", data: { ...mapped, account: { ...account, customerName: customer?.displayName }, activity: [], internalActions: [] }, source: "development-json", created: true, message: `Ticket ${mapped.ticketNumber} saved and shared with the customer.` };
  },
  async takeCustomerTicketOwnership(ticketId: string): Promise<TicketDataResult<null>> {
    const response = await fetch("/api/development/support-tickets", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticketId }),
    });
    const payload: unknown = await response.json();
    if (!response.ok) {
      const message = isRecord(payload) && typeof payload.error === "string" ? payload.error : "The ticket could not be accepted.";
      return { state: "error", data: null, source: "development-json", message };
    }
    if (!isRecord(payload) || !isPersistedCustomerTicket(payload.ticket)) {
      throw new Error("The updated local support-ticket response is invalid.");
    }
    return { state: "ready", data: null, source: "development-json", message: `Ticket ${payload.ticket.ticketNumber} accepted and moved to Working.` };
  },
  // Shared workflows are saved through the authenticated Development ticket API.
  async updateTechnicalTicketUnitWorkflow(request: UnitWorkflowRequest): Promise<TicketDataResult<null>> {
    const response = await fetch("/api/development/support-tickets", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
    });
    const payload: unknown = await response.json();
    if (!response.ok) {
      const message = isRecord(payload) && typeof payload.error === "string" ? payload.error : "The unit workflow could not be saved.";
      return { state: "error", data: null, source: "development-json", message };
    }
    if (request.action === "skip_workflow_step") {
      if (!isRecord(payload) || payload.ticketId !== request.ticketId || !Array.isArray(payload.skippedWorkflowSteps) ||
          !payload.skippedWorkflowSteps.every((step) =>
            step === "initial_check" || step === "customer_confirmation" || step === "send_to_technician",
          )) {
        throw new Error("The saved workflow-skip response is invalid.");
      }
      return { state: "ready", data: null, source: "development-json", message: "Step marked Skipped. No owner, technician, or ticket data was changed." };
    }
    if (!isRecord(payload) || !isPersistedCustomerTicket(payload.ticket)) throw new Error("The saved unit workflow response is invalid.");
    const messages: Record<UnitWorkflowRequest["action"], string> = {
      transfer_ticket: "Ticket responsibility transferred and recorded in history.",
      reschedule_visit: "Visit changes saved. Technician delivery remains pending integration.",
      simulate_delivery: "Simulated delivery outcome saved. No external message was sent.",
      simulate_connectivity: "Simulated connectivity saved for this training ticket only. Use Refresh Status to verify the next workflow step.",
      move_ticket: "Ticket status saved. The customer can see the update.",
      record_group_confirmation: "Customer responses and follow-up saved for the selected units.",
      close_no_fault: "Ticket closed: intentional stop, no repair required. The customer has an update.",
      assign_technician_group: "The agreed visit and all unit assignments were saved together. Technician delivery is pending integration.",
      record_technician_completion: "Repair evidence saved. The assigned units are now in Engineer Review.",
      record_engineer_decision: "Engineer decision saved. Closure requires every repair approved and current Online communication.",
      request_repair_resubmission: "Evidence resubmission requested and saved.",
      refresh_recovery_status: recoveryStatusMessage(payload.ticket),
      finish_recovered_ticket: "Ticket completed. The customer has an update in Observer confirming the units are back online.",
      reset_test_workflow: "Test workflow history and test assignments were reset.",
      record_check_pending: "Check message recorded as Pending Integration. No command was sent.",
      refresh_unit_status: "Unit status refreshed from the Development data source.",
      record_customer_response: "Customer response recorded in the Development ticket.",
      // EDIT BY NADA: The recorded source stays Technical Support; this does not invent customer contact.
      record_support_escalation: "Technical Support onsite assessment recorded. No customer response was recorded.",
      create_technician_request: "Technician request saved in Development. Delivery to the technician is Pending Integration.",
      skip_workflow_step: "Step marked Skipped. No owner, technician, or ticket data was changed.",
    };
    window.dispatchEvent(new Event("observer:ticket-updated"));
    return { state: "ready", data: null, source: "development-json", message: payload.ticket.status === "resolved" && request.action === "refresh_recovery_status" ? "Ticket completed. Every required repair was approved and current communication was verified." : messages[request.action] };
  },
  async loadTechnicalSupportWorkspace(): Promise<TicketDataResult<SupportWorkspaceData>> {
    const user = await loadDevelopmentIdentity();
    if (!user || user.role !== "admin") {
      return { state: "error", data: { tickets: [], accounts: [], technicians: [] }, source: "development-json", message: "A verified Development Admin session is required for Technical Support." };
    }
    const { entities, support, adminOnBehalfTickets, authUsers } = await loadDevelopmentFixtures("entities", "support", "adminOnBehalfTickets", "authUsers");
    const submitted = await loadSubmittedTickets();
    const testFixtures = user?.role === "admin" && (user.email === "admin@gmail.com" || user.id === "SYN-USER-WORKFLOW-REVIEW")
      ? await loadDevelopmentFixtures("technicalSupportTestCustomers", "technicalSupportTestUnits", "technicalSupportTestTechnicians")
      : null;
    const { tickets: savedTickets, workflowSkips } = submitted;
    const savedIds = new Set(savedTickets.map((ticket) => ticket.id));
    const testAccount = testFixtures && (testFixtures.technicalSupportTestCustomers.scopeEmail === user.email || user.id === "SYN-USER-WORKFLOW-REVIEW")
      ? testFixtures.technicalSupportTestCustomers.customers.map((customer) => ({ id: customer.accountId, name: customer.companyName, customerName: customer.name }))
      : [];
    const scopedEntities = {
      ...entities,
      accounts: [...entities.accounts, ...testAccount],
      units: [...entities.units, ...(testFixtures?.technicalSupportTestUnits.units ?? []).map((unit) => ({
        id: unit.id,
        accountId: unit.accountId,
        name: unit.name,
        identifier: unit.deviceId,
        offlineSince: unit.lastCommunicationAt,
        offlineDurationHours: unit.offlineDurationHours,
        eligible: unit.offlineDurationHours > 24,
        isOffline: unit.connectionStatus === "offline",
        lastMessageTime: unit.lastCommunicationAt,
      }))],
    };
    const accounts: SupportAccountReference[] = user.role === "admin"
      ? scopedEntities.accounts
      : scopedEntities.accounts.filter((account) => account.id === user.accountId);
    const adminCustomers = accounts.map((account) => { const customer = authUsers.users.find((item) => item.role === "customer" && item.accountId === account.id); return { ...account, email: customer?.email, customerUserId: customer?.id }; });
    const visibleSavedTickets = recordsForDevelopmentIdentity(savedTickets, user);
    const visibleFixtureTickets = recordsForDevelopmentIdentity(support.tickets, user);
    const simulatedTickets = readAdminOnBehalfTickets(adminOnBehalfTickets);
    const tickets: InternalTechnicalSupportTicket[] = [...visibleFixtureTickets.filter((ticket) => !savedIds.has(ticket.id)).map((ticket) => {
      const account = accounts.find((item) => item.id === ticket.accountId);
      if (!account) throw new Error(`Synthetic ticket ${ticket.ticketNumber} references an unknown account.`);
      const owner = entities.technicians.find((item) => item.id === ticket.ownerId);
      return {
        id: ticket.id,
        ticketNumber: ticket.ticketNumber,
        createdAt: ticket.createdAt,
        unitIds: ticket.unitIds,
        units: ticket.unitIds.map((id) => {
          const unit = scopedEntities.units.find((item) => item.id === id);
          if (!unit) throw new Error(`Synthetic ticket ${ticket.ticketNumber} references unknown unit ${id}.`);
          return {
            id: unit.id,
            name: unit.name,
            identifier: unit.identifier,
            offlineSince: unit.offlineSince,
            offlineDurationHours: unit.offlineDurationHours,
            eligible: unit.offlineDurationHours > 24,
          };
        }),
        account,
        status: assertTechnicalStatus(ticket.status),
        priority: assertCustomerPriority(ticket.priority),
        title: ticket.description,
        description: ticket.description,
        activity: ticket.activity.map((item) => ({
          ...item,
          status: item.status ? assertTechnicalStatus(item.status) : undefined,
          visibility: item.customerVisible ? "customer" as const : "internal" as const,
        })),
        internalActions: ticket.activity.filter((item) => !item.customerVisible).map((item) => ({
          ...item,
          status: item.status ? assertTechnicalStatus(item.status) : undefined,
          visibility: "internal" as const,
        })),
        skippedWorkflowSteps: workflowSkips[ticket.id],
        owner,
        onsite: ticket.onsite,
      };
    }), ...visibleSavedTickets.map((ticket) => {
      const account = accounts.find((item) => item.id === ticket.accountId);
      if (!account) throw new Error(`Locally saved ticket ${ticket.ticketNumber} references an unknown account.`);
      const customerTicket = customerTicketFromFixture(ticket, scopedEntities, user.role === "admin" ? workflowSkips[ticket.id] : undefined);
      const activity = ticket.activity.map((item) => {
        const { actionKind, actorId, actorName, ...customerActivity } = item;
        return {
          ...customerActivity,
          status: assertTechnicalStatus(item.status),
          visibility: item.customerVisible ? "customer" as const : "internal" as const,
          ...(actionKind ? { actionKind: assertInternalActionKind(actionKind) } : {}),
          ...(actorName ? { actorName } : {}),
          ...(actorId ? { actorId } : {}),
        };
      });
      return {
        ...customerTicket,
        title: ticket.title,
        account,
        activity,
        internalActions: activity.filter((item) => item.visibility === "internal"),
        skippedWorkflowSteps: workflowSkips[ticket.id],
        owner: ticket.ownerId
          ? (ticket.ownerName
              ? { id: ticket.ownerId, displayName: ticket.ownerName }
              : entities.technicians.find((item) => item.id === ticket.ownerId))
          : undefined,
      };
    }), ...simulatedTickets.filter(ticket => !savedIds.has(ticket.id)).map((ticket) => {
      const account = adminCustomers.find((item) => item.id === ticket.accountId);
      if (!account) throw new Error("Simulated ticket references an unknown customer account.");
      const mapped = customerTicketFromFixture(ticket, scopedEntities);
      const activity = ticket.activity.map((item) => {
        const { actionKind, ...entry } = item;
        return {
          ...entry,
          status: assertTechnicalStatus(item.status),
          visibility: item.customerVisible ? "customer" as const : "internal" as const,
          ...(actionKind ? { actionKind: assertInternalActionKind(actionKind) } : {}),
          ...(item.actorId ? { actorId: item.actorId } : {}),
          ...(item.actorName ? { actorName: item.actorName } : {}),
        };
      });
      return {
        ...mapped,
        account,
        activity,
        internalActions: activity.filter((item) => item.visibility === "internal"),
        owner: ticket.ownerId
          ? ticket.ownerName
            ? { id: ticket.ownerId, displayName: ticket.ownerName }
            : entities.technicians.find((item) => item.id === ticket.ownerId)
          : undefined,
        createdByAdminName: ticket.createdByAdminName,
    createdByAdminId: ticket.createdByAdminId,
        createdOnBehalfOfName: ticket.createdOnBehalfOfName,
        developmentOrigin: "admin_on_behalf_mock" as const,
      };
    })];
    tickets.sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt));
    // EDIT BY NADA: Isolated test technicians are visible only to the dedicated Development admin, never to customer accounts.
    const isolatedTestTechnicians = testFixtures && testFixtures.technicalSupportTestTechnicians.scopeEmail === user.email
      ? testFixtures.technicalSupportTestTechnicians.technicians
      : [];
    // The wizard uses the same customer and unit references as shared ticket creation.
    const adminTicketCreation = user.role === "admin" && canHandleSupport(user) ? {
      customers: adminCustomers.filter((account) => Boolean(account.email)),
      units: scopedEntities.units.map((unit) => ({
        id: unit.id,
        accountId: unit.accountId,
        name: unit.name,
        identifier: unit.identifier,
        offlineSince: unit.offlineSince,
        offlineDurationHours: unit.offlineDurationHours,
        eligible: unit.eligible === true,
        isOffline: unit.isOffline === true,
        lastMessageTime: unit.lastMessageTime,
            noData: "noData" in unit && unit.noData === true,
      })),
    } : undefined;
    return ready({ tickets: tickets.filter(ticket => canReadWorkflowTicket(ticket, user)), accounts, technicians: [...entities.technicians, ...isolatedTestTechnicians], supportEmployees: authUsers.users.filter(person => person.role === "admin" && canHandleSupport(person)).map(person => ({ id: person.id, displayName: person.displayName })), adminTicketCreation });
  },
  async loadEngineerReviewWorkspace(): Promise<TicketDataResult<EngineerReviewWorkspaceData>> {
    const user = await loadDevelopmentIdentity();
    if (!user || user.role !== "admin") return { state: "error", data: { visits: [], units: [] }, message: "A verified employee session is required." };
    const [{ tickets }, { entities }] = await Promise.all([loadSubmittedTickets(), loadDevelopmentFixtures("entities")]);
    const isolated = tickets.some(ticket => ticket.id === "SYN-TICKET-900") ? await loadDevelopmentFixtures("technicalSupportTestCustomers", "technicalSupportTestUnits") : null;
    const data = repairWorkspace(tickets, {
      units: [...entities.units, ...(isolated?.technicalSupportTestUnits.units ?? []).map(unit => ({ id: unit.id, name: unit.name, identifier: unit.deviceId }))],
      accounts: [...entities.accounts, ...(isolated?.technicalSupportTestCustomers.customers ?? []).map(customer => ({ id: customer.accountId, name: customer.companyName }))],
    });
    return { state: data.units.length ? "ready" : "empty", data, source: "development-json", message: "Saved technician assignments and repair evidence for shared support tickets." };
  },
  async loadMaintenanceReportCompanies(): Promise<Company[]> {
    const scope = await loadDevelopmentAccountScope();
    if (!scope) return [];
    const companyIds = new Set(scope.units.map((unit) => unit.companyId));
    return (scope.user.role === "admin" ? scope.entities.companies : scope.entities.companies.filter((company) => companyIds.has(company._id)))
      .map(({ _id, name }) => ({ id: _id, name }));
  },
  async readMaintenanceReportUser(): Promise<{ role: string; accountId?: string } | null> {
    const user = await loadDevelopmentIdentity();
    return user ? { role: user.role, ...(user.accountId ? { accountId: user.accountId } : {}) } : null;
  },
  async loadMaintenanceReports(companyId = "", from = "", to = ""): Promise<Report[]> {
    const scope = await loadDevelopmentAccountScope();
    if (!scope) return [];
    const { maintenanceReports } = await loadDevelopmentFixtures("maintenanceReports");
    const unitIds = new Set(scope.units.map((unit) => unit.id));
    const companyIds = new Set(scope.units.map((unit) => unit.companyId));
    const fixtureReports = maintenanceReports.reports.filter((report) =>
      (!companyId || report.companyId === companyId) && (scope.user.role === "admin" || companyIds.has(report.companyId)) &&
      (!from || (report.maintenanceDate ?? "") >= from) && (!to || (report.maintenanceDate ?? "") <= to) &&
      (scope.user.role === "admin" || Boolean(report.items?.length) && report.items.every((item) => unitIds.has(item.unitId))),
    ).map((report) => {
      const items = scope.user.role === "admin" ? report.items : report.items.filter((item) => unitIds.has(item.unitId));
      return {
        ...report,
        companyName: scope.entities.companies.find((company) => company._id === report.companyId)?.name,
        items: items.map((item) => ({ ...item, unitName: scope.entities.units.find((unit) => unit.id === item.unitId)?.name })),
      };
    }).filter((report) => scope.user.role === "admin" || Boolean(report.items?.length));
    const savedReports = operationReportsForDevelopmentIdentity(browserOperationReportStore().list(), scope.user).filter((report) =>
      (!companyId || report.companyId === companyId) && (!from || report.maintenanceDate >= from) && (!to || report.maintenanceDate <= to),
    ).map((report) => ({ ...report, canDelete: report.ownerId === scope.user.id, photoCount: report.photos.length }));
    return [...savedReports, ...fixtureReports.map((report) => ({ ...report, canDelete: false, photoCount: 0 }))];
  },
  async loadMaintenanceReportUnits(companyId: string): Promise<Unit[]> {
    const scope = await loadDevelopmentAccountScope();
    return scope ? scope.units.filter((unit) => unit.companyId === companyId).map((unit) => ({ id: unit.id, name: unit.name })) : [];
  },
  async loadOperationReportScanDevices(): Promise<{ id: string; identifier: string; label: string }[]> {
    const scope = await loadDevelopmentAccountScope();
    if (!scope) return [];
    const { operationReportDevices } = await loadDevelopmentFixtures("operationReportDevices");
    return operationReportDevices.devices.map((device) => ({ ...device }));
  },
  async createMaintenanceReport(form: FormData): Promise<{ success: boolean; error?: string }> {
    const scope = await loadDevelopmentAccountScope();
    if (!scope) throw new Error("A verified Development session is required to create an Operation Report.");
    const companyId = String(form.get("companyId") ?? ""), maintenanceDate = String(form.get("maintenanceDate") ?? ""), employeeName = String(form.get("employeeName") ?? "").trim(), jobTitle = String(form.get("jobTitle") ?? "").trim();
    const company = scope.entities.companies.find((item) => item._id === companyId);
    if (!company || !maintenanceDate || !employeeName || !jobTitle || (scope.user.role !== "admin" && !scope.units.some((unit) => unit.companyId === companyId))) throw new Error("The selected company or required Operation Report details are invalid.");
    let items: unknown;
    try { items = JSON.parse(String(form.get("items") ?? "")); } catch { throw new Error("Operation Report vehicle details are invalid."); }
    if (!Array.isArray(items) || items.length === 0 || !items.every((item) => item && typeof item === "object" && ["unitId", "unitName", "imei", "serialNumber", "simNumber", "oldImei", "oldSerialNumber", "oldSimNumber", "notes"].every((key) => typeof (item as Record<string, unknown>)[key] === "string"))) throw new Error("Operation Report vehicle details are invalid.");
    const scopedItems = items as DevelopmentOperationReportItem[];
    if (!scopedItems.every((item) => item.unitId.startsWith("manual:") || scope.units.some((unit) => unit.id === item.unitId && unit.name === item.unitName && unit.companyId === companyId))) throw new Error("Every selected vehicle must belong to the verified Development account.");
    const photos = await Promise.all(Array.from(form.entries()).filter(([key, value]) => key.startsWith("photos_") && typeof value !== "string").map(async ([, value]) => {
      const file = value as File, bytes = new Uint8Array(await file.arrayBuffer());
      let binary = ""; bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
      return { name: file.name, type: file.type || "application/octet-stream", dataUrl: `data:${file.type || "application/octet-stream"};base64,${btoa(binary)}` };
    }));
    browserOperationReportStore().create({ ownerId: scope.user.id, ownerRole: scope.user.role, ...(scope.user.accountId ? { accountId: scope.user.accountId } : {}), companyId, companyName: company.name, maintenanceDate, employeeName, jobTitle, createdByName: scope.user.email, items: scopedItems, photos });
    return { success: true };
  },
  async deleteMaintenanceReport(reportId: string): Promise<{ success: boolean; error?: string }> {
    const scope = await loadDevelopmentAccountScope();
    if (!scope) throw new Error("A verified Development session is required to delete an Operation Report.");
    return { success: browserOperationReportStore().remove(reportId, scope.user.id) };
  },
  developmentOperationReportPdfUrl,
};

export function unavailableFixtureMutation(action: string): Error {
  return new Error(`${action} is disabled in synthetic fixture mode. No changes were saved and no messages were sent.`);
}
