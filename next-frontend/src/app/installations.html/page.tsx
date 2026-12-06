// EDIT BY NADA: The React workspace uses only the established installation-report API contract.
import type { Metadata } from "next";
import { OperationsWorkspace } from "@/features/operations/OperationsWorkspace";
import EmployeePageGate from "@/features/auth/EmployeePageGate";

export const metadata: Metadata = {
  title: "Observer · Installation reports",
};

export default function Page() {
  return <EmployeePageGate><OperationsWorkspace kind="installations" /></EmployeePageGate>;
}
