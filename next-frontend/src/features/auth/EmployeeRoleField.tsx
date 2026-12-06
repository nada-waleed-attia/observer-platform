"use client";
// EDIT BY NADA: Keep native form validation and keyboard selection with a styled role picker.
import { FiBriefcase, FiChevronDown, FiHeadphones, FiShield, FiUsers } from "react-icons/fi";
import { employeeRoles, type EmployeeRole } from "./employee-roles";
export default function EmployeeRoleField({ value, onChange, disabled }: { value: EmployeeRole | ""; onChange: (value: EmployeeRole | "") => void; disabled: boolean }) {
  const RoleIcon = value === "admin" ? FiShield : value === "technical_support" ? FiHeadphones : value === "hr" ? FiUsers : FiBriefcase;
  return <div className="field auth-employee-field">
    <label htmlFor="employee-role">Employee role</label>
    <div className="auth-role-picker">
      <span className="auth-role-picker-icon" aria-hidden="true"><RoleIcon /></span>
      <select id="employee-role" name="employeeRole" value={value} onChange={event => onChange(event.target.value as EmployeeRole | "")} disabled={disabled} required>
        <option value="" disabled hidden>Select your role</option>
        {employeeRoles.map(role => <option key={role.value} value={role.value}>{role.label}</option>)}
      </select>
      <FiChevronDown className="auth-role-picker-chevron" aria-hidden="true" />
    </div>
  </div>;
}
