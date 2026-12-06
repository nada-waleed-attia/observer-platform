<!-- EDIT BY NADA: Modern Maintenance Report design, unchanged frontend contracts and isolated validation evidence. -->
# Maintenance Report

The route remains `/maintenance-report.html`. Its visual reference is the completed Next.js `/installations.html` workspace, using the existing white/green operations design. This supersedes the earlier dark, original-page visual implementation. The page now uses English UI text and LTR throughout. The API adapter's local error and validation strings are English, with request/response handling and payloads preserved; neither backend files nor original files outside `next-frontend` were opened or changed during this redesign.

## Shared design and presentation

- Reuses `AllUnitsSidebar`, its active destination, mobile menu, existing links and logout behavior. Reuses the local Cairo font, ObserverIcon vectors, shell.css, all-units.css and operations.css without modifying those assets or the sidebar.
- Extracts the existing operations header markup into `WorkspaceHeader.tsx`. OperationsWorkspace now calls this component with the same existing titles, subtitles and Observer Reports link. This is the only necessary shared implementation change, to avoid duplicating the header. Its default output and the three existing workspaces are covered by regression checks.
- Original migration record: added scoped maintenance-report.css for the report toolbar, labeled filters, multi-vehicle comparison tables, old/new device sections, image previews and scanner overlay. Backgrounds, cards, fields, primary/secondary buttons, typography, borders, radii and shadows use the existing operations design. This describes the original migration, not a current runtime dependency.
- Current runtime: the active `/operation-report.html` route uses `maintenance-report-preview.module.css`, `shell.css`, `all-units.css`, `operations.css` and `empty-ui.css`. `public/observer-assets/maintenance-report.css` is not loaded by the current route.
- All page-authored text, metadata, field labels, placeholders, notices, confirmation dialogs and scanner messages are English with explicit lang=en and dir=ltr. The shared sidebar keeps its existing English labels and behavior. Desktop/tablet device fields align in two columns and stack on mobile. The modal stays above the sidebar, its close control does not overlap the LTR title, and its long form scrolls without horizontal overflow.
- No iframe, original dark stylesheet or embedded legacy logo is loaded by this route. The earlier Frame component, dark CSS and logo files remain on disk unchanged to preserve existing work. No Tailwind, new UI library or package was added.

## Source-established contracts

All requests remain relative to the frontend origin, with same-origin cookies. There is no default backend URL, new rewrite, mock fallback or local successful response in production code.

| Method | Path | Request / response used by the original frontend |
| --- | --- | --- |
| GET | `/api/me` | No body. Reads `{success,user}` and `user.role`. |
| GET | `/api/maintenance-reports/companies` | Reads `{success,companies:[{id,name}]}`; IDs are `id`, not an invented `_id` alias. |
| GET | `/api/maintenance-reports/units?companyId=...` | Encodes the selected company ID. Reads `{success,units:[{id,name}]}`; no request without a company. |
| GET | `/api/maintenance-reports` | Optional `companyId`, `from`, `to`. Reads `{success,reports}`. Search is not sent to the server. |
| POST | `/api/maintenance-reports` | Native multipart FormData. Header keys: `companyId`, `maintenanceDate`, trimmed `employeeName`, trimmed `jobTitle`, JSON `items`. Each item has `unitId`, `unitName`, `imei`, `serialNumber`, `simNumber`, `oldImei`, `oldSerialNumber`, `oldSimNumber`, `notes`. Files use `photos_0`, `photos_1`, etc. based on current row order, including repeated keys for multiple images. Browser supplies the multipart Content-Type/boundary. |
| DELETE | `/api/maintenance-reports/:id` | No body, after the same confirmation workflow, now in English. Parses `{success,error?}`. |
| GET | `/api/maintenance-reports/:id/pdf` | Existing `window.open(url,'_blank')`; append only `?download=1` for the download action. No fabricated PDF, email action or client-generated report. |

The original frontend establishes admin/non-admin company behavior: only admin sees the company filter; a non-admin with exactly one company has that company selected and disabled in the form. A non-admin with multiple companies can choose among returned companies. Original buttons for creation/deletion/PDF are preserved. No backend permission name or additional role rule is inferred from Preview or invented; actual server authorization remains unverified because backend inspection is prohibited in this task.

## Preserved workflows

Company/date filters retain their request parameters. Search remains trimmed, case-insensitive and debounced by 250ms, using only company/report/employee/unit-name fields. Cards retain en-GB dates, original missing-value fallbacks, PDF open/download and confirmed deletion. Loading, empty, no-match, authorization and transport errors remain explicit; no successful response or data is manufactured.

The new-report form preserves company/date/technician/job-title validation, multiple vehicles, minimum-one-row behavior, company-specific unit selection and manual entry. Manual IDs remain `manual:<trimmed name>`. All old/new device fields and notes remain optional; no new IMEI, file-count or date rule is invented. Multiple images preview per vehicle, reset when reopening, release object URLs and submit under current compact row indices.

Save prevents duplicate submissions, displays loading and server/transport errors, and retains form values on failure. Confirmed successful save closes the form and refreshes the list; confirmed successful deletion refreshes it. Success notices appear only after successful API results. Outside-click, close-button and Escape behavior are retained.

Camera scanning keeps html5-qrcode 2.3.8, rear/environment camera, 10fps and a 260x140 QR box. The existing start/cancel/late-start cleanup and correct-row IMEI update remain. The button waits for the library to load; missing library or camera denial fails explicitly. Tests substitute a camera double and never invoke getUserMedia.

Page-owned messages are translated without translating or modifying returned company/vehicle/employee names, user input or stored report values. Arabic runtime error details receive an explicit English failure message at the display boundary; raw API results still retain their exact error fields and success=false status. English server error details are retained. Existing Arabic-data contract fixtures verify that localization does not corrupt payloads. Browser presentation fixtures use English names to audit the UI independently of user data. Native browser file-picker/validation chrome uses the browser language, as in the other English workspaces.

## Isolated validation

Commands run inside `next-frontend`:

```text
node node_modules/eslint/bin/eslint.js .
node node_modules/typescript/bin/tsc --noEmit --incremental false
node --test tests/maintenance-report-contracts.test.mjs tests/operations-contracts.test.mjs
node tests/maintenance-report.browser.cjs
```

ESLint and TypeScript pass. All 14 Maintenance Report contract tests and four operations contract tests pass (18/18). All 16 browser groups and eight design comparisons pass, with 75 English/LTR language audits. All 94 API requests were intercepted; no Arabic UI text/attributes/dialogs were found with English presentation fixtures, and no runtime exceptions, real backend/external requests or physical-camera requests occurred. Evidence: `.next/diagnostics/maintenance-report-1794387907034/results.json` and sibling `list-*-next/installations.png` and `form-*-next/installations.png` screenshots. Desktop/mobile screenshots were inspected. The previous Arabic-release evidence is retained at `.next/diagnostics/maintenance-report-1794387368794/`. The browser compares Maintenance Report and Installations at equal viewport sizes: list at 1440x1000, 1024x900, 768x900, 480x844 and 390x844; modal at 1440x1000, 1024x900 and 390x844. Shared design values, responsive columns, device-field alignment and horizontal overflow checks pass. The white/green palette, local Cairo typography, cards, controls, shadows and dimensions are preserved; only the close-button heading clearance moves to the LTR end.

Functional coverage retains all earlier 15 groups and adds English handling for Arabic server and camera failures. Language audits inspect text, placeholders, tooltips and accessible labels throughout loading, empty, error, validation, success, modal and camera states. It covers filters, validation, multi-vehicle selection/manual input, every old/new device field, photos attached under both vehicle indices, fresh forms, loading/errors/retries, save/delete, PDF initiation, scanner lifecycle, session/company restrictions and navigation.

All API traffic and the QR CDN script are intercepted before transport. Fixtures exist only in tests; no real backend, external service, messaging, OAuth, credentials or physical camera is used. The already-running frontend on port 3001 is reused without starting a duplicate server. No backend or database process is started. No connection setting or environment variable is changed. Only local display/validation text changes in the API adapter; transport, response fields, cookies, permissions and multipart data are preserved.

## Files and limits

No new files in this English/LTR release. The shared header, shared sidebar and shared styles remain unchanged.

Files recorded as modified in the original migration release: `src/app/maintenance-report.html/page.tsx`, `src/features/maintenance-report/MaintenanceReport.tsx`, `src/features/maintenance-report/maintenance-report-api.ts`, `public/observer-assets/maintenance-report.css`, `tests/maintenance-report-contracts.test.mjs`, `tests/maintenance-report.browser.cjs`, this document. This is a historical release list, not a list of current runtime dependencies. All authored/modified code contains `EDIT BY NADA`.

Live authenticated integration, actual company/permission scoping, persistence, uploaded-image storage, real PDF generation and physical-camera/remote-CDN operation remain untested. PDF tests prove the exact initiation URLs with a window.open double, not successful real PDF delivery. An approved isolated Express environment and correct routing are still required for live validation. No live integration readiness is claimed.
