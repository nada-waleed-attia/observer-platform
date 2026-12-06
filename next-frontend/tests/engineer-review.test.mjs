// EDIT BY NADA: Verify the synthetic per-unit review fixture and frontend-only review boundary.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const reviewFixture = JSON.parse(read("../integration/json/fixture-engineer-review.json"));
const entities = JSON.parse(read("../integration/json/fixture-entities.json"));
const support = JSON.parse(read("../integration/json/fixture-support-tickets.json"));
const workspace = read("../src/features/technical-support/EngineerReviewWorkspace.tsx");
const reviewContract = read("../src/features/technical-support/engineer-review-contract.ts");
const lifecycle = read("../src/features/technical-support/ticket-lifecycle.ts");
const adapter = read("../src/features/technical-support/engineer-review-adapter.ts");
const provider = read("../src/features/preview-data/developmentJsonProvider.ts");
const mapping = JSON.parse(read("../integration/json/page-mapping.json"));
const technicalSupportCss = read("../public/observer-assets/technical-support.css");

test("the 10-unit synthetic visit begins with eight approvals and two independent review items", () => {
  const visit = reviewFixture.visits.find((item) => item.id === "SYN-VISIT-001");
  assert.equal(visit.units.length, 10);
  assert.equal(visit.units.filter((unit) => unit.status === "Approved").length, 8);
  assert.equal(visit.units.filter((unit) => unit.status === "Pending Review").length, 2);
  assert.ok(visit.units.every((unit) => entities.units.some((entity) => entity.id === unit.unitId)));
  assert.ok(visit.units.every((unit) => support.tickets.find((ticket) => ticket.id === visit.ticketId)?.unitIds.includes(unit.unitId)));
});

test("the fixture and UI cover all five lifecycle states and preserve per-unit evidence/history", () => {
  const statuses = new Set(reviewFixture.visits.flatMap((visit) => visit.units.map((unit) => unit.status)));
  const units = reviewFixture.visits.flatMap((visit) => visit.units);
  for (const status of ["Waiting for Technician", "Completed by Technician", "Pending Review", "Resubmission Requested", "Resubmitted — Pending Review", "Approved", "Needs Rework"]) {
    assert.match(read("../src/features/technical-support/engineer-review-contract.ts"), new RegExp(status));
  }
  assert.ok(statuses.has("Waiting for Technician"));
  assert.ok(statuses.has("Completed by Technician"));
  assert.ok(units.some((unit) => unit.photoUrl));
  assert.ok(units.some((unit) => !unit.photoUrl));
  assert.match(workspace, /selectedUnit\.photoUrl/);
  assert.match(technicalSupportCss, /\.engineer-review__photo-row\{display:grid;grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
  assert.match(technicalSupportCss, /\.engineer-review__video\{display:grid;grid-template-rows:auto 1fr;aspect-ratio:16\/9/);
  assert.ok(technicalSupportCss.indexOf("@media(max-width:900px){.engineer-review__photo-row") > technicalSupportCss.indexOf(".engineer-review__photo-row{display:grid;"));
  assert.match(reviewContract, /photoUrl\?: string/);
  assert.doesNotMatch(reviewContract, /photoUrls\?|videoUrl\?/);
  assert.match(workspace, /\.filter\(\(unit\) => unit\.visitId === selectedVisit\?\.id\)/);
  assert.match(workspace, /const chooseUnit = \(nextUnitId: string\)/);
  assert.match(workspace, /Repair Notes/);
  assert.match(workspace, /Review history/);
  assert.match(workspace, /Rework reason:/);
  assert.match(workspace, /reviewerName \?\? "Reviewer identity unavailable in local Development"/);
});

test("Engineer Review always renders four per-unit photo slots with only existing fixture images", () => {
  assert.match(workspace, /const PHOTO_SLOT_COUNT = 4/);
  assert.match(workspace, /Array\.from\(\{ length: PHOTO_SLOT_COUNT \}/);
  assert.match(workspace, /const photoUrl = photoUrls\[index\]/);
  assert.match(workspace, /media=\{\{ photoUrls: \[selectedUnit\.photoUrl\], videoUrl: undefined \}\}/);
  assert.match(workspace, /photoUrl \? \(/);
  assert.match(workspace, /src=\{photoUrl\}/);
  assert.match(workspace, /Photo \{index \+ 1\} unavailable/);
  assert.match(workspace, /: "No photo available"/);
  assert.match(workspace, /key=\{`\$\{unitId\}-photo-\$\{index\}`\}/);
  assert.match(workspace, /<EngineerReviewMedia\s+key=\{selectedUnit\.id\}/);
  assert.match(technicalSupportCss, /\.engineer-review__photo\{display:grid;grid-template-rows:minmax\(0,1fr\) 29px/);
  assert.match(technicalSupportCss, /\.engineer-review__photo figcaption\{display:flex;align-items:center/);
  assert.match(technicalSupportCss, /\.engineer-review__photo-frame\{[^}]*aspect-ratio:2\/1/);
  assert.match(technicalSupportCss, /\.engineer-review__photo-empty\{[^}]*width:100%;height:100%/);
});

test("the video area is permanent, uses a neutral empty state, and renders a player only for a usable URL", () => {
  assert.match(workspace, /function usableVideoUrl\(value\?: string \| null\)/);
  assert.match(workspace, /if \(!url \|\| url\.startsWith\("\/\/"\)\) return null/);
  assert.match(workspace, /const videoUrl = usableVideoUrl\(media\.videoUrl\)/);
  assert.match(workspace, /media=\{\{ photoUrls: \[selectedUnit\.photoUrl\], videoUrl: undefined \}\}/);
  assert.match(workspace, /Technician video will appear here when the integration is connected\./);
  assert.match(workspace, /videoUrl \? \([\s\S]*?<video controls playsInline preload="metadata" src=\{videoUrl\}/);
  assert.match(workspace, /<div className="engineer-review__video" aria-label=\{`Repair video for \$\{unitName\}`\}>/);
  assert.match(technicalSupportCss, /\.engineer-review__video>video\{[^}]*width:100%;height:100%/);
});

test("Media Verification confirms approval with ticket and unit context before using the existing decision path", () => {
  assert.match(workspace, /<h4 id=\{`media-verification-\$\{selectedUnit\.id\}`\}>Media Verification<\/h4>/);
  assert.match(workspace, /setApproveConfirmationOpen\(true\)/);
  assert.match(workspace, /role="alertdialog"/);
  assert.match(workspace, /Confirm media approval/);
  assert.match(workspace, /Approve ticket \{selectedUnit\.ticketNumber\}, unit \{selectedUnit\.unitName\}\?/);
  assert.match(workspace, /onClick=\{\(\) => void applyDecision\("Approved"\)\}/);
  assert.match(lifecycle, /repair.status !== "Pending Review"/);
  assert.match(adapter, /action: "record_engineer_decision"/);
});

test("resubmission requires selected evidence and a reason, then persists the request", () => {
  assert.match(workspace, /!unclearPhotoIndexes.length \|\| !resubmissionReason.trim\(\)/);
  assert.match(workspace, /engineerReviewAdapter.requestResubmission/);
  assert.match(adapter, /action: "request_repair_resubmission"/);
  assert.match(lifecycle, /repair.status = "Resubmission Requested"/);
  assert.match(lifecycle, /reviewerId: actor.id/);
});

test("unit switching clears temporary media verification state and supports a returned review status", () => {
  const chooseVisit = workspace.match(/const chooseVisit = \([\s\S]*?\n  };/)?.[0] ?? "";
  const chooseUnit = workspace.match(/const chooseUnit = \([\s\S]*?\n  };/)?.[0] ?? "";
  for (const reset of ["setApproveConfirmationOpen(false)", "setResubmissionOpen(false)", "setUnclearPhotoIndexes([])", "setResubmissionReason(\"\")"]) {
    assert.ok(chooseVisit.includes(reset), `chooseVisit must reset ${reset}`);
    assert.ok(chooseUnit.includes(reset), `chooseUnit must reset ${reset}`);
  }
  assert.match(reviewContract, /"Resubmission Requested"/);
  assert.match(reviewContract, /"Resubmitted — Pending Review"/);
  assert.match(lifecycle, /"Resubmission Requested"/);
  assert.match(lifecycle, /status: "Pending Review"/);
  assert.match(workspace, /selectedUnit\.status === "Resubmission Requested"/);
  assert.match(workspace, /selectedUnit\.status === "Resubmitted — Pending Review"/);
  assert.match(workspace, /canReviewMedia\(selectedUnit\.status\)/);
  assert.match(workspace, /status === "Resubmitted — Pending Review"/);
  assert.match(workspace, /setResubmissionOpen\(false\);[\s\S]*setUnclearPhotoIndexes\(\[\]\);[\s\S]*setResubmissionReason\(""\)/);
});

test("review decisions persist and ticket closure requires both approvals and current Online communication", () => {
  assert.match(lifecycle, /repair.status !== "Pending Review"/);
  assert.match(lifecycle, /reviewerId: actor.id/);
  assert.match(lifecycle, /assigned.some\(item => item.repair\?\.status !== "Approved"\)/);
  assert.match(lifecycle, /isCurrentOnline/);
  assert.match(adapter, /technicalSupportAdapter.updateUnitWorkflow/);
  assert.match(workspace, /Refresh reviews/);
  assert.doesNotMatch(adapter, /reviewerId: null|local in-memory/);
});

test("Engineer Review is embedded in Technical Support and mapped without an endpoint or fake identity", () => {
  const supportWorkspace = read("../src/features/technical-support/TechnicalSupportWorkspace.tsx");
  assert.match(supportWorkspace, /<EngineerReviewWorkspace/);
  assert.doesNotMatch(supportWorkspace, /Review repaired units|engineerReviewOpen/);
  assert.match(supportWorkspace, /<div id="engineer-review-slot">\s*<Suspense fallback=\{<EngineerReviewLoading \/>}>\s*<EngineerReviewWorkspace refreshKey=/);
  assert.match(workspace, /selectedUnit\.photoUrl/);
  assert.match(workspace, /onClick=\{\(\) => void applyDecision\("Approved"\)\}/);
  assert.match(workspace, /void applyDecision\("Needs Rework"\)/);
  assert.equal(Object.keys(mapping.pages).filter((page) => page === "Engineer Review").length, 1);
  assert.ok(reviewFixture.visits.every((visit) => entities.technicians.some((tech) => tech.id === visit.technicianId)));
  assert.match(read("../integration/json/example-engineer-review.json"), /not an approved Backend or Mobile payload/);
});
