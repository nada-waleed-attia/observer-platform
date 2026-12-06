// EDIT BY NADA: Employee departments share administrator permissions for now.
export const employeeRoles = [
  { value: "admin", label: "Admin" },
  { value: "technical_support", label: "Technical Support" },
  { value: "hr", label: "HR" },
] as const;
export type EmployeeRole = typeof employeeRoles[number]["value"];
export function isEmployeeRole(value: unknown): value is EmployeeRole {
  return employeeRoles.some(role => role.value === value);
}
export function accountEmployeeRole(account: { role: string; employeeRole?: unknown }): EmployeeRole | undefined {
  return account.role === "admin" ? isEmployeeRole(account.employeeRole) ? account.employeeRole : "admin" : undefined;
}
