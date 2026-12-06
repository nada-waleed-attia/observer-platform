"use client";
// EDIT BY NADA: Preserve the shared heading defaults while allowing the maintenance page to use its original logo.
import { useLayoutEffect, useRef, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import ObserverIcon from "@/features/observer-reports/ObserverIcon";
import type { SessionUser } from "@/features/observer-reports/report-api";

// EDIT BY NADA: Retain page headings and legacy user props; the root header owns account identity.
type Props = { title: string; subtitle: string; children?: ReactNode; titleId?: string; logoSrc?: string; titleIcon?: ReactNode; className?: string; user?: SessionUser | null };
export default function WorkspaceHeader({ title, subtitle, children, titleId, logoSrc, titleIcon, className }: Props) {
  const logoRef = useRef<HTMLImageElement>(null);
  // EDIT BY NADA: Align the global mark with the actual section logo at every page width.
  useLayoutEffect(() => {
    const logo = logoRef.current;
    const globalHeader = document.querySelector<HTMLElement>(".observer-global-header");
    const page = document.getElementById("observer-global-page");
    if (!logo || !globalHeader || !page) return;

    const alignLogo = () => {
      const bounds = logo.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const headerBounds = globalHeader.getBoundingClientRect();
      const padding = parseFloat(getComputedStyle(globalHeader).paddingLeft) || 0;
      globalHeader.style.setProperty("--observer-header-logo-offset", `${bounds.left - headerBounds.left - padding}px`);
      globalHeader.style.setProperty("--observer-header-logo-width", `${bounds.width}px`);
      globalHeader.style.setProperty("--observer-header-logo-height", `${bounds.height}px`);
      page.style.setProperty("--observer-global-header-height", `${Math.max(window.innerWidth <= 600 ? 60 : 66, bounds.height + 9)}px`);
    };
    const observer = new ResizeObserver(alignLogo);
    observer.observe(logo);
    if (logo.parentElement) observer.observe(logo.parentElement);
    alignLogo();
    window.addEventListener("resize", alignLogo);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", alignLogo);
      for (const name of ["offset", "width", "height"]) globalHeader.style.removeProperty(`--observer-header-logo-${name}`);
      page.style.removeProperty("--observer-global-header-height");
    };
  }, [logoSrc]);
  const heading = <><p>OBSERVER FLEET</p><h1 id={titleId}>{titleIcon ? <span className="operations-hero-title-icon">{titleIcon}</span> : null}{title}</h1><span>{subtitle}</span></>;
  return <header className={`operations-hero ${className ?? ""}`.trim()}>
    {logoSrc ? <div className="operations-hero-brand"><Image ref={logoRef} className="operations-hero-logo" src={logoSrc} alt="Observer" width={76} height={76} priority /><div>{heading}</div></div> : <div>{heading}</div>}
    {children ?? <Link href="/observer-reports.html"><ObserverIcon name="chart-column" />Observer Reports</Link>}
  </header>;
}
