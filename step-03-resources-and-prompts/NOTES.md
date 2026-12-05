# Step 03 — Resources and Prompts: NOTES.md

**Live `/mcp` URL:** https://learn-mcp-step-03.adeelwaseem5402.workers.dev/mcp

## Architecture

The Worker entry point is `src/index.ts`. It extends the Step 02 notes toolset with MCP resources and prompts:

- **`createMcpHandler`** from `agents/mcp/server` (Cloudflare Agents package), created once at module level. The handler factory builds a fresh `McpServer` per request — no request-specific state is retained in module scope.
- **`McpServer`** from `@modelcontextprotocol/server` (MCP SDK v2.4.0), instantiated inside the factory for each request.
- **Four tools preserved from Step 02:**
  - `list_notes` — no input; returns all notes sorted newest-first with `readOnlyHint: true`, `destructiveHint: false`.
  - `get_note` — required `note_id` string; returns full note content with `readOnlyHint: true`, `destructiveHint: false`.
  - `create_note` — required `title` (1-200 chars) and `body` (1-5000 chars), optional `tags` array; `readOnlyHint: false`, `destructiveHint: false`.
  - `delete_note` — required `note_id` string; `readOnlyHint: false`, `destructiveHint: true`.
- **Two resources registered via `server.registerResource`:**
  - `note://{id}` resource template — exposes each stored note at `note://{id}` with `text/plain` MIME type. Includes a `list` callback that enumerates all notes as resources, and a `readCallback` that returns the full note content or an error for missing/corrupt notes.
  - Resources advertise `listChanged: true` capability so clients know to listen for list-changed notifications.
- **One prompt registered via `server.registerPrompt`:**
  - `summarize_notes` — optional `tag` argument. Returns a user message that guides the model to use `list_notes` to find notes and `note://{id}` resources to read them, then provide a concise summary.
- **List-changed notifications:** `notify.resourcesChanged()` is called after `create_note` and `delete_note` succeed, publishing `notifications/resources/list_changed` to every open `subscriptions/listen` stream.
- **Cloudflare Workers binding access:** Uses `import { env } from "cloudflare:workers"` to access the `NOTES` KV binding directly inside tool handlers. `createMcpHandler`'s factory receives `McpRequestContext` (not Cloudflare Workers `env`), so the binding is accessed via the module-level `env` import.
- **Worker default export** is an object `{ fetch: handler }` wrapping `createMcpHandler` with a 3-argument `fetch(request, env, ctx)` wrapper.
- `wrangler.toml` configures the Worker as `learn-mcp-step-03` with `compatibility_date = "2026-12-05"`. No `nodejs_compat` flag.
- TypeScript 7 with `strict`, `noEmit`, `moduleResolution: "bundler"`, `isolatedModules`, `types: ["node"]`. `worker-configuration.d.ts` is included in tsconfig `include`. Typecheck script: `wrangler types && tsc`.

## KV Storage

All notes are stored in Cloudflare Workers KV, bound as `NOTES`.

- **KV namespace:** `learn-mcp-step-03-notes` (ID: `26442eda5ad54dac8ec2845d58f5a82e`)
- **Binding:** `NOTES` in `wrangler.toml` under `[[kv_namespaces]]`
- **Key format:** `note:<id>` → JSON string of `{ id, title, body, tags, created_at, updated_at }`
- **Listing:** `NOTES.list({ prefix: "note:" })` returns all note keys, parsed and sorted by `updated_at` descending
- KV is eventually consistent (a write can take up to a minute to reach other locations), which is acceptable for notes

## Stateless Design

No data is kept in module-level memory between requests. The `env.NOTES` binding is accessed directly inside tool handlers via `import { env } from "cloudflare:workers"`. The `notify` callback from `createMcpHandler` is propagated to `createServer()` via a module-level reference set after `createMcpHandler` returns. Each Workers isolate has its own module scope, so this is safe for concurrent requests across isolates.

## Dependency Versions

| Package | Version | Role |
|---|---|---|
| agents | 0.34.1 (exact) | Cloudflare Agents — provides `createMcpHandler` from `agents/mcp/server` |
| @modelcontextprotocol/server | 2.4.0 (exact) | MCP SDK v2 — provides `McpServer`, `ResourceTemplate`, `ServerNotifier` |
| zod | 4.6.7 (exact) | Input schema validation |
| wrangler | 4.170.0 (exact, devDependency) | Cloudflare Workers CLI |
| typescript | 7.0.2 (exact, devDependency) | Type check only (noEmit) |
| vitest | 5.1.2 (exact, devDependency) | Test runner |
| @cloudflare/vitest-plugin | 1.10.3 (exact, devDependency) | Workers runtime test plugin |
| @types/node | 24.0.0 (exact, devDependency) | Node.js type declarations |

## Import Boundaries

- `agents/mcp/server` → `createMcpHandler` (Cloudflare Agents runtime dependency)
- `@modelcontextprotocol/server` → `McpServer`, `ResourceTemplate`, `ServerNotifier` (MCP SDK v2 runtime dependency)
- `zod` → `z` (Zod 4 schema validation)
- `cloudflare:workers` → `env` (Cloudflare Workers runtime binding access)
- Never imports from `@modelcontextprotocol/sdk` (v1, deprecated)
- Never uses `McpAgent` (deprecated)

## Commands

- `npm install` — install dependencies (including `agents@0.34.1`)
- `npm run dev` — start local Worker on `http://127.0.0.1:8787`
- `npm run typecheck` — run `wrangler types && tsc`
- `npm test` — run Vitest suite in the Workers runtime
- `npm run deploy` — deploy to Cloudflare (manual user action only)

## Test Results

**Typecheck:** PASS — `wrangler types && tsc` completes with no errors.

**Vitest:** 31 tests passed across 1 test suite:

| Test Group | Tests | Status |
|---|---|---|
| MCP protocol — tools/list | 1 | PASS |
| list_notes tool | 2 | PASS |
| create_note tool | 5 | PASS |
| get_note tool | 3 | PASS |
| delete_note tool | 2 | PASS |
| KV persistence | 2 | PASS |
| Concurrency — no shared request state | 1 | PASS |
| Annotations and safety | 1 | PASS |
| KV failure handling | 4 | PASS |
| Malformed stored records | 1 | PASS |
| Resources — list and templates | 2 | PASS |
| Resources — read | 2 | PASS |
| Prompts — list and get | 3 | PASS |
| Resources — list-changed notification | 2 | PASS |

All 31 tests exercise the actual Worker entry point through real MCP Streamable HTTP requests using the modern 2026-07-28 protocol (MCP-Protocol-Version header, Mcp-Method header, Mcp-Name for tools/call, params._meta envelope). Tests run inside the Workers runtime via `@cloudflare/vitest-plugin` with Miniflare-simulated KV (`remoteBindings: false`), so `env.NOTES` is the real Miniflare KV binding — never an in-memory Map mock. KV state is reset between tests by listing and deleting all `note:*` keys. Failure-injection tests use narrow `vi.spyOn(env.NOTES, method)` spies restored after each test.

**New tests added for Step 03 (9 tests):**
1. `resources/list` returns all notes as resources with `note://` URIs
2. `resources/templates/list` returns the `note://{id}` template
3. `resources/read` returns note content for a valid URI
4. `resources/read` returns an error for a missing note
5. `prompts/list` returns `summarize_notes` prompt
6. `prompts/get` returns `summarize_notes` messages with tag argument
7. `prompts/get` returns `summarize_notes` messages without tag
8. `create_note` sends `resources/list_changed` notification via `subscriptions/listen`
9. `delete_note` sends `resources/list_changed` notification via `subscriptions/listen`

**Wrangler local Worker execution:** PASS — `wrangler dev` starts successfully. MCP endpoint responds correctly to `tools/list`, `resources/list`, `resources/templates/list`, `prompts/list`, and `tools/call create_note` requests over MCP 2026-07-28 with `_meta` envelope.

## Bad Design Comparison

A deliberately badly designed tool remains in `src/bad-design.ts` (`do_stuff` with vague name, no description, loose `action: string` / `data: any` schema, no annotations).

## Five Tool-Selection Test Prompts

These prompts test whether the model picks the right notes tool without naming any tool:

1. "Show me all my saved notes." → Should pick `list_notes`
2. "What does my note about the Karachi Foods meeting say?" → Should pick `get_note` (after seeing note IDs from list_notes)
3. "Save a note that I need to call Ali tomorrow about the price list." → Should pick `create_note`
4. "Remove the note about the old supplier contact." → Should pick `delete_note` (host should prompt for confirmation due to destructiveHint)
5. "I have notes from last week — can you list them?" → Should pick `list_notes`

## Deployment

- **Worker name:** `learn-mcp-step-03`
- **MCP endpoint:** `https://learn-mcp-step-03.adeelwaseem5402.workers.dev/mcp`
- **Deployment version ID:** `504a20db-b56f-451b-a787-db140a073ae4`
- **KV namespace:** `learn-mcp-step-03-notes` (ID: `26442eda5ad54dac8ec2845d58f5a82e`)
- **Deployment:** Deployed successfully to Cloudflare Workers.

## Client Integration Status

Client integration was verified in Claude and ChatGPT on 2026-12-05.

### Claude — Verified

- **Connector:** Stockroom Step 03
- **Endpoint:** https://learn-mcp-step-03.adeelwaseem5402.workers.dev/mcp
- **Note created:** Note ID `855a10b4-c899-4f5a-a59e-425675e8b33f`
- **Resource URI:** `note://855a10b4-c899-4f5a-a59e-425675e8b33f`
- **Resource attached:** Through Connectors > Stockroom Step 03
- **Tool used:** `summarize_notes` selected and run with tag `step03-test`
- **Result:** Claude confirmed it used Stockroom Step 03 and read a resource. The summary accurately represented the note title, body and tags, without invented details.
- **Evidence:** `claude.png`
- **Result:** PASS

### ChatGPT — Verified through MCP Inspector

- **Plugin:** Stockroom Step 03 (connected in ChatGPT)
- **Endpoint:** https://learn-mcp-step-03.adeelwaseem5402.workers.dev/mcp
- **Observation:** ChatGPT's UI did not expose standard Resources or Prompts controls.
- **Fallback:** MCP Inspector was used as the official Step 03 fallback.
- **`resources/read`:** Successfully retrieved the exact note URI `note://855a10b4-c899-4f5a-a59e-425675e8b33f`.
- **`prompts/get`:** Successfully retrieved `summarize_notes` with `tag=step03-test`. Exact returned prompt:
  > "Please summarize all notes with the tag 'step03-test'. Use the list_notes tool to find notes, then read each note using the note://{id} resource to get the full content."
- **Scope:** Inspector verified resource reading and prompt-template retrieval. It did not run the prompt through ChatGPT's language model or produce an AI-generated summary.
- **Evidence:** `chatgpt.png` (MCP Inspector screenshot, not a ChatGPT UI screenshot)
- **Result:** PASS

### ChatGPT Compatibility Research

A short, carefully qualified observation about ChatGPT compatibility:

- The ChatGPT UI used in this test did not expose the standard Resources/Prompts controls.
- OpenAI's current custom MCP documentation describes tool discovery and tool calls, but does not document a general-purpose Resources/Prompts picker.
- An independent public report exists in `openai/openai-apps-sdk-examples` issue #229: https://github.com/openai/openai-apps-sdk-examples/issues/229
  - That report describes resource-template discovery/read problems in ChatGPT, with another developer reporting missing static-resource discovery.
- This is presented as an independent public report, not as an official statement that every ChatGPT client or version lacks resource support.
- This is not diagnosed as a defect in the Step 03 server.

### SSE Notification Limitation

- The SSE `subscriptions/listen` acknowledgement was received on the deployed Worker.
- Manual production capture of the actual `resources/list_changed` event was not completed due to Windows command-line limitations when capturing background SSE streams.
- Local integration tests (31/31 passing) verified notification delivery through `notify.resourcesChanged()` on both `create_note` and `delete_note`.

### Screenshot Evidence

- `claude.png` — 95,817 bytes, valid PNG image — exists in this step folder.
- `chatgpt.png` — 89,125 bytes, valid PNG image — exists in this step folder.

## Reflection

- What I learned: How to design MCP resources with URI templates (`note://{id}`), resource listing callbacks, and structured content output. Also learned MCP prompts with argument schemas and how they guide model behavior. Learned list-changed notifications via `notify.resourcesChanged()` and `subscriptions/listen`. Also learned MCP 2026-07-28 protocol requirements: `Mcp-Name` header must match `params.name` for `prompts/get` and `params.uri` for `resources/read`; `Mcp-Protocol-Version` header is required; `params._meta` envelope is mandatory.
- What was hard: Designing the `Mcp-Name` header values correctly for different MCP methods (it matches `params.name` for `prompts/get`, `params.uri` for `resources/read`, and the tool name for `tools/call`); handling SSE stream responses for `subscriptions/listen` in tests; propagating the KV binding through `createMcpHandler`'s factory which receives `McpRequestContext` (not Cloudflare Workers `env`).
- What I will learn next on my own: How to connect and test the MCP server in Claude and ChatGPT clients, and how to add authentication and multi-tenancy (Step 04).
