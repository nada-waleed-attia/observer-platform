import DevelopmentReportDocument from "@/features/observer-reports/DevelopmentReportDocument";

export const metadata = { title: "Observer | Report document", referrer: "no-referrer" as const };

export default async function ReportDocumentPage({ searchParams }: { searchParams: Promise<{ id?: string; kind?: string; download?: string }> }) {
  const query = await searchParams;
  return <DevelopmentReportDocument id={query.id ?? ""} kind={query.kind === "installation" ? "installation" : "operation"} download={query.download === "1"} />;
}
