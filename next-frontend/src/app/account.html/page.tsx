// EDIT BY NADA: The account route uses the shared global header and reads no data beyond the existing authenticated session.
import AccountProfile from "@/features/auth/AccountProfile";

export const metadata = { title: "Observer | Account profile", referrer: "no-referrer" as const };

export default function AccountPage() { return <AccountProfile />; }
