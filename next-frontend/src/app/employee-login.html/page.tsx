// EDIT BY NADA: Employees have a dedicated public sign-in route.
import { isDevelopmentJsonMode } from "@/features/preview-data/dataMode";
import Login from "@/features/auth/Login";
import DevelopmentJsonLogin from "@/features/auth/DevelopmentJsonLogin";
export const metadata = { title: "Observer | Employee Login", referrer: "no-referrer" as const };
export default function EmployeeLoginPage() {
  return isDevelopmentJsonMode() ? <DevelopmentJsonLogin employee /> : <Login employee />;
}
