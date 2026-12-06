<!-- EDIT BY NADA: Production-derived Unit Detail contracts, Preview differences, missing assets and validation boundaries. -->
# Unit Detail migration

<!-- EDIT BY NADA: Preview comparisons below are historical research, not a current design or acceptance requirement. -->
Decision 2 December 2026: Next.js is the sole approved frontend. Do not run or use the retired Preview; review any current UI work within Next.js. This document's Preview differences remain historical context only.

The production `public/unit.html` inline CSS/JavaScript is the primary reference. `preview/unit-detail.js`, `preview/unit-detail-theme.css`, Preview's transform, existing unit links, `FMS.js`, `middleware/auth.js`, `/export-unit/:id` in `routes/reports.js`, the unit DTO returned by `lib/wialon.js`, and the existing Next session/frame architecture were inspected read-only. No Preview scripts or runtime fixtures are installed in the new route.

## Exact page and API behavior

- `/unit.html?id=...` reads the first `id` using `new URLSearchParams(window.location.search).get('id')`. There is no trimming, numeric coercion or alternate parameter. Empty/missing ID produces `No unit id provided in URL (?id=...)` after checking the session. Other parameters and the fragment do not supply an ID.
- `GET /api/me`, same-origin cookies, precedes the detail request. Every non-OK response redirects to `/login.html`, as in the original `checkAuth`. The response's established `user.role`/`user.permissions.units` additionally mirror the original FMS **HTML page** gate: admin passes; an unauthorized customer returns to `/index.html`. No protected detail request is made before this gate.
- `GET /api/units/${encodeURIComponent(id)}` has no body or query options. It returns `{success:true,unit}` or `{success:false,error}`. The existing API uses authentication and backend customer scoping; it converts the path ID to a number and searches accessible units. Missing/inaccessible units return 404 with `Unit not found or you do not have access to it`. Frontend does not duplicate that search or guess access.
- Detail HTTP 401 redirects to login before parsing JSON. Other statuses retain the production `data.success`/`data.error` handling: failure shows server error or `Failed to load unit`. JSON/transport/render-data failures show `Error loading unit data`. Loading and failed detail states keep content hidden.
- Export is **native navigation** to `GET /api/reports/export-unit/${encodeURIComponent(id)}`, using the query ID even when it differs from response data. No fetch-to-Blob, popup, added format/language/download flags or invented PDF export. Missing ID is a no-op. Like production, the button remains present/active while loading or in an error state. The backend independently requires authentication + `units` permission and accessible-unit scoping; it returns an XLSX attachment with its own filename.
- Back to Units navigates to `/units.html`. Navigation uses the current page's owning window, preserving existing link behavior.

The new page uses a page-local React presentation frame, following the existing portal architecture without changing shared components. There is no sidebar in production Unit Detail, so none is added. A page-specific session adapter preserves legacy redirect semantics; mounting the cached report-session provider would alter those semantics. A session transport/invalid-JSON failure now uses the existing generic error presentation rather than leaving an unhandled rejected initialization and indefinite spinner. This is explicit frontend failure handling, not a backend/authentication change.

## Original fields preserved

Identity: `name`, `accountGroup`. Nine cards: `status` with `isOffline` badge styling; `lastMessageTime` verbatim; `offlineDays` verbatim; `location` verbatim; `batteryVolts` plus ` V`; `deviceBatteryVolts` plus ` V`; `batterySource || 'none'`; `hasMileage ? 'Yes' : 'No'`; `hasFuel ? 'Yes' : 'No'`. Battery warning styling depends on `batteryStatus === 'zero'`, not a newly calculated voltage rule. No timestamp parsing, offline-duration recomputation, unit conversion or Preview fallback values are applied.

Direct `innerText` assignments in production convert `null` into empty text. The migration preserves this for name, account, status, last message, offline days and location; missing (`undefined`) values still display `undefined`. Voltage template interpolation intentionally differs: null is `null V`, missing is `undefined V`, an empty string is ` V`, and zero is `0 V`. Contract and browser tests compare these cases against the original renderer.

The backend DTO also has hardware and numeric sensor data, but the original **page** provides no cards, labels, map interaction or display contract for those additional values. Location is coordinate text, not an embedded map or map link. No live map service, fabricated address, device-status field, numeric mileage/fuel readout or unspecified unit of measurement is invented. If those are required as new features, their display/interaction contract needs separate specification; the existing source-defined feature is retained.

## Differences from Preview and original defects

| Aspect | Original production | Preview reference | Migration |
| --- | --- | --- | --- |
| Design | Dark navy/cyan, Inter/Arial/Helvetica, nine-card grid | Light sage/Cairo, scenery, Lucide tiles, reorganized sections | Original CSS copied verbatim beneath marker |
| Identity | Name/account; badge in the grid | Wialon ID, large hero, relocated status | Original placement |
| Hardware | No hardware cards | Adds type, IMEI/serial and SIM cards | No added cards |
| Time | Server text and offline days | Reformats date and calculates hours | Raw original values |
| Batteries/sensors | Original voltage interpolation, Yes/No, source card | Missing-value substitutions, Available/Not available, hides source | Original values and source card |
| Export | Button active; native navigation | Disabled until decoration/success, disabled on errors | Original action/state |
| Source artifacts | Three stray Markdown fences; initially empty visible error box | Removes fences and restyles states | Visible original text/box retained; original file untouched |
| Logo | `/assets/logo-icon.jpg` | Substitutes `/assets/observe-logo.png` | Original reference retained |

**Missing asset:** `public/assets/logo-icon.jpg` does not exist in the available workspace. The original header therefore has a missing image. No replacement/logo bytes are guessed or copied from another brand asset. The missing asset remains a documented limitation; tests retain the same failed image reference in both comparison documents.

## Existing links and integration limits

All Units and operational reports build `/unit.html?id=${encodeURIComponent(String(unit.id))}`. Observer Reports' table builds `/unit.html?id=${encodeURIComponent(unit.id)}` after matching a unique unit name against the scoped directory. Existing link sources are not edited. Duplicate report names deliberately do not invent IDs. Browser tests follow All Units mouse/keyboard links and Observer Reports/Offline Units links, checking the destination query ID.

The isolated staging rewrite allowlist still excludes `/api/units/:id` and `/api/reports/export-unit/:id`; the staging request policy also blocks detail reads. These protections are not broadened. Real scoped Wialon data, authenticated backend integration and real XLSX generation remain untested. The frontend depends on existing deployment routing for the established endpoints.

## Files and isolated validation

The Unit release adds `src/app/unit.html/page.tsx`, `src/features/unit-detail/{unit-api.ts,UnitDetail.tsx,UnitFrame.tsx}`, `public/observer-assets/unit-original.css`, `tests/unit-detail-contracts.test.mjs`, `tests/unit-detail.browser.cjs`, and this document. No shared component or existing page is changed.

Final checks: ESLint and TypeScript pass; all 11 Unit contract tests and all nine browser groups pass. All five original/migration geometry comparisons pass at 1440x1000, 1024x900, 768x900, 390x844 and 360x740. Browser coverage includes loading, nullable/missing fields, session and detail errors, permissions, exact query parsing, navigation and native Excel download initiation. All 84 API requests are intercepted; external/backend requests are blocked. Evidence and screenshots: `.next/diagnostics/unit-detail-1794321498188/results.json` and sibling PNGs. The attachment is a test fixture; no real workbook, backend or provider was invoked.
