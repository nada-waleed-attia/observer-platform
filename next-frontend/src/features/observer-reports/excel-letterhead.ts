// EDIT BY NADA: Add repeated native Excel header/footer images without changing report cells or filters.
import { brandExcelBuffer } from "../../../../lib/excelLetterhead.js";

export async function brandExcelReport(buffer: unknown): Promise<Uint8Array> {
  const responses = await Promise.all(["header", "footer"].map(part => fetch(`/assets/observer-letterhead-${part}.png`, { cache: "force-cache" })));
  if (responses.some(response => !response.ok)) throw new Error("The report letterhead could not be loaded.");
  const [header, footer] = await Promise.all(responses.map(response => response.arrayBuffer()));
  return brandExcelBuffer(buffer, header, footer);
}
