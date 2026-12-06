<!-- EDIT BY NADA -->
# UI component visibility audit

Scope: `next-frontend/` only. Next.js is the sole approved project; restoring the retired Preview design is not an active or deferred task, and current review uses the Next.js implementation and tests.

## Route inventory and verified structure

All entries below passed empty-data, failed-data, pending-session, populated-fixture and failed-session checks at 1440, 768 and 390 CSS pixels, subject to the existing authorization redirects described below.

| Entry URL | Components retained | Result / correction |
| --- | --- | --- |
| `/` | Existing redirect to Reports | PASS; redirect preserved |
| `/dashboard`, `/index.html` | Shared header/sidebar, five statistics, shortcuts, status/error text | PASS; unknown totals display —; errors do not replace the workspace |
| `/observer-reports.html` | Shared shell, four report cards, report actions, viewer filters/table/download controls | PASS; report table headers remain during loading/errors/empty results |
| `/units.html` | Shared shell, three summary cards, search/filter controls, nine-column table, exports | PASS; unknown totals display —; protected data and downloads remain gated |
| `/offline-units.html` | Shared shell, filters and five-column table | PASS; successful empty response settles correctly |
| `/battery.html` | Shared shell, filters and five-column table | PASS; table structure survives failures and loading |
| `/sensor-overview.html` | Shared shell, filters and nine-column table | PASS; device/account selectors and viewer controls also remain visible |
| `/maintenance.html` | Shared shell, search, record metadata outline, action controls, new/detail/reply/assign/resolve dialogs | PASS; empty lookup/error does not remove vehicle fields |
| `/installations.html` | Shared shell, filters, record metadata outline, new/detail forms, existing signature/photo controls | PASS; empty detail item list has an explicit explanation |
| `/maintenance-report.html` | Shared shell, filters, new-report form, vehicle/device/photo/IMEI controls, scanner, record outline/table, PDF/delete controls | PASS; record structure remains without a report; ID-dependent actions disabled |
| `/sms.html` | Shared shell, tabs, unit selectors/search, send form/results region, contacts table/form, report table/filters/exports, quota gauge/statistics/settings/IP | PASS; readonly structure remains if access is unverified; no fake connected status or successful send |
| `/unit.html?id=...` | Shared shell, unit identity/account, nine detail cards, connection/location/battery/sensor fields, export | PASS; missing fields display —; missing ID retains structure and disables export |
| `/login.html` | Public light header, brand, username/password fields, credentials/Wialon actions, loading/error states | PASS; no private sidebar or invented password-reset workflow |
| `/wialon-callback.html` | Public light header/brand, loading/status/error/retry content | PASS; existing token exchange/redirect preserved |

The root and dashboard alias produce 15 tested entry URLs from 14 page files. No route or page was removed.

## Security and empty-state behavior

- Empty outlines describe the existing schema, not fabricated records. No production fixture data was added.
- Unknown statistics/readings use —. An explicitly loaded empty collection remains distinct from loading or an API failure.
- Tables retain headings and empty/error rows. The existing SMS circular quota graphic retains its space, labels and statistics; unavailable quota values are unknown.
- No additional chart or pagination feature was invented where none existed in the current implementation.
- Existing forms remain opened by their controls, not automatically. Missing record IDs cannot execute per-record actions.
- Unverified sessions expose readonly structure without protected reads, writes, cached data or fake users. Existing role-specific tabs/actions remain restricted.
- Unit access rejection still redirects to Login; denied unit permission still redirects to Dashboard. These intentional security redirects take precedence over rendering private content on the unit URL.
- Public authentication pages intentionally have no authenticated sidebar.
- API adapters, session provider, staging connection module and Next configuration are byte-for-byte unchanged against this task's starting hashes.

## Validation completed

- Full ESLint: PASS. Final targeted ESLint for the updated browser-test files: PASS.
- TypeScript: PASS.
- Contract/connection suites: **77/77 PASS**, covering authentication, unit detail, operations, SMS, maintenance reports and staging connection guards.
- All-route browser matrix: **222 viewport/state checks PASS**, plus seven interaction checks, at desktop/tablet/mobile widths. The three unit failed-session viewport cases redirect as required and are verified separately.
- Remaining edge-case browser checks: **13/13 PASS**, including missing/blank/denied unit cases, all creation dialogs on three sizes, failed lookups, readonly SMS tabs, mocked login/OAuth failures and callback exchange, shared navigation, empty sensor viewer, detail/action dialogs and neutral unsent result region.
- SMS regression groups: **15/15 PASS** across incremental runs; six modern-reference comparisons.
- Maintenance Report regression groups: **16/16 PASS**; eight visual comparisons. Forms, photos, scanner double, validation, PDF URLs, deletion, navigation and English errors covered.
- No horizontal document overflow, Arabic static interface text or incorrect page direction in the tested route states. Wide tables retain internal scrolling.
- All 18 changed/new code files contain `EDIT BY NADA`. No starting frontend file was removed.

Only unfinished checks were resumed. Earlier failed test attempts remain in their original diagnostics; readiness/navigation/dialog fixture issues were corrected in the test harness, then only the unfinished groups were executed. The final evidence below combines the passed groups rather than claiming every historical run was successful.

### Browser evidence

Paths are relative to `.next/diagnostics/`, each containing `results.json`.

| Evidence directory | Passed scope |
| --- | --- |
| `empty-ui-1794404756821` | 222 matrix cases; seven initial interactions; empty-state screenshots |
| `empty-ui-1794405082601` | Remaining checks 1–5; subsequent timeout retained in history |
| `empty-ui-1794405207925` | Remaining checks 6–8; subsequent timeout retained in history |
| `empty-ui-1794405279459` | Remaining checks 9–11; clean completion |
| `empty-ui-1794405521885` | Remaining checks 12–13; clean completion |
| `sms-1794405160606` | SMS groups 1–9 and six comparisons; later timeout retained |
| `sms-1794405250446` | SMS groups 10–12; later timeout retained |
| `sms-1794405321962` | SMS groups 13–15; clean completion |
| `maintenance-report-1794405093279` | All 16 groups and eight comparisons; clean completion |

Commands used:
```text
node node_modules/eslint/bin/eslint.js
node node_modules/typescript/bin/tsc --noEmit
node --test tests/auth-contracts.test.mjs tests/unit-detail-contracts.test.mjs tests/operations-contracts.test.mjs tests/sms-contracts.test.mjs tests/maintenance-report-contracts.test.mjs tests/sms-connection.test.mjs tests/staging-connection.test.mjs
node tests/empty-ui.browser.cjs
node tests/empty-ui.browser.cjs --remaining-only --start-case=<first unfinished case>
node tests/maintenance-report.browser.cjs
node tests/sms.browser.cjs
node tests/sms.browser.cjs --start-check=<first unfinished group>
node node_modules/eslint/bin/eslint.js tests/empty-ui.browser.cjs tests/sms.browser.cjs
```

## Changed files

New:
- `public/observer-assets/empty-ui.css`
- `src/features/operations/EmptyRecord.tsx`
- `tests/empty-ui.browser.cjs`
- `docs/ui-component-visibility-audit.md` (this report)

Modified:
- `src/features/operations/WorkspaceHeader.tsx`
- `src/features/operations/OperationsWorkspace.tsx`
- `src/features/operational-reports/OperationalReport.tsx`
- `src/features/all-units/AllUnits.tsx`
- `src/features/observer-reports/ObserverReports.tsx`
- `src/features/observer-reports/ReportViewer.tsx`
- `src/features/unit-detail/UnitDetail.tsx`
- `src/features/auth/AuthFrame.tsx`
- `src/features/auth/Login.tsx`
- `src/features/auth/WialonCallback.tsx`
- `src/features/sms/SmsWorkspace.tsx`
- `src/features/maintenance-report/MaintenanceReport.tsx`
- `tests/auth-contracts.test.mjs`
- `tests/unit-detail-contracts.test.mjs`
- `tests/sms.browser.cjs`

Shared changes are limited to the existing workspace header (optional title ID for All Units), the existing public authentication frame and scoped empty-structure styles. Shared navigation and affected sibling pages were included in browser coverage. Retained legacy assets/backups were not deleted.

## Integration limits

All API responses and mutations were intercepted using isolated test fixtures. The existing local Next server was reused; no duplicate Next server or backend/database/provider service was started. Browser external/provider requests were blocked or fulfilled locally. No real authentication, backend access, SMS/WhatsApp sending, camera access or external integration occurred.

Real session connectivity, production data, actual message delivery, physical camera decoding and backend-generated downloads remain unverified. Download initiation/URLs and scanner behavior were tested with fixtures only. No integration readiness claim is made. No backend file was opened or changed, no environment/configuration was activated, and no Git operations were performed.
