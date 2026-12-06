// EDIT BY NADA: Production keeps the real login flow; local Development uses the JSON test identity.
import { isDevelopmentJsonMode } from "@/features/preview-data/dataMode";
import Login from "@/features/auth/Login";
import DevelopmentJsonLogin from "@/features/auth/DevelopmentJsonLogin";
export const metadata = { title: "Observer | Login", referrer: "no-referrer" as const };
export default function LoginPage() {
  return isDevelopmentJsonMode() ? <DevelopmentJsonLogin /> : <Login />;
}
