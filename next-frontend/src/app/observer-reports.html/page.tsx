// EDIT BY NADA: Migrate only the existing Observer Reports URL and document title.
import type { Metadata } from "next";
import ObserverReports from "@/features/observer-reports/ObserverReports";

export const metadata: Metadata = {
  title: "Observer - Reports",
};

export default function ObserverReportsPage() {
  return <ObserverReports />;
}
