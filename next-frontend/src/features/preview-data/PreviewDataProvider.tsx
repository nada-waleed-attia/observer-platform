"use client";
// EDIT BY NADA: Development JSON fixtures are selected separately from authenticated Backend adapters.
import { createContext, useContext, type ReactNode } from "react";
import { isDevelopmentJsonMode } from "./dataMode";
import { createSelectiveFixtureLoader } from "./selective-fixture-loader";

export type PreviewDataMode = "development-json" | "backend";
const PreviewDataContext = createContext<PreviewDataMode>("backend");
export { isDevelopmentJsonMode } from "./dataMode";

export function PreviewDataProvider({ children }: { children: ReactNode }) {
  const mode: PreviewDataMode = isDevelopmentJsonMode() ? "development-json" : "backend";
  return <PreviewDataContext.Provider value={mode}>{children}</PreviewDataContext.Provider>;
}

export function usePreviewDataMode(): PreviewDataMode {
  return useContext(PreviewDataContext);
}

const fixtureLoaders = {
  entities: () => import("../../../integration/json/fixture-entities.json"),
  fleet: () => import("../../../integration/json/fixture-fleet.json"),
  support: () => import("../../../integration/json/fixture-support-tickets.json"),
  supportTicketDetails: () => import("../../../integration/json/fixture-support-ticket-details.json"),
  maintenance: () => import("../../../integration/json/fixture-maintenance.json"),
  installations: () => import("../../../integration/json/fixture-installations.json"),
  maintenanceReports: () => import("../../../integration/json/fixture-maintenance-reports.json"),
  operationReportDevices: () => import("../../../integration/json/fixture-operation-report-devices.json"),
  engineerReview: () => import("../../../integration/json/fixture-engineer-review.json"),
  observerReports: () => import("../../../integration/json/fixture-observer-reports.json"),
  smsMessages: () => import("../../../integration/json/fixture-sms-messages.json"),
  smsContacts: () => import("../../../integration/json/fixture-sms-contacts.json"),
  smsUnits: () => import("../../../integration/json/fixture-sms-units.json"),
  smsQuota: () => import("../../../integration/json/fixture-sms-quota.json"),
  technicalSupportTestCustomers: () => import("../../../integration/json/technical-support-test-customers.json"),
  technicalSupportTestUnits: () => import("../../../integration/json/technical-support-test-units.json"),
  technicalSupportTestTechnicians: () => import("../../../integration/json/technical-support-test-technicians.json"),
  adminOnBehalfTickets: () => import("../../../integration/json/fixture-admin-on-behalf-tickets.json"),
  authUsers: () => import("../../../integration/json/fixture-auth-users.json"),
};
const loadFixtureValues = createSelectiveFixtureLoader(fixtureLoaders);

export type DevelopmentFixtureName = keyof typeof fixtureLoaders;

export async function loadDevelopmentFixtures<K extends DevelopmentFixtureName>(...names: [K, ...K[]]) {
  if (!isDevelopmentJsonMode()) throw new Error("Development JSON fixtures are disabled outside local Development mode.");
  return loadFixtureValues(...names);
}
