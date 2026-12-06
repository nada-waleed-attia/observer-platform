import { isDevelopmentJsonMode } from "@/features/preview-data/dataMode";
import { developmentJsonProvider } from "@/features/preview-data/developmentJsonProvider";
import type { EngineerReviewAdapter, EngineerReviewWorkspaceData } from "./engineer-review-contract";
import type { TicketDataResult } from "@/features/operations/support-ticket-contract";
import { technicalSupportAdapter } from "./technical-support-adapter";

const unavailable = (): TicketDataResult<EngineerReviewWorkspaceData> => ({ state: "integration_unavailable", data: { visits: [], units: [] }, message: "Engineer Review is not connected in this environment." });
const load = () => isDevelopmentJsonMode() ? developmentJsonProvider.loadEngineerReviewWorkspace() : Promise.resolve(unavailable());
export const engineerReviewAdapter: EngineerReviewAdapter = {
  loadWorkspace: load,
  async recordDecision(request) {
    if (!isDevelopmentJsonMode()) return unavailable();
    const workspace = await load();
    const unit = workspace.data.units.find(item => item.id === request.unitReviewId);
    if (!unit) return { ...workspace, state: "error", message: "The repair review is unavailable." };
    const result = await technicalSupportAdapter.updateUnitWorkflow({ action: "record_engineer_decision", ticketId: unit.ticketId, unitId: unit.unitId, decision: request.decision, reason: request.reason });
    if (result.state !== "ready") return { ...workspace, state: "error", message: result.message };
    return { ...await load(), message: result.message };
  },
  async requestResubmission(unitReviewId, reason) {
    if (!isDevelopmentJsonMode()) return unavailable();
    const workspace = await load();
    const unit = workspace.data.units.find(item => item.id === unitReviewId);
    if (!unit) return { ...workspace, state: "error", message: "The repair review is unavailable." };
    const result = await technicalSupportAdapter.updateUnitWorkflow({ action: "request_repair_resubmission", ticketId: unit.ticketId, unitId: unit.unitId, reason });
    if (result.state !== "ready") return { ...workspace, state: "error", message: result.message };
    return { ...await load(), message: result.message };
  },
  resetDevelopmentWorkspace: load,
};
