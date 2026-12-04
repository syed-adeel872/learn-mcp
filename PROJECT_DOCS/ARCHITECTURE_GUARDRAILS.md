# Architecture Guardrails — Official Bootcamp Stack

**Purpose:** Keep the implementation aligned with Panaversity's intended architecture and prevent an AI agent from introducing convenient but incompatible technologies.

## 1. Source of truth

The root `AGENTS.md`, active step README, prompts and official technical docs define the implementation. This document is a compact map only. Re-read the source files before every step; do not rely on this summary as the only specification.

## 2. Product architecture

The bootcamp builds Stockroom's business capabilities behind a remote MCP server. The AI client supplies the model and conversation. The MCP server provides typed tools, business logic, authorization, data access and MCP App UI resources. The system of record remains the database, not the model or widget.

Core flow:

`User intent → Claude/ChatGPT → MCP request → authentication → verified user/company context → validated tool input → domain/service logic → tenant-scoped data/service → typed result → model/UI`

For background work:

`Authorized tool → tenant-bound job/message → Queue or Workflow/DO → re-check authority and tenant → idempotent write → status/result/event`

## 3. Approved stack map

| Concern | Official choice | Guardrail |
|---|---|---|
| Language | TypeScript strict mode | Do not add Python to bootcamp step code |
| Schemas | Zod 4 | One clear schema for each tool's inputs/outputs/structured result as required |
| Compute | Cloudflare Workers + Wrangler | No new hosting platform without explicit step/client need and approval |
| MCP transport | Streamable HTTP at `/mcp` | Follow exact official protocol version and step guidance |
| MCP server | Cloudflare stateless `createMcpHandler` using MCP SDK v2 package listed by `agents` | Do not use deprecated `McpAgent` or SDK v1 package |
| Auth | Better Auth MCP/organization plugins | Follow versioned instructions in Step 04; avoid old import paths |
| Auth DB | Cloudflare D1 | Auth data only, as official stack specifies |
| Business DB | Neon PostgreSQL | Numbered migrations; a branch per step as prescribed |
| DB access | Hyperdrive from Step 06 | Pooled connection, least-privilege role and transaction-scoped tenant context |
| Isolation | PostgreSQL forced RLS, tenant helpers | Company ID comes from verified token, never a tool/widget input |
| Semantic retrieval | pgvector in Neon + Workers AI `bge-m3` | Keep passages/embeddings under the same tenant RLS; cite or abstain |
| UI | React + `@modelcontextprotocol/ext-apps` | Standard MCP Apps APIs, no host-specific APIs without explicit official step and fallback |
| Durable per-user state | Durable Objects | Object names include verified tenant/user identity using official helper |
| Background work | Cloudflare Queues | Idempotent consumers, retries, dead-letter queue, tenant envelope |
| Durable multi-step jobs | Cloudflare Workflows | Each run is tenant-scoped and retry-safe |
| Async protocol face | MCP Tasks extension | Preserve Step 13 status tools as fallback where host support is absent |
| Events | MCP Events extension | Keep `list_recent_events` fallback and verify each host's support |
| Tests | Vitest + Cloudflare Vitest plugin | Use real Workers runtime bindings where required |
| Payments | Stripe test mode | Plan state changes from verified Stripe webhooks, never client confirmation alone |

## 4. Architecture boundaries

Maintain clear boundaries, sized to the current step:

- **MCP transport/handlers:** register tools, parse protocol requests, return MCP results. Do not bury database logic or domain policy in transport glue.
- **Domain/services:** implement business decisions and orchestration in readable functions.
- **Validation/contracts:** define Zod schemas and types at boundaries. Validate untrusted input before use.
- **Identity/tenant context:** derive once per request from verified auth, then pass explicit trusted context to relevant services.
- **Data access:** keep SQL parameterized and tenant-scoped. Do not let the model write arbitrary SQL.
- **Infrastructure adapters:** Cloudflare bindings, database clients, queues, workflows and external APIs stay behind clear interfaces.
- **MCP App UI:** displays server-authorized data and triggers server tools; it does not authorize a user or contain secrets.
- **Tests/evals/observability:** test contracts and boundaries, not just internal helper implementation.

Do not create layers merely to look enterprise-grade. Use the smallest separation that makes the current step's responsibilities clear and testable.

## 5. Statelessness and runtime constraints

- The Worker must not rely on mutable module-level request/user/tenant state.
- Do not store business state in Worker memory. Use the required storage service.
- Request-scoped identity and database tenant context must not leak across concurrent requests or pooled connections.
- Close/release database clients correctly and handle errors without exposing secrets.
- Background consumers and Workflow steps must re-check relevant authority and preserve tenant identity; they must not trust message-supplied authority blindly.

## 6. Step dependency map

| Steps | Capability introduced | Dependency/invariant to preserve |
|---|---|---|
| 01–03 | Remote MCP server, tool design, resources/prompts, KV notes | Stateless handler; schemas/descriptions; KV shared state, not Worker memory |
| 04 | Better Auth + D1, organizations/roles | OAuth and verified identity; role-aware access |
| 05 | Neon relational business data | Fixed parameterized queries; 3NF design with deliberate order-price snapshot |
| 06 | Hyperdrive, write tools, forced RLS | Least-privilege DB role; transaction-scoped tenant context; real data-matrix tests |
| 07 | Full multi-tenant architecture | Company from verified token; tenant helpers; cross-tenant suite preserved every later step |
| 08 | pgvector retrieval | Tenant-scoped search; citations and abstention; retrieval evals |
| 09 | React MCP App widgets | Host-aware theme/layout; standard bridge; widgets show only authorized data |
| 10 | Skills over MCP | Shared and per-company skills; caller-specific cache scope and isolation |
| 11 | Durable Objects | Per-user/tenant object identity; consistent state; limits/rate controls |
| 12 | Queues | Real producer/consumer bindings; retries, DLQ, idempotency, tenant envelope |
| 13 | Workflows | Durable, idempotent, tenant-bound long jobs |
| 14 | MCP Tasks | Standard task lifecycle over Workflow; plain-tool fallback |
| 15 | MCP Events | Small safe payloads, tenant-scoped subscriptions, dedupe and fallback tool |
| 16 | Security hardening | Threat model; token audience, input, injection, secrets, confirmations and audit tests |
| 17 | Tests/evals/observability | 30 tool/widget-selection prompts, real client pass, CI, logs/traces and architecture guard |
| 18 | Staging/production and safe release | Separate environments/secrets/bindings; CI/CD; rollback; cross-client plan |
| 19 | Generative UI dashboard | Intent-to-widget evaluation; reuse composable widgets; real host testing |
| 20 | Billing/distribution | Stripe test checkout + verified webhook; server-side plan/usage checks |
| 21 | Capstone | New client product; all Core requirements; justified Extras, tests, handover and defence |

## 7. Do not accidentally add complexity

- Do not add an additional database, vector store, framework, auth provider, cloud host, queue engine, component library or CSS framework without a concrete requirement and approval.
- Do not use a self-hosted chat UI such as AG-UI, CopilotKit or A2UI; the bootcamp targets compatible Claude/ChatGPT hosts.
- Do not use ChatGPT-only `window.openai` calls as the portable UI foundation.
- Do not build exam steps 22–24 into the MCP app or let an agent open mock/sample exam questions in a way that violates their rules.
- Do not import code from one step folder into another. Each step starts from a copy of the previous step and remains independently runnable.

## 8. Architecture decisions

Record non-trivial decisions in the active step's `NOTES.md` and, when they affect later work, in `PROJECT_STATE.md`: context, options considered, decision, consequences, test/evidence and revisit condition. Do not create elaborate architecture decision records for trivial choices.

## References

- [Official AGENTS.md](https://github.com/panaversity/learn-mcp/blob/main/AGENTS.md)
- [Official Agent Factory Stack](https://github.com/panaversity/learn-mcp/blob/main/docs/agent-factory-stack.md)
- [Official Panaversity AI Method](https://github.com/panaversity/learn-mcp/blob/main/docs/panaversity-ai-method.md)
