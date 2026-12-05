# Step 02 — Tool Design: Notes Toolset with Workers KV: NOTES.md

**Live `/mcp` URL:** https://learn-mcp-step-02.adeelwaseem5402.workers.dev/mcp

## Architecture

The Worker entry point is `src/index.ts`. It uses:

- **`createMcpHandler`** from `agents/mcp/server` (Cloudflare Agents package), created once at module level. The handler factory builds a fresh `McpServer` per request — no request-specific state is retained in module scope.
- **`McpServer`** from `@modelcontextprotocol/server` (MCP SDK v2), instantiated inside the factory for each request.
- **Four tools registered via `server.registerTool`:**
  - `list_notes` — no input (Zod `z.object()` wrapped); returns all notes sorted newest-first with `readOnlyHint: true`, `destructiveHint: false`.
  - `get_note` — required `note_id` string (Zod `z.object()` wrapped); returns full note content with `readOnlyHint: true`, `destructiveHint: false`.
  - `create_note` — required `title` (1-200 chars) and `body` (1-5000 chars), optional `tags` array (Zod `z.object()` wrapped); `readOnlyHint: false`, `destructiveHint: false`.
  - `delete_note` — required `note_id` string (Zod `z.object()` wrapped); destructive operation with `readOnlyHint: false`, `destructiveHint: true`.
- Tool handler logic is extracted into standalone exported functions (`listNotesHandler`, `getNoteHandler`, `createNoteHandler`, `deleteNoteHandler`) for direct unit testing. The `createServer()` factory wires them into an `McpServer`.
- **Cloudflare Workers binding access:** Uses `import { env } from "cloudflare:workers"` to access the `NOTES` KV binding directly inside tool handlers. This is the Cloudflare-supported request-context binding access pattern. `createMcpHandler`'s factory receives `McpRequestContext` (era, authInfo, requestInfo) but NOT the Cloudflare Workers `env`, so the binding is accessed via the module-level `env` import rather than passed through the factory.
- **Worker default export** is an object `{ fetch: handler }` — not the callable directly — as required by the Cloudflare Workers runtime.
- `wrangler.toml` configures the Worker as `learn-mcp-step-02` with `compatibility_date = "2026-12-04"`. No `nodejs_compat` flag.
- TypeScript 7 with `strict`, `noEmit`, `moduleResolution: "bundler"`, `isolatedModules`, `types: ["node"]`. `worker-configuration.d.ts` is included in tsconfig `include`. Typecheck script: `wrangler types && tsc`.

## KV Storage

All notes are stored in Cloudflare Workers KV, bound as `NOTES`.

- **KV namespace:** `learn-mcp-step-02-notes` (ID: `a01225887c8545809238c5892e68f9ea`)
- **Binding:** `NOTES` in `wrangler.toml` under `[[kv_namespaces]]`
- **Key format:** `note:<id>` → JSON string of `{ id, title, body, tags, created_at, updated_at }`
- **Listing:** `NOTES.list({ prefix: "note:" })` returns all note keys, parsed and sorted by `updated_at` descending
- KV is eventually consistent (a write can take up to a minute to reach other locations), which is acceptable for notes

## Error Handling

All KV operations are wrapped in try/catch blocks that return recoverable MCP errors:

- **NOTES.list failures:** Return `"Unable to list notes. Please try again later."`
- **NOTES.get failures:** Return `"Unable to retrieve note "<id>". Please try again later."`
- **NOTES.put failures:** Return `"Unable to create note. Please try again later."`
- **NOTES.delete failures:** Return `"Unable to delete note "<id>". Please try again later."`
- **Malformed stored records:** Return `"Note "<id>" is corrupt and cannot be read."`

No stack traces, credentials, or internal environment values are exposed. Creation or deletion is never reported as successful when the KV operation failed.

## Stateless Design

No data is kept in module-level memory between requests. The `env.NOTES` binding is accessed directly inside tool handlers via `import { env } from "cloudflare:workers"`. Each Workers isolate has its own module scope, so this is safe for concurrent requests across isolates.

## Dependency Versions

| Package | Version | Role |
|---|---|---|
| agents | 0.34.1 (exact) | Cloudflare Agents — provides `createMcpHandler` from `agents/mcp/server` |
| @modelcontextprotocol/server | 2.4.0 (exact) | MCP SDK v2 — provides `McpServer` |
| zod | 4.6.7 (exact) | Input schema validation |
| wrangler | 4.170.0 (exact, devDependency) | Cloudflare Workers CLI |
| typescript | 7.0.2 (exact, devDependency) | Type check only (noEmit) |
| vitest | 5.1.2 (exact, devDependency) | Test runner |
| @cloudflare/vitest-plugin | 1.10.3 (exact, devDependency) | Workers runtime test plugin |
| @types/node | 24.0.0 (exact, devDependency) | Node.js type declarations |

## Import Boundaries

- `agents/mcp/server` → `createMcpHandler` (Cloudflare Agents runtime dependency)
- `@modelcontextprotocol/server` → `McpServer` (MCP SDK v2 runtime dependency)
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

**Vitest:** 22 tests passed across 1 test suite:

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

All 22 tests exercise the actual Worker entry point through real MCP Streamable HTTP requests using the modern 2026-07-28 protocol (MCP-Protocol-Version header, Mcp-Method header, Mcp-Name for tools/call, params._meta envelope). Tests run inside the Workers runtime via `@cloudflare/vitest-plugin` with Miniflare-simulated KV (`remoteBindings: false`), so `env.NOTES` is the real Miniflare KV binding — never an in-memory Map mock. KV state is reset between tests by listing and deleting all `note:*` keys. Failure-injection tests use narrow `vi.spyOn(env.NOTES, method)` spies restored after each test. Tests include:

1. `tools/list` returns all 4 tools with correct Zod 4 input schemas and explicit annotations
2. `list_notes` returns empty when no notes exist
3. `list_notes` returns created notes newest-first with structured content
4. `create_note` creates a note and returns its ID with structured content
5. `create_note` accepts optional tags
6. `create_note` returns MCP error for missing title
7. `create_note` returns MCP error for empty title
8. `create_note` returns MCP error for missing body
9. `get_note` retrieves a created note by ID
10. `get_note` returns MCP error for non-existent note
11. `get_note` returns MCP error for missing note_id
12. `delete_note` deletes a created note
13. `delete_note` returns MCP error for non-existent note
14. KV persistence: note created in one call visible in subsequent call
15. KV persistence: deleted note no longer listed
16. Concurrent create_note calls produce independent results
17. All four tools have explicit annotations (readOnlyHint, destructiveHint)
18. KV put failure during create_note returns recoverable MCP error
19. KV get failure during get_note returns recoverable MCP error
20. KV list failure during list_notes returns recoverable MCP error
21. KV delete failure during delete_note returns recoverable MCP error
22. Malformed stored record (corrupt JSON) returns recoverable MCP error

**Wrangler local Worker execution:** PASS — `wrangler dev` starts successfully. MCP endpoint responds correctly to `tools/list` and `tools/call create_note` requests over MCP 2026-07-28 with `_meta` envelope.

## Bad Design Comparison

A deliberately badly designed tool is in `src/bad-design.ts` (`do_stuff` with vague name, no description, loose `action: string` / `data: any` schema, no annotations). A detailed comparison is in `DESIGN_COMPARISON.md`. Key takeaway: the well-designed notes tools use clear names, precise Zod schemas, structured output, and annotations, so the model picks the correct tool every time.

## Five Tool-Selection Test Prompts

These prompts test whether the model picks the right notes tool without naming any tool:

1. "Show me all my saved notes." → Should pick `list_notes`
2. "What does my note about the Karachi Foods meeting say?" → Should pick `get_note` (after seeing note IDs from list_notes)
3. "Save a note that I need to call Ali tomorrow about the price list." → Should pick `create_note`
4. "Remove the note about the old supplier contact." → Should pick `delete_note` (host should prompt for confirmation due to destructiveHint)
5. "I have notes from last week — can you list them?" → Should pick `list_notes`

## Deployment

- **Worker name:** `learn-mcp-step-02`
- **Live MCP endpoint:** `https://learn-mcp-step-02.adeelwaseem5402.workers.dev/mcp`
- **Deployment version ID:** `2e235572-86d3-490b-a719-18a99a7750e6`
- **KV namespace:** `learn-mcp-step-02-notes` (ID: `a01225887c8545809238c5892e68f9ea`)
- **Deployment outcome:** PASS — `wrangler deploy` uploaded 1237.70 KiB / gzip: 213.86 KiB, Worker startup time 60 ms, deployed triggers at `https://learn-mcp-step-02.adeelwaseem5402.workers.dev`.

## Remote Modern MCP Verification Results

Verified against the live deployed endpoint using MCP 2026-07-28 protocol (no initialize handshake, no session IDs):

| Request | Method | Headers | Status | Request ID | Result |
|---------|--------|---------|--------|------------|--------|
| server/discover | POST /mcp | MCP-Protocol-Version: 2026-07-28, Mcp-Method: server/discover | 200 OK | 101 | `supportedVersions: ["2026-07-28"]`, `resultType: "complete"` |
| tools/list | POST /mcp | MCP-Protocol-Version: 2026-07-28, Mcp-Method: tools/list | 200 OK | 102 | Returns exactly 4 tools: `list_notes`, `get_note`, `create_note`, `delete_note` |
| tools/call create_note | POST /mcp | MCP-Protocol-Version: 2026-07-28, Mcp-Method: tools/call, Mcp-Name: create_note | 200 OK | 103 | Created note `361b303e-a223-480f-9cb4-fc68cb9bc380`: "DeployVerifyTest" |
| tools/call list_notes | POST /mcp | MCP-Protocol-Version: 2026-07-28, Mcp-Method: tools/call, Mcp-Name: list_notes | 200 OK | 104 | Note `361b303e-a223-480f-9cb4-fc68cb9bc380` appears in list |
| tools/call get_note | POST /mcp | MCP-Protocol-Version: 2026-07-28, Mcp-Method: tools/call, Mcp-Name: get_note | 200 OK | 105 | Returns exact title "DeployVerifyTest" and body "Deploy verification test note created by Kilo" |
| tools/call delete_note | POST /mcp | MCP-Protocol-Version: 2026-07-28, Mcp-Method: tools/call, Mcp-Name: delete_note | 200 OK | 106 | Deleted note `361b303e-a223-480f-9cb4-fc68cb9bc380`, `structuredContent: {deleted: true}` |
| tools/call list_notes | POST /mcp | MCP-Protocol-Version: 2026-07-28, Mcp-Method: tools/call, Mcp-Name: list_notes | 200 OK | 107 | "No notes found", `structuredContent: {notes: []}` |

**Remote verification outcome:** PASS — all 7 requests returned HTTP 200 with correct MCP 2026-07-28 responses, matching request IDs, and proper `_meta` envelope. The test note was created, retrieved, deleted, and confirmed gone — no pre-existing notes were altered.

## Client Integration Status

Client integration was tested in both Claude and ChatGPT on 2026-12-05 using the deployed live `/mcp` endpoint at `https://learn-mcp-step-02.adeelwaseem5402.workers.dev/mcp`.

### Claude — PASS

- **Connector:** Stockroom Step 02
- **Connection:** Remote MCP, no authentication
- **Endpoint:** https://learn-mcp-step-02.adeelwaseem5402.workers.dev/mcp
- **Tools tested:** list_notes, create_note, get_note, delete_note
- **Test name:** ClaudeConnectorTest
- **Actual response:** Confirmed all five note operations/prompts (list notes, create note, get note by ID, delete note, list notes again) work correctly.
- **Screenshot:** claude.png (771,364 bytes, valid PNG)
- **Result:** PASS

### ChatGPT — PASS

- **Plugin:** Stockroom Step 02
- **Connection:** Custom MCP server, no authentication
- **Endpoint:** https://learn-mcp-step-02.adeelwaseem5402.workers.dev/mcp
- **Tools tested:** list_notes, create_note, get_note, delete_note
- **Test name:** ChatGPTConnectorTest
- **Actual response:** Confirmed all five note operations/prompts work correctly.
- **Screenshot:** chatgpt.png (615,126 bytes, valid PNG)
- **Result:** PASS

### Shared note storage behavior (cross-client verification)

- Claude successfully retrieved a note that was created through ChatGPT, with matching note ID and UTC timestamps.
- Both clients returned the server's original UTC timestamps without reformatting them into local time.
- Notes persist in the shared Workers KV namespace (`learn-mcp-step-02-notes`) and are visible to both clients.

### Screenshot files

- `claude.png` — 771,364 bytes, valid PNG image
- `chatgpt.png` — 615,126 bytes, valid PNG image

## Reflection

- What I learned: How to design MCP tools with precise Zod 4 schemas, structured content output, tool annotations (`readOnlyHint`, `destructiveHint`), and Workers KV for persistent stateless storage. Learned to use `import { env } from "cloudflare:workers"` for KV binding access instead of module-level mutable references, since `createMcpHandler`'s factory receives `McpRequestContext` (not Cloudflare Workers `env`). Also learned that MCP 2026-07-28 with `_meta` envelope returns plain JSON responses (not SSE), which affects test response parsing.
- What was hard: Designing schemas that balance flexibility with safety (title length limits, optional tags, required fields); making KV failure handling testable with narrow `vi.spyOn()` on `env.NOTES` methods (no global module mocking); handling both SSE and plain JSON response formats in test parsing.
- What I will learn next on my own: How to connect and test the MCP server in Claude and ChatGPT clients, and how to add resources and prompts (Step 03).
