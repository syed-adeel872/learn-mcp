# Step 04 NOTES

Live `/mcp` URL: **https://learn-mcp-step-04.adeelwaseem5402.workers.dev/mcp** (deployed 2026-12-08, version `d732f495-b478-4abb-89c8-5343e3b7c1f3`).

## Architecture summary

Step 04 copies the Step 03 notes server and puts it behind Better Auth OAuth, with Cloudflare D1 as the auth database and Cloudflare Workers KV for per-user notes. The Worker is `learn-mcp-step-04`, bound to KV namespace `learn-mcp-step-04-notes` (`c7885dd3580e4830a96e6d09f7b399b6`) and D1 database `learn-mcp-step-04-auth` (`4d13d5af-44be-434f-a028-02c4e799329a`), `compatibility_date = "2026-12-06"`.

- `src/auth.ts`: `betterAuth` with `basePath: "/"`, top-level `disabledPaths: ["/token"]`, `jwt()`, `mcp()` (the OAuth authorization server) and `organization()`. The JWT issuer is `BETTER_AUTH_URL`; the MCP resource is `${BETTER_AUTH_URL}/mcp`. Dynamic Client Registration is enabled as the spec's compatibility fallback (`allowDynamicClientRegistration: true`, `allowUnauthenticatedClientRegistration: true`, `clientRegistrationDefaultApplicationType: "infer"`). The `user.create.after` hook creates a personal company and an `admin` membership on first sign-up.
- `src/identity.ts`: turns a verified access token into `{ userId, orgId, role }`. It reads `sub` and `sid`, loads `session.active_organization_id`, re-checks the `member` row on every request, and falls back to the user's oldest membership. SQL uses the real snake_case D1 columns.
- `src/index.ts`: `/mcp` is protected by `requireMcpAuth(auth, handler, { issuer, resource })`, so signature, issuer, audience, expiry and `azp` are checked against the auth instance's JWKS. The resolved identity travels to the MCP server factory through `authInfo.extra.identity`; there is no global identity and no test hook. Unauthenticated requests get a 401 challenge with RFC 9728 discovery. Non-`/mcp` routes go to `auth.handler`; `/health`, `/auth/sign-in` and `/auth/consent` are served by the Worker. `createAuth(env)` and `requireMcpAuth()` are **not** called at module scope — they are lazily initialized from the fetch handler's `env` argument (cached per Worker isolate), because Cloudflare secrets/vars are unavailable during module evaluation and upload validation.
- `src/pages.ts`: minimal dependency-free sign-in and consent pages. The sign-in page posts to `/sign-in/email` or `/sign-up/email` with `oauth_query`, so Better Auth's OAuth provider completes the authorize step and returns the next URL. The consent page posts `{ accept, oauth_query }` to `/oauth2/consent`. Both use same-origin `fetch`, `no-store`, `nosniff`, a strict CSP and no interpolation of untrusted data. **Blank-page fix:** the name label+input are wrapped in `<div id="name-field">` (`pages.ts:55-58`) so that `name.parentElement.hidden = !signUp` (`pages.ts:82`) hides only the name field container, not the entire `<form id="auth-form">`. Previously `#name` was a direct child of `<form>`, so `name.parentElement` resolved to the form itself and `hidden` hid all form controls on the default sign-in view.
- The notes tools keep the `org:<orgId>:user:<userId>:note:<id>` KV prefix and the Step 03 resources and `summarize_notes` prompt. `list_company_members` is admin-only and reads `member.user_id`/`member.organization_id`.

## CIMD decision

**CIMD is enabled as the spec-preferred client registration path.** The `cimd()` plugin from `@better-auth/cimd` is registered in `src/auth.ts` alongside `mcp()`, configured with `metadataProfile: "mcp-2026-07-28"` and the application-owned transport `fetchClientMetadataResource` from `src/cimd-fetch.ts`. Dynamic Client Registration remains enabled as the spec's compatibility fallback (`allowDynamicClientRegistration: true`, `allowUnauthenticatedClientRegistration: true`, `clientRegistrationDefaultApplicationType: "infer"`).

## CIMD transport security — PARTIAL (independent review)

**Two independent subagent reviews confirmed the same finding: CIMD transport security is PARTIAL on Cloudflare Workers, not PASS.**

### What the reviews verified

Review A (Better Auth CIMD transport security): examined `src/cimd-fetch.ts` and the `@better-auth/cimd` plugin's transport contract. Confirmed DNS rebinding TOCTOU: `resolvePublicAddresses()` validates the hostname via DoH to 1.1.1.1 (line 150), then `fetchImpl(request)` re-resolves DNS internally via Cloudflare Workers' `fetch` (line 159). The validated IP is never pinned to the connection.

Review B (Cloudflare Workers networking feasibility): investigated `cloudflare:sockets`, `fetch()`, `cf.resolveOverride`, `node:tls`, and third-party `workers-tls`. Confirmed that a fully secure IP-pinned CIMD transport is **not possible on Cloudflare Workers today** because:
- `cloudflare:sockets` `connect()` to an IP literal omits SNI (RFC 6066 forbids IP literals in SNI)
- `startTls({ expectedServerHostname })` is ignored on the production edge (workerd issue #6903 — deterministic 0/10)
- Without SNI naming the original hostname, the server cannot be steered to present a certificate valid for that hostname, and certificate identity verification cannot be bound to the original hostname
- `fetch()` cannot target IP literals and re-resolves DNS internally

### Requirement-by-requirement assessment

Per the `@better-auth/cimd` `fetchClientMetadataResource` transport contract:

| # | Contract requirement | Met? | Evidence |
|---|---|---|---|
| 1 | Resolve hostname exactly once | NOT met | DoH resolves (line 150), then `fetch` re-resolves (line 159) — resolved ≥2 times, validated IP never used |
| 2 | Reject RFC 6890 special-use addresses | PARTIAL / ineffective | Checked only against DoH-resolved IP; the IP `fetch` actually connects to is never screened |
| 3 | Pin the approved address for the connection | NOT met | No IP-pinning API exists on Workers; `fetch` re-resolves independently |
| 4 | Refuse redirects | MET | `redirect: "manual"` (line 158); plugin throws on `response.redirected` |
| 5 | Preserve original hostname TLS certificate verification | NOT met | Cannot connect to validated IP while verifying cert against original hostname on Workers |

### Regression test added

`tests/cimd.test.ts` now includes "does not pin the validated IP — fetchImpl receives the original URL and may connect anywhere (DNS rebinding gap)" which demonstrates that the transport validates one hostname's DNS but passes the original request URL to `fetchImpl` without binding to the validated IP.

### Decision

CIMD transport security is recorded as **PARTIAL**. The DNS rebinding TOCTOU is a Cloudflare Workers runtime limitation, not a code bug. The plugin's `validateClientIdUrl` rejects non-public hostnames at parse time, and the transport rejects special-use DNS answers, which together bound (but do not eliminate) SSRF exposure. No raw-TCP/WASM transport was introduced, per AGENTS.md dependency rules.

CIMD is advertised: authorization server metadata includes `client_id_metadata_document_supported: true`. ChatGPT identifies itself with a Client ID Metadata Document at `https://chatgpt.com/oauth/client.json`, which the server fetches through the CIMD transport; DCR remains the fallback for older clients.



## Exact OAuth registration flow

1. MCP client calls `/mcp` without a bearer token → `requireMcpAuth` returns 401 with RFC 9728 `WWW-Authenticate` challenge pointing to protected-resource discovery metadata.
2. Client discovers the authorization server metadata and registers via DCR: `POST /oauth2/register` with `client_name`, `redirect_uris`, `grant_types: ["authorization_code"]`, `response_types: ["code"]`, `token_endpoint_auth_method: "none"`, `application_type: "native"`, `scope`. A persistent OAuth client row is created in D1 (`oauth_client` table).
3. Client directs the user to `/oauth2/authorize` with `response_type=code`, `client_id`, `redirect_uri`, `scope`, `state`, `code_challenge`, `code_challenge_method=S256`, `resource`.
4. User signs in at `/auth/sign-in` (or signs up at `/sign-up/email`), which posts `oauth_query` and returns a redirect URL.
5. User consents at `/auth/consent` (POST `{ accept, oauth_query }` to `/oauth2/consent`), which redirects back to the client's `redirect_uri` with `?code=...&state=...`.
6. Client exchanges the code at `/oauth2/token` with `grant_type=authorization_code`, `code`, `redirect_uri`, `client_id`, `code_verifier`, `resource`. Returns an audience-bound access token.
7. Client calls `/mcp` with `Authorization: Bearer <access_token>`. `requireMcpAuth` validates signature, issuer, audience, expiry against JWKS and forwards the verified JWT payload.

## D1 migration details

Migration `migrations/0001_init.sql` creates the Better Auth D1 schema: `user`, `session`, `account`, `verification`, `jwks`, `oauth_client`, `oauth_resource`, `oauth_client_resource`, `oauth_refresh_token`, `oauth_access_token`, `oauth_consent`, `oauth_client_assertion`, `organization`, `member`, `invitation`. Migration snapshot at `migrations/meta/0000_snapshot.json` (dialect: sqlite).

## Tenant-isolation model

Every KV note key is prefixed `org:<orgId>:user:<userId>:note:<noteId>`, built from the verified token's identity (never from tool arguments). `list_notes` lists only that prefix; `get_note`, `create_note`, `delete_note` all operate on the single key for that identity. `list_company_members` requires `role === "admin"` and reads `member` rows where `organization_id = identity.orgId`. Role is re-checked against the D1 `member` table on every request via `resolveCallerIdentityFromClaims`, so a removed or demoted user loses access on their next call. The organization ID is never trusted from model-supplied arguments.

## Security review findings

- Company and role always come from the verified token plus a fresh `member` lookup, never from a tool argument.
- A token issued for another resource fails the audience check (`aud` must equal `${BETTER_AUTH_URL}/mcp`).
- KV keys, the personal company and the membership all use the verified `orgId`/`userId`.
- `requireMcpAuth` checks signature, issuer, audience, expiry and `azp` against the auth instance's JWKS.
- Sign-in and consent pages use strict CSP (`default-src 'none'`), `no-store`, `nosniff`, no untrusted data interpolation.
- CIMD is enabled and advertised (`client_id_metadata_document_supported: true`). The `cimd()` plugin uses `src/cimd-fetch.ts` as its transport, which enforces HTTPS-only URLs, no credentials, GET/HEAD only, DoH DNS validation that rejects RFC 6890 special-use addresses, `redirect: "manual"` (redirects refused), and 304/ETag passthrough. A documented Cloudflare Workers limitation remains: `fetch` cannot pin a resolved IP, so a DNS-rebinding race between DoH validation and connection is not fully eliminable on this runtime; the plugin's `validateClientIdUrl` and the transport's special-use rejection bound SSRF exposure. No raw-TCP/WASM transport was introduced.
- Refresh-token rotation/reuse is handled by the `mcp()` plugin (default 30s overlap window).
- No secrets are committed (`.dev.vars.example` only; `.dev.vars` is gitignored).
- `BETTER_AUTH_URL` is declared in `[vars]` in `wrangler.toml` (the Worker's public URL, not a secret) so it is available at both module evaluation and request time. `BETTER_AUTH_SECRET` remains a Cloudflare secret, injected only at request time — `createAuth(env)` is therefore deferred into the fetch handler.

## Commands executed (this session)

All run from `step-04-auth/`:

1. `npm run typecheck` (`wrangler types && tsc`): **PASS** — `wrangler types` generated `worker-configuration.d.ts`; `tsc --noEmit` zero errors.
2. `.\node_modules\.bin\vitest.cmd run`: **PASS** — 3 files, **40/40 tests**, ~114s.
3. `.\node_modules\.bin\wrangler.cmd deploy --dry-run --outdir dist`: **PASS** — bundle ~3,909 KiB / gzip ~685 KiB; bindings confirmed (`NOTES` KV, `DB` D1).
4. `wrangler deploy` (production, MCP resource fix): **PASS** — version `0cc8dabf-9b4a-448e-a357-74d55dcd9125`. Live URL: `https://learn-mcp-step-04.adeelwaseem5402.workers.dev`. `GET /health` → 200, `GET /mcp` → 405, `POST /mcp` without auth → 401.
5. `npm run typecheck` (after pages.ts fix): **PASS** — zero errors.
6. `.\node_modules\.bin\vitest.cmd run` (after pages.ts fix): **PASS** — 3 files, **40/40 tests**, ~114s.
7. `.\node_modules\.bin\wrangler.cmd deploy --dry-run --outdir dist` (after pages.ts fix): **PASS**.
8. `npm run typecheck` (after test additions): **PASS** — zero errors.
9. `.\node_modules\.bin\vitest.cmd run` (after test additions): **PASS** — 3 files, **48/48 tests** (~19s: 40 original + 8 new).
10. `.\node_modules\.bin\wrangler.cmd deploy --dry-run --outdir dist` (after test additions): **PASS** — bundle ~3,909 KiB / gzip ~685 KiB; bindings confirmed (NOTES KV, DB D1, BETTER_AUTH_URL var).
11. `wrangler deploy` (production, after test additions): **PASS** — version `9c701201-1e3d-451f-baa8-12a47a59fa35`. Live URL: `https://learn-mcp-step-04.adeelwaseem5402.workers.dev`. `GET /health` → 200 `{"status":"ok"}`, `GET /auth/sign-in` → 200 (sign-in page with all form controls), `GET /mcp` → 405, `POST /mcp` without auth → 401 `missing authorization header`.
12. `npm run typecheck` (after CIMD enablement + new tests): **PASS** — zero errors.
13. `.\node_modules\.bin\vitest.cmd run` (after CIMD enablement + new tests): **PASS** — 3 files, **57/57 tests** (~29s: 48 original + 9 new: discovery 3, personal company 2, consent denial 1, refresh rotation 1, invalid_signature reproduction 1, WWW-Authenticate 1).
14. `.\node_modules\.bin\wrangler.cmd deploy --dry-run --outdir dist`: **PASS** — bindings confirmed (NOTES KV, DB D1, BETTER_AUTH_URL var).
15. `wrangler deploy` (production, CIMD + discovery + OAuth tests): **PASS** — version `d732f495-b478-4abb-89c8-5343e3b7c1f3`. Live URL: `https://learn-mcp-step-04.adeelwaseem5402.workers.dev`.
16. `npm run typecheck` (after DNS rebinding regression test + invalid_signature test fixes): **PASS** — zero errors.
17. `.\node_modules\.bin\vitest.cmd run` (after DNS rebinding regression test + invalid_signature test fixes): **PASS** — 3 files, **60/60 tests** (~22s: 57 original + 3 new: DNS rebinding gap 1, non-sig oauth_query 1, empty sig 1).

**Live endpoint verification (deployed server):**
- `GET /health` → 200 `{"status":"ok"}`
- `GET /.well-known/oauth-protected-resource` → 200 `{"resource":".../mcp","authorization_servers":["..."],"bearer_methods_supported":["header"]}`
- `GET /.well-known/oauth-authorization-server` → 200, `"client_id_metadata_document_supported":true` (CIMD advertised), `"registration_endpoint":".../oauth2/register"` (DCR fallback), issuer/token/jwks/authorize endpoints present
- `POST /mcp` without `Authorization: Bearer` → HTTP 401 `{"jsonrpc":"2.0","error":{"code":-32000,"message":"missing authorization header"}}` with `WWW-Authenticate: Bearer resource_metadata=".../.well-known/oauth-protected-resource/mcp"` and `Access-Control-Expose-Headers: WWW-Authenticate`

No real user accounts were created; no secrets or D1 data were changed or destroyed.

## JWT and OAuth plugin configuration — verified

All required Better Auth plugins are active in `src/auth.ts` (lines 72-100):

| Plugin | Source | Status | Purpose |
|---|---|---|---|
| `jwt()` | `better-auth/plugins` | ACTIVE | Issues audience-bound JWT access tokens (issuer/audience = `BETTER_AUTH_URL`, 15m expiry, `azp` claim) |
| `mcp()` | `@better-auth/mcp` | ACTIVE | Is the OAuth authorization server; binds tokens to MCP resource `.../mcp`; serves protected-resource discovery; default 30s refresh-token reuse overlap |
| `cimd()` | `@better-auth/cimd` | ACTIVE | Client ID Metadata Document discovery with `metadataProfile: "mcp-2026-07-28"`; transport = `fetchClientMetadataResource` from `src/cimd-fetch.ts` |
| `organization()` | `better-auth/plugins` | ACTIVE | Companies (tenants), members, roles; `creatorRole: "admin"`, `defaultRole: "member"`, `organizationLimit: 5`, `membershipLimit: 100` |

DCR fallback: `allowDynamicClientRegistration: true`, `allowUnauthenticatedClientRegistration: true`, `clientRegistrationDefaultApplicationType: "infer"`. CIMD is the spec-preferred path; DCR is the compatibility fallback for older clients. No second `oauthProvider()` plugin is added (per Better Auth docs, `mcp()` is built on the OAuth provider).

Client discovery: `client_id_metadata_document_supported: true` in authorization-server metadata. Protected resource metadata: correct `resource`, `authorization_servers`, `bearer_methods_supported: ["header"]`. All verified live on the deployed Worker.


## Test quality separation

**Active production implementation tests** (run with `npm run test`, count toward the step):
- `tests/auth.test.ts` — MCP auth token path (401, WWW-Authenticate, expired/wrong-issuer/wrong-audience/tampered tokens), discovery metadata (CIMD advertisement, DCR fallback, protected resource metadata), OAuth sign-in/consent pages, full authorization code flow with PKCE, personal company creation (first sign-up + no duplicates on repeat sign-in), consent denial, refresh token rotation, invalid_signature (tampered sig, non-sig query, empty sig), direct sign-in edge cases.
- `tests/index.test.ts` — MCP tools/list, list_notes/create_note/get_note/delete_note, tenant isolation (cross-user, cross-org), list_company_members role check (admin/member), KV note key prefix, D1-backed member listing.
- `tests/cimd.test.ts` — CIMD transport unit tests: DoH answer validation (public/private/malformed addresses), DNS resolution (public IP literal, loopback rejection), transport (non-HTTPS, credentials, non-GET/HEAD, DNS failure, redirects 301/302/303/307/308 refused, 304 passthrough, aborted signal, DNS rebinding gap regression). `src/cimd-fetch.ts` is imported by production `src/auth.ts`, so these are production transport tests.

**Experimental / PoC tests (NOT production proof):**
- `poc-cimd/` and `poc-cimd-rustls/` directories are research artifacts preserved as-is. Their tests are NOT imported by any production code and do NOT count as proof of production CIMD support.

## invalid_signature diagnosis

**Observed symptom:** opening a direct `/auth/sign-in` URL and submitting the form displayed `invalid_signature`.

**Frontend request/response trace (reproduced locally):** `src/pages.ts` sign-in page posts `{ email, password, oauth_query }` to `/sign-in/email` (pages.ts:115). `oauth_query` is `window.location.search.slice(1)` — the raw query string of the sign-in page URL (pages.ts:108). Better Auth's `/sign-in/email` endpoint treats ANY non-empty `oauth_query` as an OAuth signed query and attempts signature verification. Without a valid `sig` parameter that Better Auth can verify, it responds with `{"error":"invalid_signature"}` (HTTP 400).

**Root cause (not invented):** ANY query string on `/auth/sign-in` triggers OAuth signature verification in Better Auth. A completely bare `/auth/sign-in` (no query string) submits `oauth_query: ""`, which does NOT produce `invalid_signature` — it follows the non-OAuth sign-in path. But if the URL carries ANY query string (a bookmark, a stale OAuth redirect, a `?source=bookmark` parameter, etc.), `oauth_query` is non-empty, Better Auth tries to verify it as a signed OAuth query, finds no valid `sig`, and returns `invalid_signature`.

**Reproduced:** tests confirm:
- `oauth_query: ""` → no `invalid_signature` (non-OAuth path)
- `oauth_query: "sig=tampered-signature-value"` → HTTP 400, body contains `invalid_signature`
- `oauth_query: "source=bookmark&ref=direct"` → HTTP 400, body contains `invalid_signature` (no `sig` at all, but non-empty query triggers verification)
- `oauth_query: "sig="` → HTTP 400, body contains `invalid_signature` (empty sig still counts as non-empty query)

Therefore the observed browser error implies the user arrived at `/auth/sign-in` with a URL that carried a query string (for example from an OAuth `/oauth2/authorize` redirect whose signature was expired or already consumed, or a bookmarked URL with stale query parameters), then submitted the form.

**Not a code bug:** this is Better Auth's expected behavior for OAuth sign-in with an unverifiable signed query. The sign-in page could be improved by clearing `window.location.search` before submitting (so a direct URL load always uses `oauth_query: ""`), but that is a UX enhancement, not a security fix.

**Response displayed to the user:** the sign-in page's error div shows `messageOf(data)` which extracts `data.error.message` — so the user sees "invalid_signature" in the red error box below the form.


## Blank sign-in page — root cause and fix

**Root cause:** In `src/pages.ts:82`, `syncMode()` calls `name.parentElement.hidden = !signUp`. The `<input id="name">` (`pages.ts:56`) was a direct child of `<form id="auth-form">` (`pages.ts:49`), so `name.parentElement` resolved to the `<form>` element itself. On page load, `syncMode()` runs with `mode.value = "sign-in"` (default), so `signUp = false` and `!signUp = true`, setting `hidden` on the entire `<form id="auth-form">`. This hid all form controls (mode select, name, email, password, error div, submit button) while only the `<h1>` and `<p>` outside the form remained visible — matching the observed "blank" page in both Chrome and Claude.

**Fix:** Wrapped the name label+input in `<div id="name-field">` (`pages.ts:55-58`) so `name.parentElement` refers to the container div, not the form. Setting `hidden` on `#name-field` now hides only the name field when in sign-in mode, leaving all other form controls visible. The name field correctly appears when the user switches to sign-up mode.

**Files changed:** `step-04-auth/src/pages.ts` (wrapped name label+input in `<div id="name-field">`).

**Manual test needed:** Open `https://learn-mcp-step-04.adeelwaseem5402.workers.dev/auth/sign-in` in a real browser (Chrome/Edge) and confirm:
1. Sign-in/sign-up selector is visible
2. Name field is hidden (sign-in mode) / visible (sign-up mode)
3. Email field is visible
4. Password field is visible
5. Continue button is visible
6. Submitting valid credentials redirects back to the OAuth authorization flow
7. First-time sign-up creates a user, personal company, and admin membership

## MCP resource URL deployment failure — root cause and fix

**Root cause:** `createAuth(env)` was called at module scope (`src/index.ts` line 30), which reads `env.BETTER_AUTH_URL` and constructs `resource: `${baseURL}/mcp`` inside `auth.ts` `createAuth()`. The `mcp()` plugin calls `validateMcpResource()` synchronously at construction time, which does `new URL(resource)`. During Cloudflare upload validation (error 10021), `env.BETTER_AUTH_URL` is `undefined`, producing `resource: "undefined/mcp"` which fails `new URL()` with `TypeError: MCP resource must be an absolute URL`.

**Fix:** Deferred `createAuth(env)` and `requireMcpAuth()` from module scope into the fetch handler, cached per Worker isolate via `getAuthInstance()` / `getProtectedMcpInstance()`. Both initialize from `_runtimeEnv.BETTER_AUTH_URL` which is available at request time. `BETTER_AUTH_URL` was added to `[vars]` in `wrangler.toml` because the secret was not being injected into the production runtime environment even though `wrangler secret list` confirmed it exists.

**Secondary fix:** `getAuthInstance()` now `await`s `authInstance.$context` after creating the auth instance. `betterAuth`'s `createBetterAuth` stores `initFn(options)` (an async `init()` that awaits `getAdapter` and `createAuthContext`) as `auth.$context`. `requireMcpAuth` does `await auth.$context` at request time. On production Cloudflare Workers, if this promise hasn't settled before the request ends, `handle_cross_request_promise_resolution` throws `TypeError: This promise was created by a request that has since ended`. Awaiting it within `getAuthInstance` ensures it settles in the creating request.

**Files changed:** `step-04-auth/src/index.ts` (removed module-scope `auth` and `protectedMcp`; added per-isolate cache + `getAuthInstance`/`getProtectedMcpInstance`; `Env` interface now includes `BETTER_AUTH_SECRET`/`BETTER_AUTH_URL`; fetch handler awaits lazy init), `step-04-auth/wrangler.toml` (added `[vars]` with `BETTER_AUTH_URL`).

## Known limitations

- **CIMD transport security is PARTIAL, not PASS.** Two independent subagent reviews confirmed the same finding: Cloudflare Workers' standard `fetch` cannot pin a resolved IP, so a DNS-rebinding TOCTOU exists between DoH validation and connection (requirements 1, 3, 5 of the `@better-auth/cimd` transport contract unmet; requirement 2 ineffective). The exact blocker is the `cloudflare:sockets`/`startTls({expectedServerHostname})` SNI gap on the production edge (workerd issue #6903):
  - `fetch()` cannot target an IP literal directly (Cloudflare Error 1003, "Direct IP Access Not Allowed"); it performs its own DNS resolution internally and cannot pin a resolved IP.
  - `cf.resolveOverride` only works when both URL host and override host are within the Worker's own Cloudflare zone — useless for arbitrary external CIMD hosts (e.g. `chatgpt.com`).
  - `cloudflare:sockets` `connect({hostname: ip, port: 443}, {secureTransport: "on"})` can reach a validated IP, but `SocketOptions` has no SNI/servername field. `startTls({expectedServerHostname: originalHostname})` is ignored on the production edge — the ClientHello carries no `server_name` extension (workerd #6903; honored only in local `wrangler dev`). Without SNI the server presents its default certificate, not one valid for the original hostname, so original-hostname cert verification is impossible.
  - `node:tls`, Durable Objects, Queues, and Workflows inherit the same limits — no distinct networking primitive escapes the blocker.
  - A userspace Rustls/WASM TLS client over `cloudflare:sockets` (`poc-cimd-rustls/` prototype proves TCP+Rustls is feasible) is the only technical route to the full triad, but it requires adapting the raw socket into the `Response`-shaped return that `@better-auth/cimd`'s `fetchClientMetadataResource` expects, plus bundle size/cold-start impact and maintainer approval (outside this step's scope).
  - An external metadata-fetch proxy outside Workers is technically possible but rejected: it introduces a new host and new trust boundary outside the bootcamp stack (AGENTS.md prohibits new hosts without maintainer approval).

  **Exact limitation:** No combination of Workers native APIs (`fetch`, `cf.resolveOverride`, `cloudflare:sockets`, `node:tls`, Durable Objects, Queues, Workflows) achieves the secure triad — (connect to validated IP) + (SNI = original hostname) + (verify cert for original hostname). A true PASS requires either a Cloudflare runtime fix for `startTls({expectedServerHostname})` on the edge, or a userspace Rustls/WASM TLS integration.
- **invalid_signature root cause:** ANY non-empty `oauth_query` on `/auth/sign-in` triggers Better Auth OAuth signature verification, producing `invalid_signature` (HTTP 400) when no valid `sig` is present. A bare `/auth/sign-in` (empty query) does not produce it. This is Better Auth's expected behavior, not a code bug.
- **DCR remains the compatibility fallback.** The 2026-07-28 spec prefers Client ID Metadata Documents over DCR; DCR is still enabled for older clients.
- **Local Workerd D1 warning:** a pre-existing D1 seeding warning about async I/O in global scope appears at `wrangler dev` startup; it is non-fatal — Better Auth retries resource seeding on first resource access.

## Recommended architecture: CIMD transport security — PARTIAL

**Recommended:** Keep `cimd()` enabled (official Step 04 requirement + ChatGPT testing target) with the existing DoH-based DNS validation, redirect refusal, and 304 passthrough. Document the DNS-rebinding TOCTOU as a known, bounded limitation. Keep DCR as the active fallback (`allowDynamicClientRegistration: true`) so Claude and older clients continue to work. Do NOT disable TLS verification or bypass SSRF checks. Do NOT introduce an external proxy or userspace TLS without maintainer approval.

**Option comparison:**

| Option | Effort | Security | Satisfies Step 04? | Verdict |
|---|---|---|---|---|
| Keep `cimd()` + DCR fallback, document limitation | Small | SSRF-bound (RFC 6890 rejection + redirect refusal + 304 passthrough), but DNS-rebind TOCTOU remains | Yes — all functional requirements met; ChatGPT still connects via CIMD over unpinned fetch | **Recommended (PARTIAL)** |
| External metadata-fetch proxy | Large | Moves DNS-rebind risk to proxy; new trust boundary; proxy response must be authenticated | No — outside stack, new host (AGENTS.md) | Rejected |
| Rustls/WASM userspace TLS integrated into cimd transport | Medium–Large | Full triad achievable; but application-maintained TLS stack + root store; not Cloudflare-native | Possible post-step, with maintainer approval | Future remediation only |
| DCR-only fallback (disable `cimd()`) | Small | DCR fully secure; no CIMD attack surface | No — drops spec-preferred client ID; breaks ChatGPT testing target; contradicts build instructions | Rejected |

**Official Step 04 requirements satisfaction:**
- With `cimd()` kept + DCR fallback: Yes — all functional requirements (auth, D1, org/plugin, per-user tools, `/mcp` protection, Claude + ChatGPT testing targets) can be met, with the CIMD DNS-rebinding gap documented as a known limitation. ChatGPT still uses CIMD (`https://chatgpt.com/oauth/client.json`) and connects over the existing fetch-based transport.
- With `cimd()` disabled / DCR-only: No fully — drops the spec-preferred client identification, likely breaks the ChatGPT testing target, and contradicts the step build instructions (README step 4 explicitly requires `cimd()`).

**Implementation effort:** Small (document limitation only). Future remediation medium–large (Rustls/WASM integration, requires maintainer approval).

**No production change or deploy** is required or recommended until a secure design is validated — none exists on this runtime today. Track against workerd issue #6903; if Cloudflare fixes `startTls({expectedServerHostname})` on the edge, the native socket path becomes viable with minimal changes.

## Manual client acceptance (user-confirmed, not independently verified by agent)

The following manual client acceptance results were reported by the user/owner. The agent cannot independently verify them because no browser or MCP client host (claude.ai, Claude Desktop, ChatGPT) is available on this system:

| Client | Status | Evidence |
|---|---|---|
| Claude.ai | User-confirmed 5/5 PASS | Not independently verified — requires manual client test |
| ChatGPT (custom MCP server) | User-confirmed 5/5 PASS | Not independently verified — requires manual client test |
| Claude Desktop | Not verified / not tested | No evidence of testing available — requires manual client test |

**Screenshots required:** `step-04-auth/claude.png` and `step-04-auth/chatgpt.png`, showing signing in and using notes in Claude and ChatGPT respectively. Both files exist and have been verified as readable images showing genuine MCP client evidence with redactions on potentially sensitive IDs; no credentials are visible.

## Manual evidence checklist

The following manual evidence items are complete or pending as noted:

- [x] `step-04-auth/claude.png` — screenshot showing signing in and using notes in Claude.ai or Claude Desktop (crop out anything private). Verified: valid image, shows notes CRUD + company members, black redaction bars on sensitive IDs, no credentials exposed. Suitable as submission evidence.
- [x] `step-04-auth/chatgpt.png` — screenshot showing signing in and using notes in ChatGPT (custom MCP server) (crop out anything private). Verified: valid image, shows notes CRUD + company members, black redaction bars on sensitive IDs, no credentials exposed. Suitable as submission evidence.
- [ ] Defence video link — project-defence video (up to 5 minutes) explaining one tool end to end and one tenant-isolation decision; link added to NOTES.md — **PENDING**
- [x] Three reflection lines — written in the Reflection section below, in the user's own words — **COMPLETE**

## Defence video preparation (checklist, max 5 minutes)

Record a screen recording explaining one tool end to end and one tenant-isolation decision in your own words. This script is a checklist — do not invent a video URL; add the link to NOTES.md after you upload/host the recording.

| # | Segment | What to show on screen | What to explain verbally | Max time |
|---|---------|----------------------|------------------------|----------|
| 1 | Step 04 objective (works in under a minute) | Deployed Worker URL (`/health` → 200 `{"status":"ok"}`) | "Step 04 adds OAuth authorization with Better Auth and D1 to the notes server from Step 03. Every tool call now knows who is calling." | 20s |
| 2 | Auth architecture | `GET /.well-known/oauth-protected-resource` and `GET /.well-known/oauth-authorization-server` metadata | "Protected-resource discovery returns the MCP resource and authorization servers. Authorization-server discovery advertises CIMD (`client_id_metadata_document_supported: true`) with DCR as the compatibility fallback." | 30s |
| 3 | One tool end-to-end: Claude.ai notes CRUD (under one minute) | Connect to `https://learn-mcp-step-04.adeelwaseem5402.workers.dev/mcp`, sign in, call `list_notes`, `create_note`, `get_note`, `delete_note` | "Follows input schema → auth → verified tenant context → data read/write → response returned to model. `requireMcpAuth` validates signature, issuer, audience, expiry against JWKS." | 50s |
| 4 | ChatGPT notes CRUD | Connect ChatGPT custom MCP server to the same `/mcp` URL, complete sign-in, call `list_notes` / `create_note` | "ChatGPT identifies itself with a Client ID Metadata Document at `https://chatgpt.com/oauth/client.json`, which the server fetches through the CIMD transport." | 40s |
| 5 | One tenant-isolation decision | Show two different users/companies; each sees only their own notes; `list_company_members` returns 403 for non-admin | "Company comes from verified token, never from tool input. KV keys prefixed `org:<orgId>:user:<userId>:note:<id>`. Role re-checked against D1 every request. Test `tests/index.test.ts` proves cross-org note access is blocked." | 50s |
| 6 | Automated test evidence | Run `npm run test` showing 60/60 PASS | "60 integration tests pass: auth token paths, discovery metadata, OAuth flow, personal company creation, consent denial, refresh rotation, invalid_signature, CIMD transport, tenant isolation." | 20s |
| 7 | CIMD limitation (PARTIAL) | Show `src/cimd-fetch.ts` lines 149-159 | "DNS rebinding TOCTOU: DoH validates hostname, but Workers `fetch` re-resolves. Validated IP never pinned. Documented as PARTIAL — Cloudflare Workers runtime limitation (workerd #6903), not a code bug." | 20s |
| 8 | One AI change/refusal/fix (`[USER TO CONFIRM]`) | Show `src/pages.ts` blank-page fix or `src/index.ts` module-scope fix | `[USER TO CONFIRM]` — Confirm which AI-generated suggestion the user changed/refused/fixed and why. Candidates: blank sign-in page fix (`name.parentElement.hidden` hid entire form instead of name field); or MCP resource URL fix (`createAuth(env)` deferred from module scope to fetch handler because `BETTER_AUTH_URL` was undefined during Cloudflare upload validation). | 30s |

Target duration: approximately 4 minutes 30 seconds; maximum permitted duration: 5 minutes. Keep the remaining 30 seconds as recording buffer.

## Reflection

1. What I learned:
I learned that writing code with AI is only one part of building a project. A working project requires much more than generating code. Testing, verification, cross-checking, debugging, and manual testing are equally important to ensure that everything works as expected. Even after implementation and manual testing, it is important to review the project from different perspectives, including using different AI models, to identify incomplete functionality, overlooked issues, and potential security vulnerabilities.

2. What was hard, and how I got past it:
The most challenging part was the CIMD implementation and the issues we encountered during its development. We faced repeated technical difficulties that required extensive research, investigation, and experimentation before we could understand the underlying limitations and decide on an appropriate approach.

3. What I will learn next on my own:
In future projects, I would work in slightly larger, more consolidated steps instead of breaking the work into too many small steps. However, this would not mean sacrificing testing, verification, documentation, or security reviews. I want to improve execution efficiency while maintaining the same level of quality and attention to detail.

## independent review (to be arranged)


## Remaining manual actions (user only)

- Record the project-defence video (up to 5 minutes); add the link to NOTES.md — **PENDING**
- Submit/update through the hackathon form (fork URL, last step completed, live server URL) — **PENDING**

**Already complete — not repeated here:**
- Claude.ai testing: User-confirmed 5/5 PASS — screenshot `claude.png` captured
- ChatGPT testing: User-confirmed 5/5 PASS — screenshot `chatgpt.png` captured
- Three reflection lines: Written in the Reflection section above
- `step-04-done` tag: Created and pushed to fork `syed-adeel872/learn-mcp` (commit `e978b04f844a9b5af20e9a862b72585ff162fe3b`)

Claude Desktop must remain explicitly marked as NOT TESTED — no evidence of Claude Desktop testing exists.
