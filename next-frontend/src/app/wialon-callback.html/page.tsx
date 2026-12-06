// EDIT BY NADA: The browser owns fragment extraction; no callback token is read during server rendering.
import WialonCallback from "@/features/auth/WialonCallback";
export const metadata = { title: "Observer | Signing you in...", referrer: "no-referrer" as const };
export default function CallbackPage() { return <WialonCallback />; }
