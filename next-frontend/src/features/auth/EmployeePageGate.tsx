"use client";

// EDIT BY NADA: Employee report pages mount only after backend access is verified; Development uses the shared route gate.
import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { isDevelopmentJsonMode } from "@/features/preview-data/dataMode";
import { readReportSession, ReportApiError } from "@/features/observer-reports/report-api";

export default function EmployeePageGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const developmentMode = isDevelopmentJsonMode();
  const [state, setState] = useState<"checking" | "allowed" | "unavailable">("checking");

  useEffect(() => {
    if (developmentMode) return;
    let active = true;
    void readReportSession(true).then(({ user }) => {
      if (!active) return;
      if (user.role !== "admin") { router.replace("/index.html"); return; }
      setState("allowed");
    }).catch((cause: unknown) => {
      if (!active) return;
      if (cause instanceof ReportApiError && cause.status === 401) router.replace("/login.html");
      else setState("unavailable");
    });
    return () => { active = false; };
  }, [developmentMode, router]);

  if (developmentMode || state === "allowed") return children;
  if (state === "unavailable") return <main role="alert"><p>Your access could not be verified. Please try again.</p><button type="button" onClick={() => window.location.reload()}>Retry</button></main>;
  return <main role="status">Verifying workspace access…</main>;
}
