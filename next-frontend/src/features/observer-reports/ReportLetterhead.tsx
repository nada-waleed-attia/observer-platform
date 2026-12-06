"use client";
/* eslint-disable @next/next/no-img-element -- Preload the exact SVGs used by printed page margins. */
import { useEffect, useRef } from "react";
import { installReportPrintPagination, reportPrintPaginationCss } from "../../../../lib/reportPrintPagination.js";

export default function ReportLetterhead() {
  const marker = useRef<HTMLDivElement>(null);
  useEffect(() => installReportPrintPagination(marker.current?.closest(".synthetic-report-page, #report-panel") ?? null), []);
  return <><style>{reportPrintPaginationCss}</style><div ref={marker} className="observer-print-letterhead" aria-hidden="true"><img src="/assets/observer-letterhead-print-header.svg" alt="" /><img src="/assets/observer-letterhead-print-footer.svg" alt="" /></div></>;
}
