<!-- EDIT BY NADA -->
# Dropdown, SMS channel and in-page demo review

The current manager preview is available in the ordinary frontend browser. It no longer requires the separate CDP review window.

## Direct demo links

- Maintenance Requests: `http://127.0.0.1:3001/maintenance.html?demo=1`
- Installations: `http://127.0.0.1:3001/installations.html?demo=1`
- Maintenance Reports: `http://127.0.0.1:3001/maintenance-report.html?demo=1`

The regular pages also expose **View demo data**. Demo mode always shows **DEMO DATA ONLY · No backend connection**, with navigation between the three sample workspaces, **Reset demo**, and **Exit demo**.

Demo entry is explicit, never an API-error fallback. Removing `?demo=1` restores normal session/permission/API behavior. Exit also removes only the demo storage key. No real user, cookie, credentials, API configuration or backend record is changed.

## Requested changes

- All Units' three native dropdown pickers open below the field with two 40px options visible, scrolling the remaining options.
- Observer Reports' Battery reading picker uses the same design, direction and two-row height.
- SMS displays a static **SMS** channel, without the Vodafone suffix or a redundant selector. Sending retains the existing `channel: "sms"` field, endpoint, payload and permission checks. Historical report filters and underlying WhatsApp API contracts are unchanged.
- Previous Dashboard spacing and report action alignment are preserved.

Styled native popovers were tested in installed Chrome at 1440, 768 and 390 pixels. Browsers without `appearance: base-select` retain their native menu implementation; OS/browser-specific picker direction is not verified there.

## How sample data stays separate

The same page components accept explicit local data adapters only in demo mode. Normal workspaces default to the unchanged production adapters and session provider. Demo mode does not mount the real session provider or request `/api/me`.

The demo data module has no runtime API imports or network calls. It stores only sample changes under the separate `observer-fleet-explicit-demo-v1` sessionStorage key. Reloading preserves review edits; Reset restores the sample records. Sample report numbers, vehicles and devices are labeled DEMO.

Maintenance request creation and receive/reply/assign/resolve/close actions, installation creation with signature, and maintenance report creation/deletion operate locally. Sample PDFs use local Blob URLs and explicitly state that no backend report was generated. Camera/CDN access is disabled in demo; manual IMEI entry and photo previews remain available.

Demo sidebar actions cannot log out, contact Wialon or navigate into unrelated live workflows. Exit returns to the regular application. No fake success or sample data is inserted into the normal API-error state.

The earlier optional `scripts/review-operations.cjs` and its separate browser fixtures remain intact for isolated browser review; they are no longer needed to open the in-page links above.

## Validation

- ESLint: PASS; TypeScript: PASS.
- Existing relevant contract suites: **54/54 PASS** (All Units, Reports, Operations, Maintenance Report, SMS).
- Demo adapter test: PASS; fetch trap proves all read/write/PDF operations stay local, with persistence and reset.
- Normal workspace compatibility: **18 layouts and six groups PASS**.
- Requested pickers: **12 openings PASS** (four fields × three widths), below the input, 40px options, 94px maximum popup height and scrolling.
- In-page demo: **nine desktop/tablet/mobile layouts PASS**, with zero API requests during demo.
- Demo interaction checks: PASS for request creation/resolution, report deletion, scanner guard, reset, sidebar protection, exit, static SMS channel, installation save/signature and maintenance report save with old/new device fields.
- SMS regression: **15/15 groups PASS**, including fixed SMS payload, validation, permission boundaries, errors, reports, quota, navigation and logout. Six visual-reference comparisons passed.
- Maintenance Report regression: **16/16 groups PASS**, eight visual comparisons, including photos, form payloads, scanner double, PDF initiation, delete, validation and navigation.
- No horizontal overflow or runtime exceptions in passed checks. All service responses in regular-page tests were intercepted; demo itself made no API requests. No real SMS/WhatsApp message, authentication, camera, backend or external request occurred.

Evidence under `.next/diagnostics/`:
- `layout-review-1794408377197`: normal workspace regression.
- `dropdown-demo-1794408506187`: 12 picker and nine demo layout passes; later text-case wait failure retained in history.
- `dropdown-demo-1794408661050`: local mutations/reset/sidebar passes; later exit hydration wait retained in history.
- `dropdown-demo-1794408714824`: exit and static SMS channel passes, clean completion.
- `dropdown-demo-1794408887017`: installation and maintenance-report save passes, clean completion.
- `sms-1794408528797`: groups 1–10, six comparisons; later navigation readiness wait retained.
- `sms-1794408746722`: group 11, clean completion.
- `sms-1794408758125`: groups 12–15, clean completion.
- `maintenance-report-1794408685579`: all 16 groups, clean completion.

Only unfinished browser groups were resumed after correcting test selectors/readiness waits. Historical failed attempts were preserved.

## Files changed in this follow-up

- `public/observer-assets/empty-ui.css`
- `src/app/maintenance.html/page.tsx`
- `src/app/installations.html/page.tsx`
- `src/app/maintenance-report.html/page.tsx`
- `src/features/operations/OperationsWorkspace.tsx`
- `src/features/maintenance-report/MaintenanceReport.tsx`
- `src/features/sms/SmsWorkspace.tsx`
- `src/features/demo/DemoEntry.tsx` (new)
- `src/features/demo/DemoPage.tsx` (new)
- `src/features/demo/demo-data.ts` (new)
- `tests/demo-data.test.mjs` (new)
- `tests/dropdown-demo.browser.cjs` (new)
- `tests/sms.browser.cjs`
- `tests/layout-review.browser.cjs`
- `docs/manager-review.md`

Every changed code file contains EDIT BY NADA. Shared sidebar/header files, API adapters, authentication/session files, Next configuration and staging configuration are unchanged. No existing file was deleted, no backend file was opened or changed, no environment variable was changed and no Git operation was performed. The existing Next frontend was reused; no new server was started.

Live backend connectivity and actual external delivery remain untested. Demo data is for interface review only.
