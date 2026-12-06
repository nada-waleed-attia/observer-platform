"use client";

// EDIT BY NADA: Development Customer routes are allow-listed only after the server-verified session is matched to its fixture identity.
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { readDevelopmentSessionUser, useDevelopmentSessionUser, verifyDevelopmentSessionUser } from "./development-session";
import { isDevelopmentJsonMode } from "@/features/preview-data/dataMode";
import { isDevelopmentCustomerRouteAllowed } from "@/features/preview-data/customer-data-scope";

type GateState = "checking" | "ready" | "unavailable";

export default function DevelopmentCustomerAccessGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const developmentUser = useDevelopmentSessionUser();
  const developmentMode = isDevelopmentJsonMode();
  const isLoginPage = pathname === "/login.html" || pathname === "/employee-login.html";
  const [state, setState] = useState<GateState>("checking");
  const [verifiedUserId, setVerifiedUserId] = useState<string | null>(null);
  const [verifiedPath, setVerifiedPath] = useState<string | null>(null);

  useEffect(() => {
    if (!developmentMode || isLoginPage) return;
    let active = true;
    void verifyDevelopmentSessionUser().then((verified) => {
      if (!active) return;
      const user = verified ? readDevelopmentSessionUser() : null;
      if (!user) {
        router.replace("/login.html");
        return;
      }
      if (user.role === "customer" && !isDevelopmentCustomerRouteAllowed(pathname ?? "")) {
        router.replace("/index.html");
        return;
      }
      if (user.role !== "customer" && user.role !== "admin") {
        router.replace("/login.html");
        return;
      }
      setVerifiedUserId(user.id);
      setVerifiedPath(pathname);
      setState("ready");
    }).catch(() => {
      if (active) setState("unavailable");
    });
    return () => { active = false; };
  }, [developmentMode, developmentUser?.id, isLoginPage, pathname, router]);

  if (!developmentMode || isLoginPage) return children;
  if (state === "ready" && verifiedUserId && verifiedUserId === developmentUser?.id && verifiedPath === pathname) {
    return <div key={verifiedUserId}>{children}</div>;
  }
  if (state === "unavailable" && verifiedPath === pathname) {
    return <main className="observer-session-error" role="alert">
      <p>Your Development account could not be verified. No account data is available.</p>
      <Link href="/login.html">Return to login</Link>
    </main>;
  }
  return <main role="status" aria-live="polite">Verifying Development account…</main>;
}
