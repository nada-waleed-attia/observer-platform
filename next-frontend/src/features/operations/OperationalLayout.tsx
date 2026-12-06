"use client";
/* eslint-disable @next/next/no-css-tags */
// EDIT BY NADA: Shared operational shell composes the existing Sidebar and Header without moving session providers or altering page-specific permissions.
import type { ReactNode } from "react";
import AllUnitsSidebar from "@/features/all-units/AllUnitsSidebar";
import type { SessionUser } from "@/features/observer-reports/report-api";
import WorkspaceHeader from "./WorkspaceHeader";

type Props = {
  activePath: string;
  appId?: string;
  busy: boolean;
  children: ReactNode;
  className?: string;
  contentClassName?: string;
  additionalStyles?: ReactNode;
  headerLogo?: string;
  headerIcon?: ReactNode;
  headerClassName?: string;
  headerActions?: ReactNode;
  hideHeader?: boolean;
  onRetry: () => void;
  showAccessRetry?: boolean;
  showLogout?: boolean;
  technicalSupportPreview?: boolean;
  subtitle: string;
  title: string;
  titleId?: string;
  user: SessionUser | null;
};

export default function OperationalLayout({ activePath, appId = "operations-app", additionalStyles, busy, children, className = "", contentClassName = "", headerActions, headerClassName, headerIcon, headerLogo, hideHeader = false, onRetry, showAccessRetry = true, showLogout = true, technicalSupportPreview = false, subtitle, title, titleId, user }: Props) {
  // EDIT BY NADA: Preserve a migrated page's existing scoped CSS root while sharing the same authenticated shell.
  return <main id={appId} className={`preview-shell operations-app ${className}`.trim()} lang="en" dir="ltr">
    <link rel="stylesheet" href="/observer-assets/shell.css" />{additionalStyles}<link rel="stylesheet" href="/observer-assets/all-units.css" /><link rel="stylesheet" href="/observer-assets/operations.css" /><link rel="stylesheet" href="/observer-assets/empty-ui.css" />
    {/* EDIT BY NADA: Keep the separate Technical Support Preview menu out of the shared tablet drawer. */}
    <AllUnitsSidebar user={user} onRetry={onRetry} busy={busy} activePath={activePath} showAccessRetry={showAccessRetry} showLogout={showLogout} technicalSupportPreview={technicalSupportPreview} tabletDrawerEnabled={!className.split(/\s+/).includes("technical-support-preview")} />
    <section className={`operations-content ${contentClassName}`.trim()}>{!hideHeader && <WorkspaceHeader title={title} subtitle={subtitle} titleId={titleId} logoSrc={headerLogo} titleIcon={headerIcon} className={headerClassName}>{headerActions}</WorkspaceHeader>}{children}</section>
  </main>;
}
