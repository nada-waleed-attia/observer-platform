// EDIT BY NADA: Local PDF rendering keeps report rows and Arabic text searchable on the common letterhead.
export type LetterheadReport = { title: string; subtitle?: string; headers: string[]; rows: string[][]; lang?: "en" | "ar" };

async function reportError(response: Response): Promise<Error> {
  if (response.status === 401) return new Error("Your session has expired. Sign in again to export the PDF.");
  if (response.headers.get("content-type")?.includes("application/json")) {
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      return new Error(`The PDF report could not be created (HTTP ${response.status}).`);
    }
    if (payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string") {
      return new Error(payload.error);
    }
  }
  return new Error(`The PDF report could not be created (HTTP ${response.status}).`);
}

export async function renderLetterheadPdf(report: LetterheadReport): Promise<Blob> {
  const response = await fetch("/api/development/report-export", { method: "POST", credentials: "same-origin", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify(report) });
  if (!response.ok) throw await reportError(response);
  if (!response.headers.get("content-type")?.includes("application/pdf")) throw new Error("The report service returned an invalid PDF.");
  return response.blob();
}

export async function downloadLetterheadPdf(report: LetterheadReport, filename: string) {
  const blob = await renderLetterheadPdf(report);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
