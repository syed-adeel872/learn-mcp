---
name: security-tenant-isolation-review
description: Use before or after changes involving authentication, authorization, OAuth tokens, tenant/company context, PostgreSQL/RLS, Hyperdrive, KV, Durable Objects, Queues, Workflows, Tasks, Events, secrets, cryptographic confirmations, prompt injection, Stripe, usage metering, or production exposure. Performs threat modelling and evidence-based negative-test review.
compatibility: Kilo Code / Agent Skills compatible agents
---

# Security and Tenant-Isolation Review

## Read first

- `PROJECT_DOCS/SECURITY_AND_TENANT_ISOLATION.md`
- `PROJECT_DOCS/AI_CODE_READABILITY_AND_HUMAN_REVIEW.md`
- Active step README, official `AGENTS.md`, prerequisite step rules and required submission checklist.
- Existing auth/tenant helpers, DB migrations/policies, tests, Wrangler bindings and affected background handlers.
- Current official docs for any version-sensitive MCP/Better Auth/Postgres/Cloudflare/Stripe feature.

## Review procedure

1. Define assets, trust boundaries, attacker-controlled inputs and protected operations.
2. Trace the request from token verification to tenant context, validation, business function, database query/side effect and response.
3. Identify whether tenant identity/role/tier can be influenced by model/widget input.
4. Inspect every database read/write, key, cache, Durable Object name, message envelope, Workflow/task/event ID and billing counter touched by the change.
5. Check RLS, transaction-scoped tenant settings, least-privilege database role and connection-pool cleanup.
6. Inspect error paths, logs, traces, screenshots and tool outputs for secret/PII exposure.
7. Treat imported text, tool output and widget text as untrusted. Look for instruction injection and unsafe HTML rendering.
8. For destructive actions, confirmation tokens, retries and payments, check signature, scope, expiry, binding, replay, idempotency and webhook verification.
9. Design negative tests before declaring safety.
10. Run the applicable tests against the real runtime/DB when the step requires it. Do not substitute a mock for real RLS proof.

## Required adversarial cases

As applicable, test:

- unauthenticated, expired, wrong-issuer, wrong-audience or insufficient-scope requests;
- member attempting admin tool;
- forged company/tenant ID in tool arguments;
- user A attempting to read/write user/company B data;
- same user ID belonging to different companies when naming Durable Objects;
- cross-tenant KV, queue, Workflow, task, event, retrieval and usage state;
- pooled SQL connection carrying the previous transaction's tenant setting;
- injected instructions inside imported/customer/database text;
- malformed, oversized or unexpected enum input;
- leaked secrets in source, Git, logs, errors, widget output or screenshots;
- tampered, expired, replayed or cross-user confirmation token;
- invalid, duplicate, late, reordered or cross-tenant Stripe webhook.

## Findings format

For each finding report:

- Severity: critical/high/medium/low/informational.
- File/function/line or configuration path.
- Exploit or failure scenario.
- Why the current control is insufficient.
- Smallest safe correction.
- Test that proves the fix.

Do not change code during a read-only review unless the user explicitly asks you to fix findings. Do not invent vulnerabilities; ground findings in code and requirements.

## Stop conditions

A confirmed cross-tenant access path, committed secret, invalid billing authority path, authentication bypass, or unsafe destructive action blocks acceptance. Report `FAIL` and do not label the step `PASS` regardless of other scores.
