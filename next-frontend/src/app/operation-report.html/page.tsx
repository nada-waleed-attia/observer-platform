// EDIT BY NADA: Operation Report is the active frontend route; report transport contracts remain unchanged.
import type { Metadata } from "next";
import MaintenanceReport from "@/features/maintenance-report/MaintenanceReport";
import EmployeePageGate from "@/features/auth/EmployeePageGate";

export const metadata: Metadata = { title: "Observer Fleet · Operation Report" };

export default function Page() {
  return <EmployeePageGate><MaintenanceReport /></EmployeePageGate>;
}
