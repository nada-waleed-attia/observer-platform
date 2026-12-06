"use client";
/* eslint-disable @next/next/no-css-tags */
// EDIT BY NADA: A read-only account page presents only identity fields supplied by the existing authenticated session.
import { useEffect, useState } from "react";
import Link from "next/link";
import { isDevelopmentJsonMode } from "@/features/preview-data/dataMode";
import { readReportSession, ReportApiError, type SessionUser } from "@/features/observer-reports/report-api";
import { useDevelopmentSessionUser } from "./development-session";
import { employeeRoles } from "./employee-roles";

function roleLabel(role: string) { return role === "admin" ? "Admin" : role; }

export default function AccountProfile() {
  const developmentMode = isDevelopmentJsonMode();
  const developmentUser = useDevelopmentSessionUser();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(!developmentMode);
  const [error, setError] = useState("");

  useEffect(() => {
    if (developmentMode) return;
    let active = true;
    void readReportSession(true).then(
      session => { if (active) { setUser(session.user); setLoading(false); } },
      cause => {
        if (!active) return;
        setLoading(false);
        setError(cause instanceof ReportApiError && cause.status === 401 ? "Your session has expired. Sign in to continue." : "Account information is unavailable. Please retry.");
      },
    );
    return () => { active = false; };
  }, [developmentMode]);

  const activeUser = developmentMode ? developmentUser : user;
  const activeError = developmentMode && !developmentUser ? "Your development session has expired. Sign in to continue." : error;
  const displayName = activeUser?.displayName || activeUser?.username || activeUser?.email;
  const identifier = activeUser?.email || activeUser?.username;
  return <main className="observer-account-page" aria-labelledby="account-page-title">
    <link rel="stylesheet" href="/observer-assets/shell.css" />
    <section className="observer-account-card">
      <p className="observer-account-eyebrow">OBSERVER FLEET</p>
      <h1 id="account-page-title">Account profile</h1>
      {loading ? <p className="observer-account-status" role="status">Loading account information…</p> : null}
      {!loading && activeError ? <div className="observer-account-status" role="alert"><p>{activeError}</p><Link href="/login.html">Go to sign in</Link></div> : null}
      {!loading && activeUser ? <dl className="observer-account-details">
        {displayName ? <><dt>Name</dt><dd>{displayName}</dd></> : null}
        {identifier ? <><dt>{activeUser.email ? "Email" : "Username"}</dt><dd>{identifier}</dd></> : null}
        <dt>Role</dt><dd><span>{employeeRoles.find(role => role.value === activeUser.employeeRole)?.label ?? roleLabel(activeUser.role)}</span></dd>
      </dl> : null}
      {!loading && activeUser ? <p className="observer-account-note">Account details are managed by your Observer Fleet administrator.</p> : null}
      <Link className="observer-account-back" href="/index.html">Back to workspace</Link>
    </section>
  </main>;
}
