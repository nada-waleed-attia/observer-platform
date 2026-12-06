<!-- EDIT BY NADA: SMS connection diagnosis and inert opt-in preparation; no approved backend origin or active connection is configured. -->
# SMS /api/me connection diagnosis

Status: frontend routing preparation complete; live integration remains blocked pending an approved isolated Express target and activation scope. The user confirmed that port 3000 belongs to the original Express service and port 3001 belongs to Next. Neither staging files nor an example port establish approval. Only the rewrite helper, its isolated tests and this document are changed by this preparation. No Express service was started and no environment, session, cookie, authentication or SMS design code was changed.

## Request and original contract

`src/features/sms/SmsWorkspace.tsx` mounts `ReportSessionProvider`; `src/features/observer-reports/ReportSession.tsx` calls `readReportSession`; `report-api.ts` uses same-origin `GET /api/me` with existing cookies. The original `public/sms.html:1824` also requests `/api/me`. The backend source establishes the endpoint: `routes/auth.js:225` registers GET `/me`, mounted under `/api` by `FMS.js:388`. The intended destination is Express at the unchanged `/api/me` path. An unauthenticated Express response is JSON HTTP 401; a Next HTML 404 is not the established authentication response.

## Why Next returns 404

`next.config.ts` obtains `afterFiles` rewrites from `src/lib/staging-connection.mjs`. Without `OBSERVER_EXPRESS_ORIGIN`, this returns an empty list. A configured origin also requires explicitly approved isolation (`OBSERVER_STAGING_ISOLATED=true`) and must satisfy the existing origin validation. `/api/me` is already allowed; there is no Next API route implementing it.

The previous diagnostic's Next development manifest had `afterFiles: []` and only the existing `/index.html` dashboard rewrite. Its frontend-only probe returned HTTP 200 for `/sms.html` and HTTP 404 HTML with `x-powered-by: Next.js` for `/api/me`. Therefore the request reached Next itself, with no configured Express destination. No backend was contacted by that probe. This preparation performs no network probes and does not start Next or Express.

`staging.env.example` is an inert reference with an empty origin and isolation disabled; its commented port example is not an approved target or automatically loaded environment. There are no frontend `.env*` files in the inspected workspace. The shared helper maps HTTP 404 to `Reports are temporarily unavailable. Please retry.`, explaining the wording on SMS. The navy background belongs to the existing SMS presentation, independently of the routing error; it is retained.

## What is needed before any connection change

An owner must identify and approve the exact independent, isolated Express origin, establish that the existing session endpoint is available there with the original JSON/401 behavior, and approve configuring the existing frontend connection mechanism. Do not substitute the original Express port 3000. With that evidence, `/api/me` needs the existing process environment mechanism (or an explicitly approved Next local environment file), rather than a new endpoint, fake user or authentication change. No such file has been created.

The default allowlist still excludes the SMS-specific routes. Enabling `/api/me` alone would not establish complete SMS connectivity. The new opt-in described below prepares their exact paths without activating them. Live integration validation remains pending a separately approved environment.

## Verified production contracts

Read-only references: `public/sms.html` (inline frontend), `routes/auth.js` (session/logout), `routes/contacts.js`, `routes/sms.js`, `middleware/auth.js` and the mounts plus server-IP handler in `FMS.js`. No backend module is imported or executed. The Next request chain remains `SmsWorkspace -> ReportSessionProvider -> readReportSession`; the sidebar also uses the existing logout contract.

The page requires 12 distinct path patterns (14 method/path pairs). GET and DELETE requests have no body; write payloads are JSON. Frontend adapters retain same-origin credentials.

| Method | Existing path | Request body or query | Established response / permission |
| --- | --- | --- | --- |
| GET | `/api/me` | None | `{success:true,user}` including role/permissions; no session -> JSON 401 |
| POST | `/api/logout` | None | Existing session destruction/cookie clearing; `{success:true}` |
| GET | `/api/sms/units` | None | `{success,source,integrationAvailable,units}`; authenticated + `sms`; Wialon expiry 401 or loading failure 502 |
| GET | `/api/contacts/groups` | None | `{success,groups}`; authenticated + `sms` |
| GET | `/api/contacts` | Optional `group` query | `{success,contacts}`; authenticated + `sms` |
| POST | `/api/contacts` | `{name,phoneNumber,group}` | `{success,contact}`; authenticated + `sms`; name/phone required. Original page sends no `notes` although backend supports it. Blank group becomes `General`. |
| DELETE | `/api/contacts/:id` | Encoded existing contact ID; no body | `{success:true}`; authenticated + `sms`; original confirmation interaction retained |
| POST | `/api/sms/send` | `{numbers,text,unitId,unitName,channel}` | `{success,sent,failed,results:[{number,success,error?}]}`; authenticated + `sms`. Both channels use this path. |
| GET | `/api/sms/report` | `date` or `month`, optional `channel`, `source` | `{success,filter,total,totalSent,totalFailed,logs,perNumber}`; authenticated + `reports` |
| GET | `/api/sms/report/export` | Report query plus `format=xlsx|pdf`, `lang=en|ar`, optional `download=1` | Original XLSX/PDF response and content disposition; authenticated + `reports`; no fetch-to-JSON replacement |
| GET | `/api/sms/quota-settings` | None | `{success,settings}`; authenticated + `quota` |
| PUT | `/api/sms/quota-settings` | `{totalContracted,renewalDay}` as original input strings | `{success,settings}`; admin only. Backend requires finite nonnegative total and integer renewal day 1..28. |
| GET | `/api/sms/status` | None | `{success,sentToday,usedThisCycle,remainingThisCycle,totalContracted,cycle,lastMessage}`; authenticated + `status` |
| GET | `/api/server-ip` | None | `{success,outboundIp}`; authenticated. Backend may call an external IP service; never invoked in these tests. |

An admin bypasses permission checkboxes as established by the backend middleware. The migrated page gates access on `sms`, shows the WhatsApp option on `whatsapp`, reports on `reports`, and quota/status independently on their respective permissions; only admin can save quota. The original send handler itself checks `sms`, not an additional `whatsapp` permission, and rejects an unconfigured WhatsApp provider. No new permission is invented and none is relaxed.

The picker normalizes/deduplicates valid numbers, rejects invalid/missing recipients and blank text, and includes unit association only for one selected unit. The backend caps a batch at 1000 numbers and supplies individual outcomes; HTTP success does not imply every number was sent. A valid report day takes precedence over month; original exports retain all six EN/AR Excel/PDF open/download actions. Error and partial-success handling remain in the existing adapters and UI.

## Prepared, disabled routing extension

`src/lib/staging-connection.mjs` now recognizes the additional explicit opt-in `OBSERVER_STAGING_SMS_ENABLED=true`. This variable has **not** been set in any environment or configuration file. No `.env.local` is created and the reference environment file remains unchanged. There is still no default Express origin.

Without the new opt-in, all 12 existing workspace rewrites remain exactly identical. With an independently approved origin, explicit isolation approval and the SMS opt-in, the helper appends exactly ten SMS-specific patterns: `/api/sms/units`, `/api/contacts/groups`, `/api/contacts`, `/api/contacts/:id`, `/api/sms/send`, `/api/sms/report`, `/api/sms/report/export`, `/api/sms/quota-settings`, `/api/sms/status`, `/api/server-ip`. Shared `/api/me` and `/api/logout` already exist and are not duplicated. The resulting list has 22 rules: 12 unchanged workspace rules plus ten additions. This is an additive option, not a switch that disables other pages' existing integrations.

There is no `/api/:path*`, `/api/sms/:path*` or `/api/contacts/:path*`. The single contact parameter matches one segment; unknown nested operations remain unmatched. Login, OAuth, admin and Wialon routes are not added. Existing page destinations and the `/index.html` dashboard rewrite remain untouched. Rewrites select paths rather than HTTP methods; Express still enforces each method, authentication, permissions and validation. A rewrite is not an authorization rule.

Next's existing native proxy retains method, query, JSON body, request cookies and backend response status/Set-Cookie. Browser calls remain same-origin; no CORS workaround, token injection, cookie-domain rewrite or authentication fallback is added. Cookie compatibility and a valid isolated backend session must be verified after approval; preparation alone cannot establish a session. Origin validation still accepts only credential-free HTTP(S) loopback (`127.0.0.1` or `[::1]`) with no path/query/fragment and a port different from Next's configured `PORT`. It does not treat `localhost:3000` as an approved target or prove isolation.

Future activation requires separate owner approval of the actual isolated Express origin, the existing workspace scope plus the ten SMS additions, session availability and containment of external effects. Only then could the approved process environment be configured (including Next's actual port 3001), and Next restarted. Sending, unit reads, IP lookup and logout may invoke providers or other external integration code in the original backend; no frontend flag makes those calls safe by itself. No such activation or real integration test is performed here.

## Isolated checks

`tests/sms-connection.test.mjs` exercises the request chain, disabled/default rewrites, the exact SMS additions, unchanged existing rules, disabled/invalid flags, missing target, isolation/origin rejection, query preservation, exact destinations, excluded routes, HTML 404, authentication/network rejection and retry. It uses installed Next matching/destination expansion and the actual TypeScript adapters with in-memory fetch doubles. The synthetic origin is only a pure function argument; it is never configured or contacted. `tests/staging-connection.test.mjs` replaces installed Next's network transport to verify the selected SMS target, methods, body, cookies, query, 401/403 and Set-Cookie without opening a socket. Existing `tests/sms-contracts.test.mjs` covers the original API methods/payloads, validation, errors and unchanged production CSS.

Historical browser evidence, not rerun for this connection-only preparation: all 11 SMS browser groups passed, including desktop/mobile/tablet rendering, original-style comparisons, controls, permission boundaries, errors and message workflows. All 86 API requests were intercepted; zero real messages and zero external/backend requests occurred. Evidence: `.next/diagnostics/sms-1794321527113/results.json`. Current preparation runs only in-memory tests, ESLint and TypeScript and leaves all presentation files unchanged. Neither historical mocks nor current tests demonstrate a working live backend connection.

Preparation validation: ESLint and TypeScript (`tsc --noEmit --incremental false`) pass. All 51 isolated tests pass: SMS connection 12, staging connection/proxy 16, SMS contracts nine, authentication contracts ten and operations contracts four. No browser/server process or real network request is used for this preparation. The only changed files are this document, `src/lib/staging-connection.mjs`, `tests/sms-connection.test.mjs` and `tests/staging-connection.test.mjs`; each contains `EDIT BY NADA`.
