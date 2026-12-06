"use client";
// EDIT BY NADA: Per-unit Engineer Review runs inside Technical Support; Development decisions persist with the shared ticket.
import Image from "next/image";
import { canReviewRepair } from "./workforce";
import { useDevelopmentSessionUser } from "@/features/auth/development-session";
import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { TicketDataResult } from "@/features/operations/support-ticket-contract";
import ObserverIcon from "@/features/observer-reports/ObserverIcon";
import { engineerReviewAdapter } from "./engineer-review-adapter";
import type { EngineerReviewStatus, EngineerReviewUnit, EngineerReviewWorkspaceData } from "./engineer-review-contract";
import type { TechnicalSupportStatus } from "./technical-support-contract";

type ReviewResource = { loading: boolean; result: TicketDataResult<EngineerReviewWorkspaceData> | null };
type EngineerReviewMediaModel = {
  photoUrls: readonly (string | null | undefined)[];
  videoUrl?: string | null;
};

const PHOTO_SLOT_COUNT = 4;

const priority: Record<EngineerReviewStatus, number> = {
  "Pending Review": 0,
  "Resubmitted — Pending Review": 0,
  "Resubmission Requested": 1,
  "Completed by Technician": 2,
  "Needs Rework": 3,
  "Waiting for Technician": 4,
  Approved: 5,
};

const canReviewMedia = (status: EngineerReviewStatus) => status === "Pending Review" || status === "Resubmitted — Pending Review";

function countStatus(units: EngineerReviewUnit[], status: EngineerReviewStatus): number {
  return units.filter((unit) => unit.status === status).length;
}

function updatedTicketStatus(data: EngineerReviewWorkspaceData, ticketId: string): TechnicalSupportStatus | null {
  return data.visits.find(visit => visit.ticketId === ticketId)?.ticketStatusBeforeReview ?? null;
}

function usableVideoUrl(value?: string | null): string | null {
  const url = value?.trim();
  if (!url || url.startsWith("//")) return null;
  if (/^https?:\/\//i.test(url)) {
    try {
      const parsed = new URL(url);
      return parsed.protocol === "http:" || parsed.protocol === "https:" ? url : null;
    } catch {
      return null;
    }
  }
  return /^(\/(?!\/)|\.{1,2}\/)/.test(url) ? url : null;
}

function EngineerReviewMedia({
  unitId,
  unitName,
  media,
}: {
  unitId: string;
  unitName: string;
  media: EngineerReviewMediaModel;
}) {
  const photoUrls = media.photoUrls.slice(0, PHOTO_SLOT_COUNT);
  const videoUrl = usableVideoUrl(media.videoUrl);

  return (
    <section className="engineer-review__media" aria-label={`Repair media for ${unitName}`}>
      <div className="engineer-review__photo-row" aria-label="Technician repair photos">
        {Array.from({ length: PHOTO_SLOT_COUNT }, (_, index) => {
          const photoUrl = photoUrls[index];
          return (
            <figure className="engineer-review__photo" key={`${unitId}-photo-${index}`}>
              <div className="engineer-review__photo-frame">
                {photoUrl ? (
                  <Image src={photoUrl} alt={`Post-repair evidence for ${unitName}`} width={960} height={540} loading="eager" unoptimized />
                ) : (
                  <div className="engineer-review__photo-empty" aria-label={`Photo ${index + 1} unavailable for ${unitName}`}>
                    Photo {index + 1} unavailable
                  </div>
                )}
              </div>
              <figcaption>{photoUrl ? "Technician repair evidence" : "No photo available"}</figcaption>
            </figure>
          );
        })}
      </div>
      <div className="engineer-review__video" aria-label={`Repair video for ${unitName}`}>
        <span>Technician repair video</span>
        {videoUrl ? (
          <video controls playsInline preload="metadata" src={videoUrl} aria-label={`Technician repair video for ${unitName}`} />
        ) : (
          <p>Technician video will appear here when the integration is connected.</p>
        )}
      </div>
    </section>
  );
}

export default function EngineerReviewWorkspace({ onTicketStatusChange, refreshKey = 0 }: { onTicketStatusChange?: (ticketId: string, status: TechnicalSupportStatus) => void; refreshKey?: number } = {}) {
  const [resource, setResource] = useState<ReviewResource>({ loading: true, result: null });
  const [visitId, setVisitId] = useState("");
  const [visitQueueOpen, setVisitQueueOpen] = useState(false);
  const [unitId, setUnitId] = useState("");
  const [reworkReason, setReworkReason] = useState("");
  const [approveConfirmationOpen, setApproveConfirmationOpen] = useState(false);
  const [resubmissionOpen, setResubmissionOpen] = useState(false);
  const [unclearPhotoIndexes, setUnclearPhotoIndexes] = useState<number[]>([]);
  const [resubmissionReason, setResubmissionReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    void engineerReviewAdapter.loadWorkspace().then(
      (result) => { if (active) setResource({ loading: false, result }); },
      (cause: unknown) => {
        if (active) setResource({
          loading: false,
          result: {
            state: "error",
            data: { visits: [], units: [] },
            message: cause instanceof Error ? cause.message : "Engineer Review could not be loaded.",
          },
        });
      },
    );
    return () => { active = false; };
  }, [refreshKey]);

  const data = resource.result?.data;
  const visits = data?.visits ?? [];
  const selectedVisit = visits.find((visit) => visit.id === visitId) ?? visits[0] ?? null;
  const visitUnits = useMemo(
    () => (data?.units ?? [])
      .filter((unit) => unit.visitId === selectedVisit?.id)
      .sort((left, right) => priority[left.status] - priority[right.status] || left.unitName.localeCompare(right.unitName)),
    [data?.units, selectedVisit?.id],
  );
  const selectedUnit = visitUnits.find((unit) => unit.id === unitId)
    ?? (!unitId
      ? visitUnits.find((unit) => unit.status === "Pending Review")
        ?? (visitUnits.length && visitUnits.every((unit) => unit.status === "Approved") ? null : visitUnits[0] ?? null)
      : null);
  const approvedCount = countStatus(visitUnits, "Approved");
  const pendingCount = visitUnits.filter((unit) => canReviewMedia(unit.status)).length;
  const reworkCount = countStatus(visitUnits, "Needs Rework");
  const localMode = resource.result?.source === "development-json";
  const reviewer = useDevelopmentSessionUser();
  const permittedReview = Boolean(selectedUnit && canReviewRepair({ ownerId: selectedUnit.ownerId }, { unitId: selectedUnit.unitId, repair: { status: selectedUnit.status === "Pending Review" ? "Pending Review" : "Waiting for Technician", recordedById: selectedUnit.recordedById, reviewHistory: [] } }, reviewer));

  const chooseVisit = (nextVisitId: string) => {
    setVisitId(nextVisitId);
    setUnitId("");
    setReworkReason("");
    setApproveConfirmationOpen(false);
    setResubmissionOpen(false);
    setUnclearPhotoIndexes([]);
    setResubmissionReason("");
    setMessage("");
  };

  const chooseUnit = (nextUnitId: string) => {
    setUnitId(nextUnitId);
    setReworkReason("");
    setApproveConfirmationOpen(false);
    setResubmissionOpen(false);
    setUnclearPhotoIndexes([]);
    setResubmissionReason("");
    setMessage("");
  };

  const applyDecision = async (decision: "Approved" | "Needs Rework") => {
    if (!selectedUnit || !canReviewMedia(selectedUnit.status) || !permittedReview || busy) return;
    const reason = reworkReason.trim();
    if (decision === "Needs Rework" && !reason) {
      setMessage("Enter a clear reason before returning this unit for rework.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const result = await engineerReviewAdapter.recordDecision({
        unitReviewId: selectedUnit.id,
        decision,
        ...(decision === "Needs Rework" ? { reason } : {}),
      });
      setResource({ loading: false, result });
      if (result.state === "error" || result.state === "integration_unavailable") {
        setMessage(result.message ?? "The review decision could not be recorded.");
        return;
      }
      const status = updatedTicketStatus(result.data, selectedUnit.ticketId);
      if (status) onTicketStatusChange?.(selectedUnit.ticketId, status);
      const nextUnit = result.data.units
        .filter((unit) => unit.visitId === selectedUnit.visitId && unit.id !== selectedUnit.id && canReviewMedia(unit.status))
        .sort((left, right) => priority[left.status] - priority[right.status] || left.unitName.localeCompare(right.unitName))[0];
      setUnitId(nextUnit?.id ?? "");
      setReworkReason("");
      setApproveConfirmationOpen(false);
      setResubmissionOpen(false);
      setUnclearPhotoIndexes([]);
      setResubmissionReason("");
      setMessage(result.message ?? "Review decision saved.");
    } catch (cause: unknown) {
      setMessage(cause instanceof Error ? cause.message : "The review decision could not be recorded.");
    } finally {
      setBusy(false);
    }
  };

  const submitResubmissionRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedUnit || !canReviewMedia(selectedUnit.status) || !permittedReview || busy || !unclearPhotoIndexes.length || !resubmissionReason.trim()) return;
    setBusy(true); setMessage("");
    try {
      const result = await engineerReviewAdapter.requestResubmission(selectedUnit.id, resubmissionReason.trim());
      setResource({ loading: false, result }); setMessage(result.message ?? "Evidence resubmission saved.");
      if (result.state === "ready") { setResubmissionOpen(false); onTicketStatusChange?.(selectedUnit.ticketId, updatedTicketStatus(result.data, selectedUnit.ticketId) ?? "onsite_request"); }
    } catch (error) { setMessage(error instanceof Error ? error.message : "The resubmission request could not be saved."); }
    finally { setBusy(false); }
  };

  const resetLocalFixture = async () => {
    setBusy(true);
    setMessage("");
    try {
      const result = await engineerReviewAdapter.resetDevelopmentWorkspace();
      setResource({ loading: false, result });
      if (result.state === "error" || result.state === "integration_unavailable") {
        setMessage(result.message ?? "Saved repair reviews could not be refreshed.");
        return;
      }
      const ticketIds = new Set(result.data.visits.map((visit) => visit.ticketId));
      for (const ticketId of ticketIds) {
        const status = updatedTicketStatus(result.data, ticketId);
        if (status) onTicketStatusChange?.(ticketId, status);
      }
      setVisitId(result.data.visits[0]?.id ?? "");
      setUnitId("");
      setReworkReason("");
      setMessage(result.message ?? "Saved repair reviews refreshed.");
    } catch (cause: unknown) {
      setMessage(cause instanceof Error ? cause.message : "Saved repair reviews could not be refreshed.");
    } finally {
      setBusy(false);
    }
  };

  const statusClass = (status: EngineerReviewStatus) => {
    const slug = status === "Resubmitted — Pending Review"
      ? "resubmitted-pending-review"
      : status.toLowerCase().replaceAll(" ", "-");
    return `engineer-review-status engineer-review-status--${slug}`;
  };

  return (
    <section className="engineer-review" id="engineer-review" aria-labelledby="engineer-review-title">
      <header className="engineer-review__header">
        <div>
          <p>UNIT-BY-UNIT QUALITY GATE</p>
          <h2 id="engineer-review-title">Engineer Review</h2>
          <span>Each repaired unit is reviewed independently. A ticket closes when every required repair is Approved and repaired units have current Online communication.</span>
        </div>
      </header>

      {resource.loading ? <div className="engineer-review__state" role="status">Loading Engineer Review…</div> : null}
      {!resource.loading && resource.result?.state === "error" ? <div className="engineer-review__state engineer-review__state--error" role="alert">{resource.result.message}</div> : null}
      {!resource.loading && resource.result?.state === "integration_unavailable" ? <div className="engineer-review__state" role="status"><strong>Integration unavailable</strong><span>{resource.result.message}</span></div> : null}
      {!resource.loading && resource.result?.state === "empty" ? <div className="engineer-review__state" role="status">No unit review visits are available.</div> : null}

      {data && selectedVisit ? <>
        <div className="engineer-review__toolbar">
          <VisitQueueDropdown
            visits={visits.map((visit) => ({ id: visit.id, label: `${visit.ticketNumber} · ${visit.visitDate} · ${visit.accountName}` }))}
            value={selectedVisit.id}
            open={visitQueueOpen}
            onToggle={() => setVisitQueueOpen((open) => !open)}
            onClose={() => setVisitQueueOpen(false)}
            onChange={chooseVisit}
          />
          {localMode ? <button type="button" className="engineer-review__reset" onClick={() => void resetLocalFixture()} disabled={busy}>Refresh reviews</button> : null}
        </div>

        <div className="engineer-review__metrics" aria-label="Visit review progress">
          <article><span>Pending review</span><strong>{pendingCount}</strong></article>
          <article><span>Units approved</span><strong>{approvedCount} / {visitUnits.length}</strong></article>
          <article><span>Needs rework</span><strong>{reworkCount}</strong></article>
          <article><span>Total visit units</span><strong>{visitUnits.length}</strong></article>
          <article><span>Completed by Technician</span><strong>{countStatus(visitUnits, "Completed by Technician")}</strong></article>
          <article><span>Waiting for Technician</span><strong>{countStatus(visitUnits, "Waiting for Technician")}</strong></article>
        </div>

        <div className="engineer-review__progress" role="status">
          <strong>{approvedCount} / {visitUnits.length} Units Approved</strong>
          <span>{visitUnits.length - approvedCount} units remain before this ticket can be resolved.</span>
          <div aria-label={`${approvedCount} of ${visitUnits.length} units approved`}><span style={{ width: `${visitUnits.length ? approvedCount / visitUnits.length * 100 : 0}%` }} /></div>
        </div>

        <div className="engineer-review__layout">
          <nav className="engineer-review__queue" aria-label="Units ordered by review priority">
            <h3>Unit review queue</h3>
            {visitUnits.map((unit) => (
              <button type="button" key={unit.id} className={selectedUnit?.id === unit.id ? "is-selected" : undefined} onClick={() => chooseUnit(unit.id)}>
                <span><strong>{unit.unitName}</strong><small>{unit.ticketNumber}</small></span>
                <span className={statusClass(unit.status)}>{unit.status}</span>
              </button>
            ))}
          </nav>

          <div className="engineer-review__detail" aria-live="polite">
            {selectedUnit ? <>
              <header>
                <div><p>{selectedUnit.ticketNumber} · {selectedUnit.accountName}</p><h3>{selectedUnit.unitName}</h3><span>{selectedUnit.unitIdentifier ?? "Unit ID not provided"} · {selectedUnit.customerName ?? "Customer not provided"}</span></div>
                <span className={statusClass(selectedUnit.status)}>{selectedUnit.status}</span>
              </header>

              <dl className="engineer-review__visit">
                <div><dt>Technician</dt><dd>{selectedUnit.technicianName}</dd></div>
                <div><dt>Visit</dt><dd>{selectedUnit.visitDate} · {selectedUnit.visitTime}</dd></div>
                <div><dt>Location</dt><dd>{selectedUnit.locationLabel}</dd></div>
                <div><dt>Technician completion</dt><dd>{selectedUnit.technicianCompletedAt ? new Date(selectedUnit.technicianCompletedAt).toLocaleString() : "Not completed"}</dd></div>
              </dl>

              <EngineerReviewMedia
                key={selectedUnit.id}
                unitId={selectedUnit.id}
                unitName={selectedUnit.unitName}
                media={{ photoUrls: [selectedUnit.photoUrl], videoUrl: undefined }}
              />

              <section className="engineer-review__verification" aria-labelledby={`media-verification-${selectedUnit.id}`}>
                <header>
                  <div>
                    <h4 id={`media-verification-${selectedUnit.id}`}>Media Verification</h4>
                    <p>Inspect this unit’s available photos and video before choosing a review action.</p>
                  </div>
                  <span className={statusClass(selectedUnit.status)}>{selectedUnit.status}</span>
                </header>
                {canReviewMedia(selectedUnit.status) && localMode && permittedReview ? <div className="engineer-review__verification-actions">
                  <button type="button" onClick={() => { setApproveConfirmationOpen(true); setResubmissionOpen(false); setMessage(""); }}>
                    Approve
                  </button>
                  <button type="button" className="engineer-review__request-resubmission" onClick={() => {
                    setResubmissionOpen(true);
                    setApproveConfirmationOpen(false);
                    setUnclearPhotoIndexes([]);
                    setResubmissionReason("");
                    setMessage("");
                  }}>
                    Request Resubmission
                  </button>
                </div> : null}
                {localMode && canReviewMedia(selectedUnit.status) && !permittedReview ? <p className="engineer-review__integration-note">An independent reviewer must review this report. The ticket owner and the person who recorded the report cannot approve it.</p> : null}
                {!localMode ? <p className="engineer-review__integration-note">Review decisions are unavailable until the authorized Engineer Review integration is connected.</p> : null}
                {selectedUnit.status === "Resubmission Requested" ? <p className="engineer-review__integration-note">A resubmission request is pending. This unit cannot be approved until new technician evidence is submitted for review.</p> : null}
                {approveConfirmationOpen && canReviewMedia(selectedUnit.status) ? <div className="engineer-review__confirm" role="alertdialog" aria-labelledby={`approve-confirm-title-${selectedUnit.id}`} aria-describedby={`approve-confirm-description-${selectedUnit.id}`}>
                  <h5 id={`approve-confirm-title-${selectedUnit.id}`}>Confirm media approval</h5>
                  <p id={`approve-confirm-description-${selectedUnit.id}`}>Approve ticket {selectedUnit.ticketNumber}, unit {selectedUnit.unitName}? This uses the existing Engineer Review decision path. The decision and your authenticated identity will be saved to the shared ticket.</p>
                  <div>
                    <button type="button" onClick={() => setApproveConfirmationOpen(false)}>Cancel</button>
                    <button type="button" className="engineer-review__confirm-approve" disabled={busy} onClick={() => void applyDecision("Approved")}>Confirm Approve</button>
                  </div>
                </div> : null}
                {resubmissionOpen && canReviewMedia(selectedUnit.status) ? <form className="engineer-review__resubmission" onSubmit={submitResubmissionRequest}>
                  <h5>Request technician photo resubmission</h5>
                  <p>Ticket {selectedUnit.ticketNumber} · {selectedUnit.unitName}. Select each available photo that needs replacement.</p>
                  <fieldset>
                    <legend>Photos to replace (select at least one)</legend>
                    {Array.from({ length: PHOTO_SLOT_COUNT }, (_, index) => {
                      const photoUrl = [selectedUnit.photoUrl][index];
                      const checked = unclearPhotoIndexes.includes(index);
                      return <label className="engineer-review__resubmission-photo" key={`${selectedUnit.id}-resubmission-${index}`}>
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={!photoUrl}
                          onChange={() => setUnclearPhotoIndexes((current) => checked ? current.filter((value) => value !== index) : [...current, index])}
                        />
                        <span>Photo {index + 1}{photoUrl ? "" : " — unavailable"}</span>
                        {photoUrl ? <Image src={photoUrl} alt={`Photo ${index + 1} for ${selectedUnit.unitName}`} width={160} height={90} unoptimized /> : null}
                      </label>;
                    })}
                  </fieldset>
                  <label className="engineer-review__resubmission-reason">
                    <span>Reason (required)</span>
                    <textarea value={resubmissionReason} onChange={(event) => setResubmissionReason(event.target.value)} required minLength={1} placeholder="For example: image is blurry or the repaired area is not visible." />
                  </label>
                  <div className="engineer-review__verification-actions">
                    <button type="submit" disabled={!unclearPhotoIndexes.length || !resubmissionReason.trim()}>Submit Request</button>
                    <button type="button" className="engineer-review__cancel" onClick={() => {
                      setResubmissionOpen(false);
                      setUnclearPhotoIndexes([]);
                      setResubmissionReason("");
                      setMessage("");
                    }}>Cancel</button>
                  </div>
                  <p className="engineer-review__integration-note">The request is saved on the shared ticket. External technician delivery remains pending integration.</p>
                </form> : null}
              </section>

              <section className="engineer-review__notes">
                <h4>Repair Notes</h4>
                <p>{selectedUnit.repairNotes ?? "No repair notes have been submitted."}</p>
              </section>

              <section className="engineer-review__history" aria-label="Unit review decision history">
                <h4>Review history</h4>
                {selectedUnit.reviewHistory.length ? selectedUnit.reviewHistory.map((decision, index) => (
                  <article key={`${decision.decidedAt}-${index}`}>
                    <strong>{decision.decision}</strong>
                    <span>{decision.reviewerName ?? "Reviewer identity unavailable in local Development"} · {new Date(decision.decidedAt).toLocaleString()}</span>
                    {decision.reason ? <p>Rework reason: {decision.reason}</p> : null}
                  </article>
                )) : <p>No review decisions recorded for this unit.</p>}
              </section>

              {canReviewMedia(selectedUnit.status) && localMode && permittedReview ? <form className="engineer-review__actions" onSubmit={(event) => { event.preventDefault(); void applyDecision("Needs Rework"); }}>
                <label>
                  <span>Reason for rework (required)</span>
                  <textarea value={reworkReason} onChange={(event) => setReworkReason(event.target.value)} required minLength={5} placeholder="Describe the issue the technician must correct…" />
                </label>
                <div>
                  <button type="button" className="engineer-review__approve" disabled={busy} onClick={() => { setApproveConfirmationOpen(true); setResubmissionOpen(false); setMessage(""); }}><ObserverIcon name="clipboard-check" />Approve unit</button>
                  <button type="submit" className="engineer-review__rework" disabled={busy || reworkReason.trim().length < 5}>Needs Rework</button>
                </div>
              </form> : null}

              {selectedUnit.status === "Completed by Technician" ? <p className="engineer-review__guidance">The technician marked this unit complete. It cannot be approved until the mobile workflow submits it as Pending Review.</p> : null}
              {selectedUnit.status === "Waiting for Technician" ? <p className="engineer-review__guidance">This unit is not complete and cannot be approved.</p> : null}
              {selectedUnit.status === "Needs Rework" ? <p className="engineer-review__guidance">This unit was returned to the technician. Review the recorded reason above when the technician resubmits it.</p> : null}
              {selectedUnit.status === "Resubmitted — Pending Review" ? <p className="engineer-review__guidance">New technician evidence has been submitted. Review it before making another decision.</p> : null}
              {message ? <p className="engineer-review__message" role="status">{message}</p> : null}
              {resource.result?.message && localMode ? <p className="engineer-review__message engineer-review__message--subtle">{resource.result.message}</p> : null}
            </> : <div className="engineer-review__state">All units in this visit have a decision. Select another visit or refresh the review queue.</div>}
          </div>
        </div>
      </> : null}
    </section>
  );
}

// EDIT BY NADA: Match Visit queue to the accessible, viewport-aware Technical Support filter menus.
function VisitQueueDropdown({ visits, value, open, onToggle, onClose, onChange }: {
  visits: { id: string; label: string }[];
  value: string;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  onChange: (value: string) => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const selectedIndex = Math.max(0, visits.findIndex((visit) => visit.id === value));
  const [activeIndex, setActiveIndex] = useState(selectedIndex);
  const [dropUp, setDropUp] = useState(false);
  const [menuMaxHeight, setMenuMaxHeight] = useState<number>();
  const listboxId = "engineer-review-visit-options";

  useEffect(() => {
    if (!open) return;
    const updatePlacement = () => {
      const bounds = triggerRef.current?.getBoundingClientRect();
      if (!bounds) return;
      const menuHeight = menuRef.current?.getBoundingClientRect().height ?? Math.min(280, visits.length * 46 + 12);
      const availableAbove = Math.max(0, bounds.top - 10);
      const availableBelow = Math.max(0, window.innerHeight - bounds.bottom - 10);
      const shouldDropUp = availableBelow < menuHeight && availableAbove > availableBelow;
      setDropUp(shouldDropUp);
      setMenuMaxHeight(Math.max(1, Math.min(280, window.innerHeight * 0.45, shouldDropUp ? availableAbove : availableBelow)));
    };
    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) onClose();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        triggerRef.current?.focus();
      }
    };
    updatePlacement();
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", updatePlacement);
    window.addEventListener("scroll", updatePlacement, true);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", updatePlacement);
      window.removeEventListener("scroll", updatePlacement, true);
    };
  }, [onClose, open, visits.length]);

  useEffect(() => {
    if (open) optionRefs.current[activeIndex]?.focus();
  }, [activeIndex, open]);

  const focusOption = (index: number) => {
    const nextIndex = (index + visits.length) % visits.length;
    setActiveIndex(nextIndex);
    optionRefs.current[nextIndex]?.focus();
  };
  const choose = (index: number) => {
    const visit = visits[index];
    if (!visit) return;
    onChange(visit.id);
    onClose();
    triggerRef.current?.focus();
  };

  return <label className={`engineer-review__visit-picker${open ? " is-open" : ""}`}>
    <span>Visit queue</span>
    <div
      ref={rootRef}
      className="engineer-review__visit-picker-control"
      onBlur={(event) => {
        if (!(event.relatedTarget instanceof Node) || !rootRef.current?.contains(event.relatedTarget)) onClose();
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        className="engineer-review__visit-trigger"
        aria-label="Engineer Review visit"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        onClick={() => {
          if (!open) setActiveIndex(selectedIndex);
          onToggle();
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            if (!open) {
              setActiveIndex(selectedIndex);
              onToggle();
            } else {
              focusOption(activeIndex + (event.key === "ArrowDown" ? 1 : -1));
            }
          } else if (event.key === "Home" || event.key === "End") {
            event.preventDefault();
            setActiveIndex(event.key === "Home" ? 0 : visits.length - 1);
            if (!open) onToggle();
          }
        }}
      >
        <span>{visits[selectedIndex]?.label ?? visits[0]?.label}</span>
        <ObserverIcon name="chevron-right" />
      </button>
      {open ? <div
        ref={menuRef}
        id={listboxId}
        className={`engineer-review__visit-menu${dropUp ? " is-drop-up" : ""}`}
        style={{ maxHeight: menuMaxHeight ? `${menuMaxHeight}px` : undefined }}
        role="listbox"
        aria-label="Visit queue"
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            focusOption(activeIndex + (event.key === "ArrowDown" ? 1 : -1));
          } else if (event.key === "Home" || event.key === "End") {
            event.preventDefault();
            focusOption(event.key === "Home" ? 0 : visits.length - 1);
          } else if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            choose(activeIndex);
          }
        }}
      >
        {visits.map((visit, index) => <button
          ref={(element) => { optionRefs.current[index] = element; }}
          key={visit.id}
          type="button"
          role="option"
          aria-selected={visit.id === value}
          tabIndex={activeIndex === index ? 0 : -1}
          className={`engineer-review__visit-option${visit.id === value ? " is-selected" : ""}`}
          onClick={() => choose(index)}
        >
          <span>{visit.label}</span>
          {visit.id === value ? <span className="engineer-review__visit-check" aria-hidden="true">✓</span> : null}
        </button>)}
      </div> : null}
    </div>
  </label>;
}
