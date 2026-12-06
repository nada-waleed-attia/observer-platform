<!-- EDIT BY NADA: Source-derived authentication frontend contracts, validation evidence and unresolved deployment configuration. -->
# Login and Wialon callback frontend release

Both `/login.html` and `/wialon-callback.html` are implemented as App Router routes backed by page-local React/TypeScript components. Original sources inspected before implementation: `public/login.html`, `public/wialon-callback.html`, `routes/auth.js`, session setup in `FMS.js`, existing Next session/provider code, the presentation-frame implementations, staging rewrite rules and installed Next documentation. Backend source was only read.

## Preserved contracts and behavior

| Flow | Existing request | Response handling and navigation |
| --- | --- | --- |
| Credentials | `POST /api/login`, JSON `{username,password}`, same-origin session cookie | Trim username; preserve password bytes. Original page decides from `data.success`, displaying `data.error` or `Login failed`. On success perform full-page navigation to `/index.html`. Backend also returns `user`; no client-side user/session fabrication or credential persistence is added. |
| Wialon initiation | `GET /api/wialon-oauth-url` | Read `data.success`, `data.error` and `data.url`; navigate to the exact server-returned URL. No frontend OAuth parameters or provider/callback hostnames are constructed. Missing/malformed URL, non-web schemes and embedded URL credentials are rejected. |
| Callback | `POST /api/login/wialon-token`, JSON `{access_token}`, `credentials: 'include'` | Read the first nonempty `access_token` from `window.location.hash` using `URLSearchParams`; fall back to the query string if absent/empty. Preserve decoding and first-value semantics. Require both successful HTTP status and `data.success`. Failure precedence: `error`, then `message`, then `Login failed (<status>)`. After success show the original success state, wait 400 ms, then `window.location.replace('/index.html')`. |

Native required-field validation, autocomplete attributes, normal login loading/error states, the Wialon button, callback loader/status/error/retry presentation and all original copy are preserved. Reset Password remains the source's inactive link; no reset workflow is added. `login-standalone.html` is outside this release.

Nonempty tokens are validated by the existing backend, because the original frontend establishes no token-format grammar. Missing or empty tokens show the original error without calling the token endpoint. Duplicate authentication submissions are locked while pending; callback effect replay shares a single exchange and cancels stale redirects.

## Presentation, session and confidentiality

Page-specific presentation frames follow the existing migration's React portal architecture. React owns the markup/events, and the original CSS is isolated from the starter reset. Portals target each frame's body directly to preserve its original full-viewport flex layout. The login stylesheet and callback stylesheet are copied verbatim beneath provenance markers. The original embedded login logo is extracted without changing its bytes; the background is copied at its original `/assets/login-bg-reference.jpg` URL. No fonts, palette, spacing, breakpoint, animation or responsive redesign is introduced.

The existing session provider is deliberately not mounted on these unauthenticated pages: the originals do not make a pre-login `/api/me` request. Full navigation after server-confirmed success reloads the existing authenticated destination and its session provider, avoiding a second client-side session cache. Cookie creation, flags, permissions and session security remain backend-owned.

No authentication source logs URLs, access tokens, passwords or error objects. Server/transport errors are rendered as React text and redact literal and URL-encoded submitted secrets. Invalid JSON produces a generic response error rather than displaying raw response bytes. Authentication fetches do not follow redirects; no credential forwarding through an API redirect is introduced. Top-level pages and their presentation documents set `no-referrer`. Original callback debug logging is intentionally not copied because it can disclose query tokens or error content.

## Configuration not established or changed

The backend source names `WIALON_OAUTH_CLIENT_ID`, `WIALON_OAUTH_REDIRECT_URI` and `WIALON_HOSTING_URL`; this task does not supply or verify their deployed values or the provider's registered callback allowlist. The frontend relies on the existing initiation endpoint to provide the correct URL. No values are guessed, hardcoded or written.

The deployment must already route the three same-origin authentication endpoints to the existing backend and return its session cookies appropriately. The existing opt-in staging rewrite allowlist excludes these authentication requests and remains unchanged. No backend, proxy, cookie configuration or OAuth registration is modified to make local tests appear integrated.

The original query-string callback fallback is retained. A direct production query-token request reaches the serving infrastructure before React runs; ensuring proxy/server access logs redact that query requires deployment-side configuration verification. Frontend referrer suppression and removal of application logging do not prove infrastructure log redaction. Tests inject synthetic callback locations into browser history before hydration, so generated token values never enter HTTP request URLs or development access logs.

Live credentials login, live Wialon authorization, provider callback registration, real session issuance and deployment routing remain unverified. This is an implemented and mock-validated frontend release, not a claim of full integration readiness.

## Files

Thirteen new files, all in `next-frontend/`; no preexisting source/shared component is intentionally modified:

- `src/app/login.html/page.tsx`
- `src/app/wialon-callback.html/page.tsx`
- `src/features/auth/auth-api.ts`
- `src/features/auth/AuthFrame.tsx`
- `src/features/auth/Login.tsx`
- `src/features/auth/WialonCallback.tsx`
- `public/observer-assets/auth/login-original.css`
- `public/observer-assets/auth/wialon-callback-original.css`
- `public/observer-assets/auth/login-logo.png` (unchanged original image bytes)
- `public/assets/login-bg-reference.jpg` (unchanged original image bytes)
- `tests/auth-contracts.test.mjs`
- `tests/auth.browser.cjs`
- `docs/authentication-migration.md`

All authored text/code files include `EDIT BY NADA`. Binary assets are preserved byte-for-byte and documented here rather than altered to insert text.

## Validation

- ESLint: `node node_modules/eslint/bin/eslint.js .`.
- TypeScript: `node node_modules/typescript/bin/tsc --noEmit --incremental false`.
- `node --test tests/auth-contracts.test.mjs`: all 10 tests passed. Coverage includes exact methods/paths/payloads, token extraction precedence/decoding, response/error handling, cookie modes, redaction, malformed destinations and byte-identical CSS/image assets.
- `node tests/auth.browser.cjs`: all 9 groups passed. Coverage includes native validation/reset-link behavior, pending states and duplicate submission, failure/retry, backend guidance, server-returned OAuth navigation, missing/invalid tokens, fragment/query callbacks, malformed/network failures, secret redaction, successful presentation/delay, replace-history behavior and mock HttpOnly session cookies read by the existing destination's session provider.
- 10 original-versus-React layout/style comparisons passed: both pages at 1440×1000, 768×900, 390×844, 360×740 and 844×600. Compared typography, backgrounds, card geometry/spacing, borders, shadows, controls and footer placement. No horizontal document overflow. Finite entrance animations are finished in both test documents before measurements. Original baseline scripts are stripped to avoid any original authentication or logging execution. This is sampled geometry/style comparison, not exhaustive pixel-equality certification.
- Browser evidence: `.next/diagnostics/auth-1794313779803/results.json` and sibling screenshots. All 34 API requests were intercepted and fulfilled/failed locally. The OAuth navigation destination is a synthetic `.invalid` host intercepted before network access. There were zero real authentication attempts, zero real OAuth requests, zero console secret leaks, zero request-URL/header secret leaks and zero runtime exceptions.
- Test inputs are randomly generated in memory, are not real credentials/tokens, and are never written to results or printed. Prior diagnostic runs, browser profiles and existing backups are retained.
- Final ESLint and TypeScript checks passed without warnings/errors. All 11 authored text files contain `EDIT BY NADA`.
- Before/after content hashes match for all 236 preexisting Git-listed files, including all 138 files outside `next-frontend/` and the existing SMS migration. Exactly the 13 files listed above were added. `routes/reports.js:427` remains `]; // EDIT BY NADA`.
- No Express/MySQL/Wialon service, scheduled job or live external authentication service was run. No Git staging, commits, pushes, resets, stashes or reverts occurred. The test-owned Next.js frontend preview was stopped after validation.
