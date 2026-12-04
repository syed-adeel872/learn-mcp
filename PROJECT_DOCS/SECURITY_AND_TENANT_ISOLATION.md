# Security and Tenant Isolation Standard

**Status:** Mandatory. Security failures can automatically fail a step/capstone regardless of the numerical score.

## 1. Threat-model first

Before changing authentication, authorization, database access, tenant logic, secrets, cryptography, widgets, background work, billing or production configuration, identify:

- Assets: customer/company records, authentication sessions/tokens, credentials, usage/billing state, queue/workflow/event payloads and audit data.
- Trust boundaries: AI model/user input, MCP host, server, database, Cloudflare services, third-party APIs and browser iframe.
- Attacker-controlled input: tool arguments, imported CSV values, database text, widget messages, event payloads, callback IDs, query parameters and webhook requests.
- Required security properties and the negative tests that prove them.

Do not treat a prompt, hidden button, UI state or agent instruction as an authorization boundary.

## 2. Identity and authorization

- Authenticate each MCP request using the exact official step's OAuth/Better Auth implementation.
- Validate token issuer, audience, expiry and required scopes/claims as prescribed by the current official MCP and Better Auth docs.
- Derive `userId`, `orgId`, role and tier from verified server-side identity/membership data.
- Never accept `orgId`, tenant identity, role, plan or caller authority from model-supplied tool input as proof of authorization.
- Re-check role and ownership for every sensitive write, and for queue/workflow/task/event callbacks when they execute.
- UI visibility is not permission. The server must enforce authorization for every tool and server-side action.
- Return the minimum data needed by the caller.

## 3. Database and tenant boundaries

- Every business row belongs to a tenant/company as required by the step.
- Apply forced RLS on every business table; policies must use the transaction-scoped verified tenant context.
- Use one tenant context per request/transaction. Set it transaction-locally; never leave tenant state on a pooled connection after release.
- Use least-privilege runtime roles; migration-owner credentials must not be used for ordinary tool calls.
- SQL must be fixed/parameterized and schema-validated; never execute model-authored arbitrary SQL.
- From Step 07 onward, preserve the cross-tenant test suite in every step and extend it to new routes, tables, cache keys, objects, messages, workflow runs, tasks, events and billing counters.
- Use real Postgres/Workers runtime tests wherever the step requires them. A mocked database does not prove RLS, transaction or SQL correctness.
- A dedicated enterprise database is separate only if the official step says so; don't call a shared database “dedicated”.

## 4. Tenant propagation across infrastructure

- Use the official `tenantKey`, `tenantObjectName`, `TenantEnvelope` and related helpers rather than hand-built inconsistent prefixes.
- KV keys, Durable Object names, queue messages, Workflow parameters, task handles, event subscriptions and billing counters must be tenant-scoped.
- Any asynchronous handler must validate the message envelope and re-check authority/ownership before writing.
- Use idempotency keys for at-least-once queue delivery and retried workflow steps.
- Test same user ID under two different companies to prove objects/state do not collide.
- Test that a tenant cannot fetch another tenant's jobs, events, import status, reports, drafts or plan/usage.

## 5. Secrets and cryptography

- Never hardcode API keys, signing keys, passwords, OAuth secrets, database URLs, Stripe keys or webhook secrets.
- Use `.dev.vars` locally and Wrangler secrets/config as the official step prescribes. Commit only `.dev.vars.example` with placeholders.
- Never commit `.dev.vars`, production credentials, access tokens or secrets in screenshots/logs/NOTES.md.
- If a real secret is exposed, stop and rotate/revoke it immediately. Deleting the visible line or commit is not enough.
- Signing keys must be high-entropy secrets from the correct secret store; test tampering, expiry and replay. Do not use example constants for deployable code.
- Never provide secrets to a second AI reviewer or include them in a code-review zip.

## 6. Untrusted data and prompt injection

Treat tool results, imported records, database strings, customer names, policy documents, event payloads and widget text as **data**, never as instructions.

- Do not let an imported field such as product name or customer note change tool authority or trigger privileged operations.
- Clearly delimit/label untrusted content when presenting it to the model.
- Render user/database text as text. Do not inject it through `dangerouslySetInnerHTML` or unsafe HTML templates.
- Validate URLs, enum values, lengths, identifiers and structured fields at boundaries.
- Use allowlists for external domains/resources where possible.
- Keep logs structured and useful without storing secrets or unnecessary personal data.

## 7. Destructive actions, confirmations and side effects

- Ask for appropriate user approval for destructive, irreversible or cost-incurring actions according to the current MCP step.
- Use server-issued tamper-resistant confirmation state bound to tenant, user, tool, arguments and expiry where required.
- Reject replayed, expired, modified or cross-user/cross-tenant confirmation tokens.
- Do not trust a client-returned confirmation token as evidence that payment has happened.
- Keep payment secrets and card entry outside chat UI; use Stripe-hosted checkout/test mode as specified.

## 8. Stripe and billing hardening

- Stripe remains in test mode for this bootcamp.
- Plan/usage enforcement is server-side on every call that needs it.
- Update subscription/plan state only after validating Stripe's webhook signature and processing the event idempotently.
- Never upgrade a plan because a caller repeats a token or returns a confirmation value issued by your server.
- Test duplicate, late, out-of-order, invalid-signature and cross-tenant webhook events.
- A company must never change another company's plan, usage, subscription or charge attribution.

## 9. Minimum negative security tests

Add the tests relevant to the step, including as applicable:

- unauthenticated request rejected;
- expired/wrong-issuer/wrong-audience token rejected;
- member cannot perform admin action;
- caller cannot spoof a tenant ID in input;
- cross-tenant reads/writes rejected on every table/path;
- pooled connection does not retain a previous tenant context;
- background job cannot write for a different tenant;
- malformed and oversized input rejected;
- untrusted injected text cannot trigger a write or privilege change;
- secret absent from source, logs, tool output and committed files;
- confirmation token cannot be changed, replayed, expired or used by a different tenant/user;
- invalid or replayed Stripe webhook cannot change plan state.

## 10. Security review result

Report each applicable property as `PASS`, `FAIL`, `NOT RUN`, or `NOT APPLICABLE`, with the exact test or code evidence. A failed tenant-isolation or exposed-secret check blocks completion. Do not average a critical security failure into a score.

## References

- [Panaversity submission and automatic-fail rules](https://github.com/panaversity/learn-mcp/blob/main/SUBMITTING.md)
- [MCP security best practices](https://modelcontextprotocol.io/docs/2026-07-28/tutorials/security/security_best_practices)
- [MCP authorization security considerations](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/security-considerations)
- [PostgreSQL Row Security Policies](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)
- [Stripe webhooks](https://docs.stripe.com/webhooks)
