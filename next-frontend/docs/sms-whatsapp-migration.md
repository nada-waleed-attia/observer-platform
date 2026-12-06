<!-- EDIT BY NADA: Modern English SMS workspace review, preserved frontend contracts and isolated validation. -->
# SMS / WhatsApp workspace

Route: `/sms.html` via `src/app/sms.html/page.tsx`.

This review inspected only files inside `next-frontend`: SmsWorkspace, UnitTransfer, SmsFrame, sms-api, shared ReportSession/report-api, shared AllUnitsSidebar/WorkspaceHeader, the completed Installations and Maintenance Report pages, existing assets, tests and connection documentation/configuration. No backend file was opened or inspected. The contract table below retains the prior documented contracts and was checked against the existing frontend adapters; it is not a fresh backend audit.

## Existing implementation and remaining design gap

The page already implemented SMS/WhatsApp sending, recipient transfer/search/status filters, saved groups and contact management, message history with filters and six exports, quota/status/IP display, permissions, validation, retries, navigation and logout. These workflows were reused, not rebuilt.

The remaining gap was the legacy SmsFrame portal and sms-original.css: dark backgrounds, a separate font stack/header and isolated document styling. Only the transfer selector already used green styling. This release renders directly in the existing operations workspace and removes that frame/style dependency from the active route. Old files and backups remain unchanged.

## Shared white/green design

- Uses the existing AllUnitsSidebar and WorkspaceHeader without editing either or any other page/shared source.
- Loads unchanged shell.css, all-units.css, operations.css and the retained transfer-selector CSS. Local Cairo typography, page background, header, cards, borders, shadows, fields and primary/secondary controls match the completed `/installations.html` and English `/maintenance-report.html`.
- New page-scoped sms-workspace.css styles the tab states, form panels, contact/report tables, quota cards/gauge, result/error notices and responsive layouts. No old SMS stylesheet, iframe, Tailwind, new UI library, package or production fixture is used.
- Summary navigation moves into the shared header; user identity, Wialon Reports, Maintenance and page logout remain in an account toolbar. Sidebar logout is retained independently.
- Both recipient panes remain explicit Mark/Move/Remove/Clear controls, including search, status filter, marked counts, scroll stability and missing-SIM warnings. They stack on narrower screens; report tables scroll inside their container without document overflow.
- The entire workspace, metadata, fixed labels, placeholders, hints and errors are English/LTR. User-provided names and message content remain unchanged. Native file/date/browser UI follows the browser locale, as on other English workspaces.
- Provider outcomes remain response-derived. A zero-sent result uses the failure visual state, rather than a green success summary. Partial results still show the original counts and individual outcomes.
- Report-only browser printing is preserved with the new table palette. Print hides navigation and other tabs; it does not fetch data or bypass permissions.

## Exact existing HTTP contracts

All requests are same-origin, use the existing session cookie, and have no provider token in the frontend. JSON writes use `Content-Type: application/json`. The API adapter preserves the server's exact `error`; the UI presents an English failure for Arabic error details without altering the response or fabricating success; HTTP failures, non-JSON responses and transport failures cannot produce a successful send display.

| Method and URL | Request | Response used | Previously documented access contract |
| --- | --- | --- | --- |
| GET `/api/me` | None | `{success,user:{role,displayName,permissions,...}}` | Authenticated session; 401 otherwise |
| GET `/api/sms/units` | None | `{success,source:'wialon',integrationAvailable:true,units:[{id,name,accountGroup,deviceType,mobileNumber,serialNumber,status}]}` | Auth + `sms` |
| GET `/api/contacts/groups` | None | `{success,groups:string[]}` | Auth + `sms` |
| GET `/api/contacts` | Optional `?group=` (URL encoded) | `{success,contacts:[{_id,name,phoneNumber,group,...}]}` | Auth + `sms` |
| POST `/api/contacts` | `{name,phoneNumber,group}`; backend also accepts optional `notes`, which the original page does not expose | `{success,contact}` | Auth + `sms` |
| DELETE `/api/contacts/:id` | No body; explicit confirmation | `{success:true}` | Auth + `sms` |
| POST `/api/sms/send` | `{numbers:string,text:string,unitId:string,unitName:string,channel:'sms'|'whatsapp'}` | `{success:true,sent,failed,results:[{number,success,error?}]}` or `{success:false,error}` | Auth + `sms` for both channels |
| GET `/api/sms/report` | `date=YYYY-MM-DD` **or** `month=YYYY-MM`, optional `channel=sms|whatsapp`, `source=manual|alert` | `{success,filter,total,totalSent,totalFailed,logs,perNumber}` | Auth + `reports` |
| GET `/api/sms/report/export` | Same filters + `format=xlsx|pdf&lang=en|ar`; Excel/download PDF add `download=1` | Real backend XLSX/PDF bytes, with attachment/inline content disposition | Auth + `reports` |
| GET `/api/sms/quota-settings` | None | `{success,settings:{totalContracted,renewalDay,...}}` | Auth + `quota` |
| PUT `/api/sms/quota-settings` | `{totalContracted:string,renewalDay:string}` (original inputs send strings) | `{success,settings}` | Admin only |
| GET `/api/sms/status` | None | `{success,sentToday,usedThisCycle,remainingThisCycle,totalContracted,cycle:{start,end,renewalDay},lastMessage:null|{number,text,status,sentAt,sentBy,unitName}}` | Auth + `status` |
| GET `/api/server-ip` | None | `{success,outboundIp}` or error | Auth only; production backend performs external IP discovery |
| POST `/api/logout` | No body | `{success:true}` | Existing session logout |

The page itself is gated by `sms` in FMS. Admins bypass permission checks. `reports` controls the report tab; either `quota` or `status` exposes Quota, and each permission controls its own cards/requests. Only admins can edit/save quota. The original frontend removes WhatsApp unless admin or `permissions.whatsapp`; the existing send handler itself checks only `sms`. This backend distinction is documented, not changed. Wialon Reports and Maintenance header buttons retain their respective permissions. Existing header/sidebar destinations are preserved, including legacy destinations not yet migrated here.

## Recipient and message workflows

- Available units show the backend's model/account/SIM/status. Search includes name, ID, model, account, serial and phone. Connection filters are All/Offline/Online. Search/filter changes preserve marked rows; Select all shown affects only visible rows. Marking is not selecting: only **Move** commits recipients. Selected-unit search, select-all, Remove and Clear all remain separate. Refresh reconciles selected units against the latest response, removes stale recipients and pauses selected-unit sends while loading. Loading, integration-unavailable, failure, empty, filtered-empty and missing-SIM states are explicit. No device types or live recipients are fabricated.
- Group selection fetches saved contacts and fills additional numbers without disturbing selected units. Contact creation requires trimmed name and phone, defaults blank group to `General`, clears name/phone on success and refreshes helpers. Delete requires confirmation.
- The picker strips whitespace/parentheses/dots/hyphens, leading `+` or `00`, normalizes Egyptian `01[0125]` numbers to `20...`, then requires 10–15 digits. Additional numbers split on comma, semicolon or newline. Numbers are normalized/deduplicated across units and additional numbers. Missing/invalid selected SIMs, invalid additional numbers, empty recipients or whitespace-only text block submission. Text is trimmed. Exactly one selected unit supplies `unitId`/`unitName`; zero or multiple supply empty strings, matching the original hidden selector association.
- Backend additionally accepts an array of numbers, defaults unrecognized channels to SMS, requires nonblank text and 1–1000 recipients, and rejects unconfigured WhatsApp. It processes/logs recipients individually and can return `success:true` with failures; counts and per-number results are shown exactly, without interpreting the HTTP request as delivery confirmation. Duplicate clicks are disabled while a request is outstanding; there are no automatic retries.
- WhatsApp remains free-form text through the existing endpoint. The original 24-hour service-window/template notice is preserved. There is **no existing template selection/listing API or template-send UI contract**; none is invented.
- Reports retain date-over-month precedence, local current-month default, channel/source filters, Clear day, three totals, eight table columns and all six EN/AR Excel/PDF view/download actions. Backend additionally accepts `source=activation`; the original UI does not offer it. Dates use the browser's locale as before.
- Quota uses the existing cycle, current-day count, percentage capped at 100 and 70%/90% warning colors, last-message details and server IP. Backend accepts finite quota >=0 and integer renewal day 1–28. Only an explicit Save triggers PUT. Backend status counts are used unchanged, including its existing treatment of channels.

## Connection and isolation boundaries

sms-api.ts, ReportSession, report-api.ts, next.config.ts, staging-connection.mjs and connection settings are unchanged. There is no new endpoint, default Express origin, authentication/session workaround, cookie mutation or fake production success. Existing same-origin credentials and exact request/query/body fields are preserved.

The already-prepared SMS rewrite option remains opt-in: it requires an independently approved isolated Express origin, explicit isolation approval and OBSERVER_STAGING_SMS_ENABLED. This review neither configures nor activates those settings. An absent routing target can still produce a real /api/me 404; the page now shows the English messaging error/retry in the modern shell. Styling and mock tests do not establish a live authenticated connection.

Browser tests intercept every API before transport, serve reference scanner assets locally, block all other external requests, capture exports through window.open, and use synthetic fixture numbers/messages/IPs. No Express, database, Wialon, SMS/WhatsApp provider, OAuth or IP-discovery service is started or contacted. The existing Next server on port 3001 is reused; no new service/server is started.

## Validation

The existing functional test groups are retained. The obsolete original-style comparison is updated to compare the two approved modern references. Contract checks retain the legacy stylesheet backup hashes while asserting the active modern shell and English text. Tests are rerun because removing the iframe changes the document/style context and navigation, and because the new presentation/error states need regression validation.

Commands:

```text
node node_modules/eslint/bin/eslint.js .
node node_modules/typescript/bin/tsc --noEmit --incremental false
node --test tests/sms-contracts.test.mjs tests/sms-connection.test.mjs tests/staging-connection.test.mjs
node tests/sms.browser.cjs
```

ESLint and TypeScript pass. All 38 isolated Node tests pass (SMS contracts 10, SMS connection 12, staging connection/proxy 16). All 15 browser groups pass, including the 11 retained groups, six comparisons with the approved reference pages, 63 English/LTR state audits, report-only printing, overlap checks and the missing-session 404/retry path. Every one of 115 API requests was intercepted, no unexpected external request or runtime exception occurred, and zero real messages were sent. Evidence: `.next/diagnostics/sms-1794389665594/results.json` and sibling screenshots. Desktop/mobile Send, Report, Contacts and Quota screenshots were inspected, including the corrected filter-button layout. Previous test artifacts and backups are retained.

Equal-viewport reference comparisons cover both Installations and Maintenance Report at desktop 1440, tablet 768 and mobile 390 pixels (six comparisons). Fixed sidebar width/grid structure, Cairo typography, header backgrounds/borders/radii/shadows, fields, buttons and panel cards are compared. The fluid grid width allows the native scrollbar gutter of the longer SMS page; these are design-property comparisons and screenshots, not pixel-identical content comparisons. Additional SMS captures cover 1024 and 360 pixels, and Contacts/Report/Quota across desktop/mobile/tablet. Filter buttons are checked for overlap; document overflow and English/LTR text/attributes are checked in state transitions. Screenshots are inspected manually.

## Files and remaining live validation

New: `public/observer-assets/sms-workspace.css`.

Modified: `src/app/sms.html/page.tsx`, `src/features/sms/SmsWorkspace.tsx`, `tests/sms-contracts.test.mjs`, `tests/sms.browser.cjs`, this document. All edited code contains EDIT BY NADA. UnitTransfer, SmsFrame, the API adapter, existing CSS backups, shared components, other pages and prior changes are preserved.

Live login/cookie compatibility, actual company/permission scoping, Wialon unit/SIM freshness, saved-contact persistence, provider acceptance/delivery, real quota/report values, generated Excel/PDF files and outbound-IP discovery remain untested. No claim of live SMS readiness is made; isolated approved backend validation is still required.
