# Step 01 — Hello World MCP Server: NOTES.md

**Live `/mcp` URL:** https://learn-mcp-step-01.adeelwaseem5402.workers.dev/mcp

## Architecture

The Worker entry point is `src/index.ts`. It uses:

- **`createMcpHandler`** from `agents/mcp/server` (Cloudflare Agents package), created once at module level. The handler factory builds a fresh `McpServer` per request — no request-specific state is retained in module scope.
- **`McpServer`** from `@modelcontextprotocol/server` (MCP SDK v2), instantiated inside the factory for each request.
- **Two tools registered via `server.registerTool`:**
  - `greet` — required `name` string (Zod `z.string().min(1)` wrapped in `z.object()`); returns a friendly greeting.
  - `get_time` — optional IANA `timezone` string (Zod `z.string().optional()` wrapped in `z.object()`); returns the current UTC time, or the time in the specified timezone, or an error for unknown timezones.
- Tool handler logic is extracted into standalone exported functions (`greetHandler`, `getTimeHandler`) for direct unit testing. The `createServer()` factory wires them into an `McpServer`.
- **Worker default export** is an object `{ fetch: handler }` — not the callable directly — as required by the Cloudflare Workers runtime.
- `wrangler.toml` configures the Worker as `learn-mcp-step-01` with `compatibility_date = "2026-12-04"`. No `nodejs_compat` flag.
- TypeScript 7 with `strict`, `noEmit`, `moduleResolution: "bundler"`, `isolatedModules`, `types: ["node"]`. `worker-configuration.d.ts` is included in tsconfig `include`. Typecheck script: `wrangler types && tsc`.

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

Wrangler 4.164.0 was **replaced** because its bundled workerd (2026-11-24) does not support compatibility_date 2026-12-04. Wrangler 4.171.0 was **avoided** due to the reported `cloudflare@5.2.0` MODULE_NOT_FOUND defect. Wrangler 4.170.0 was verified to support compatibility_date 2026-12-04 and runs without the MODULE_NOT_FOUND defect.

## Import Boundaries

- `agents/mcp/server` → `createMcpHandler` (Cloudflare Agents runtime dependency)
- `@modelcontextprotocol/server` → `McpServer` (MCP SDK v2 runtime dependency)
- `zod` → `z` (Zod 4 schema validation)
- Never imports from `@modelcontextprotocol/sdk` (v1, deprecated)
- Never uses `McpAgent` (deprecated)

## Worker Export and Handler Architecture

```ts
const handler = createMcpHandler(() => createServer());
export default { fetch: handler };
```

- `createMcpHandler` is called once at module scope with a factory.
- The factory `() => createServer()` creates a fresh `McpServer` for every request.
- `createServer()` registers `greet` and `get_time` tools with Zod 4 schemas wrapped in `z.object()`.
- The default export is `{ fetch: handler }`, a proper Worker export object with a `fetch()` method. The callable is never exported directly.

## Compatibility Date and Wrangler Version

- `compatibility_date = "2026-12-04"` (UTC)
- Wrangler 4.170.0 (verified compatible — bundles workerd supporting 2026-12-04)
- No `nodejs_compat` flag (Node.js compatibility is on by default from 2026-08-04)

## Commands

- `npm install` — install dependencies (including `agents@0.34.1`)
- `npm run dev` — start local Worker on `http://127.0.0.1:8787`
- `npm run typecheck` — run `wrangler types && tsc`
- `npm test` — run Vitest suite in the Workers runtime
- `npm run deploy` — deploy to Cloudflare (manual user action only)

## Test Results

**Typecheck:** PASS — `wrangler types && tsc` completes with no errors.

**Vitest:** 10 tests passed across 5 test suites:

| Suite | Tests | Status |
|---|---|---|
| MCP protocol — tools/list | 1 | PASS |
| greet tool | 3 | PASS |
| get_time tool | 3 | PASS |
| concurrency — no shared request state | 2 | PASS |
| fresh server creation per request | 1 | PASS |

All 10 tests exercise the actual Worker through real MCP Streamable HTTP requests (JSON-RPC over SSE), not mocked helpers. Tests include:
1. `greet` with a valid name — returns greeting containing the name
2. `greet` with an empty name — returns MCP error with `isError: true`
3. `greet` with missing name — returns MCP error with `isError: true`
4. `get_time` without timezone — returns UTC ISO timestamp
5. `get_time` with valid IANA timezone — returns timezone-adjusted time
6. `get_time` with invalid timezone — returns MCP error with `isError: true`
7. Correct MCP error responses — errors use `result.isError` pattern, not JSON-RPC `error` field
8. Twenty concurrent `greet` calls — each with unique name and request ID (100–119)
9. Every concurrent request has a unique name and request ID
10. No cross-request name leakage — each response contains only its own name
11. Correct request-response ID matching — response.id matches request id
12. Fresh server creation — sequential calls return independent results

**Wrangler local Worker execution:** PASS — `wrangler dev` starts successfully with compatibility_date 2026-12-04. MCP endpoint responds correctly to `tools/list`, `tools/call greet`, and `tools/call get_time` requests.

## MCP Inspector Results

Local endpoint (`http://127.0.0.1:8787/mcp`) verified via Node.js HTTP client:

- `tools/list` → returns `greet` and `get_time` with correct Zod 4 input schemas
- `tools/call greet { name: "World" }` → `"Hello, World! Welcome to Stockroom."`
- `tools/call get_time {}` → current UTC ISO timestamp
- `tools/call get_time { timezone: "Asia/Karachi" }` → Karachi timezone time
- `tools/call greet { name: "" }` → `isError: true` with validation error message

## Deployment

- **Worker name:** `learn-mcp-step-01`
- **MCP endpoint:** `https://learn-mcp-step-01.adeelwaseem5402.workers.dev/mcp`
- **Account:** `adeelwaseem5402@gmail.com` (Account ID `d81af2ffaa6989cf81add5777879a6f5`)
- **Deployed URL:** `https://learn-mcp-step-01.adeelwaseem5402.workers.dev`
- **Version ID:** `a783f24a-5868-4511-9389-5ec9e9a3cad0`
- **Deployment result:** PASS — `wrangler deploy` uploaded 1233.25 KiB (213.00 KiB gzip), Worker startup time 60 ms, deployed triggers at the above URL.

### Remote MCP Verification Results

**Pre-deployment checks:** PASS — wrangler.toml name `learn-mcp-step-01`, compatibility_date `2026-12-04`, Wrangler 4.170.0, authenticated account matches expected Worker owner account.

**Remote `/mcp` endpoint:** PASS — HTTP 200 on `POST /mcp`.

**MCP initialize:** PASS — returned `protocolVersion: 2025-11-25`, `capabilities.tools.listChanged: true`, `serverInfo: { name: "learn-mcp-step-01", version: "1.0.0" }`, HTTP 200.

**tools/list:** PASS — returns `greet` and `get_time` tools with correct Zod 4 input schemas, HTTP 200.

**tools/call greet { name: "Kilo" }:** PASS — returned `{"type":"text","text":"Hello, Kilo! Welcome to Stockroom."}`, HTTP 200.

**tools/call get_time {}:** PASS — returned `{"type":"text","text":"2026-12-04T15:45:36.713Z"}`, HTTP 200.

**Summary:** Deployment succeeded. Remote MCP tool verification succeeded for both `greet` and `get_time`. Client integration in Claude and ChatGPT has been tested manually (see Client Integration Status section).

## Modern MCP 2026-07-28 — Live Wire Verification

**Verification date/time:** 2026-12-04T16:11:56.348Z

**Endpoint:** https://learn-mcp-step-01.adeelwaseem5402.workers.dev/mcp

**Expected deployment version:** a783f24a-5868-4511-9389-5ec9e9a3cad0

**Execution method:** Node.js v24.23.0 built-in `fetch` (no initialize handshake, no session IDs).

**Common request headers (all four requests):**
- Content-Type: application/json
- Accept: application/json, text/event-stream
- MCP-Protocol-Version: 2026-07-28

**_meta object (in every request params):**
```json
{
  "io.modelcontextprotocol/protocolVersion": "2026-07-28",
  "io.modelcontextprotocol/clientInfo": {
    "name": "step01-modern-wire-verification",
    "version": "1.0.0"
  },
  "io.modelcontextprotocol/clientCapabilities": {}
}
```

### Request A — server/discover

**Headers:** MCP-Protocol-Version: 2026-07-28, Mcp-Method: server/discover

**Request body:**
```json
{"jsonrpc":"2.0","id":201,"method":"server/discover","params":{"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientInfo":{"name":"step01-modern-wire-verification","version":"1.0.0"},"io.modelcontextprotocol/clientCapabilities":{}}}}
```

**Response:** HTTP 200 OK, Content-Type: application/json

**Response body:**
```json
{"result":{"supportedVersions":["2026-07-28"],"capabilities":{"tools":{"listChanged":true}},"resultType":"complete","ttlMs":0,"cacheScope":"private","_meta":{"io.modelcontextprotocol/serverInfo":{"name":"learn-mcp-step-01","version":"1.0.0"}}},"jsonrpc":"2.0","id":201}
```

**Assertions:**
- HTTP success: PASS (200)
- Matching response ID: PASS (id: 201)
- result.supportedVersions includes "2026-07-28": PASS
- resultType is "complete": PASS

---

### Request B — tools/list

**Headers:** MCP-Protocol-Version: 2026-07-28, Mcp-Method: tools/list

**Request body:**
```json
{"jsonrpc":"2.0","id":202,"method":"tools/list","params":{"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientInfo":{"name":"step01-modern-wire-verification","version":"1.0.0"},"io.modelcontextprotocol/clientCapabilities":{}}}}
```

**Response:** HTTP 200 OK, Content-Type: application/json

**Response body:**
```json
{"result":{"tools":[{"name":"greet","description":"Return a friendly greeting for the given name.","inputSchema":{"type":"object","$schema":"https://json-schema.org/draft/2020-12/schema","properties":{"name":{"type":"string","minLength":1,"description":"The name to greet"}},"required":["name"]}},{"name":"get_time","description":"Return the current time, optionally in an IANA timezone.","inputSchema":{"type":"object","$schema":"https://json-schema.org/draft/2020-12/schema","properties":{"timezone":{"description":"IANA timezone name, e.g. America/New_York or Asia/Karachi","type":"string"}}}}],"resultType":"complete","ttlMs":0,"cacheScope":"private","_meta":{"io.modelcontextprotocol/serverInfo":{"name":"learn-mcp-step-01","version":"1.0.0"}}},"jsonrpc":"2.0","id":202}
```

**Assertions:**
- HTTP success: PASS (200)
- Matching response ID: PASS (id: 202)
- Both greet and get_time listed: PASS

---

### Request C — tools/call greet

**Headers:** MCP-Protocol-Version: 2026-07-28, Mcp-Method: tools/call, Mcp-Name: greet

**Request body:**
```json
{"jsonrpc":"2.0","id":203,"method":"tools/call","params":{"name":"greet","arguments":{"name":"ModernProtocolEvidenceTest"},"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientInfo":{"name":"step01-modern-wire-verification","version":"1.0.0"},"io.modelcontextprotocol/clientCapabilities":{}}}}
```

**Response:** HTTP 200 OK, Content-Type: application/json

**Response body:**
```json
{"result":{"content":[{"type":"text","text":"Hello, ModernProtocolEvidenceTest! Welcome to Stockroom."}],"resultType":"complete","_meta":{"io.modelcontextprotocol/serverInfo":{"name":"learn-mcp-step-01","version":"1.0.0"}}},"jsonrpc":"2.0","id":203}
```

**Assertions:**
- HTTP success: PASS (200)
- Matching response ID: PASS (id: 203)
- result.isError is not true: PASS
- Text contains "ModernProtocolEvidenceTest": PASS

---

### Request D — tools/call get_time

**Headers:** MCP-Protocol-Version: 2026-07-28, Mcp-Method: tools/call, Mcp-Name: get_time

**Request body:**
```json
{"jsonrpc":"2.0","id":204,"method":"tools/call","params":{"name":"get_time","arguments":{},"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientInfo":{"name":"step01-modern-wire-verification","version":"1.0.0"},"io.modelcontextprotocol/clientCapabilities":{}}}}
```

**Response:** HTTP 200 OK, Content-Type: application/json

**Response body:**
```json
{"result":{"content":[{"type":"text","text":"2026-12-04T16:11:58.421Z"}],"resultType":"complete","_meta":{"io.modelcontextprotocol/serverInfo":{"name":"learn-mcp-step-01","version":"1.0.0"}}},"jsonrpc":"2.0","id":204}
```

**Assertions:**
- HTTP success: PASS (200)
- Matching response ID: PASS (id: 204)
- Valid ISO 8601 timestamp: PASS ("2026-12-04T16:11:58.421Z")

---

### Sessionless verification

- initialize sent: No
- notifications/initialized sent: No
- Mcp-Session-Id request header sent: No
- Mcp-Session-Id response header returned: None (all four requests)
- Each request succeeds independently: Yes

---

### Overall result: PASS

All four requests executed successfully over MCP specification 2026-07-28 without an initialize handshake. The deployed Worker version remained unchanged at `a783f24a-5868-4511-9389-5ec9e9a3cad0`.

---

> **Legacy compatibility check (separate, not part of modern protocol test):** An earlier initialize-based check returned `protocolVersion: 2025-11-25` (HTTP 200). This was a legacy compatibility check and is not part of the modern 2026-07-28 wire verification above.

## Client Integration Status

Client integration has been tested manually in both Claude and ChatGPT using the deployed remote `/mcp` endpoint.

### Claude — PASS

- **Status:** PASS
- **Connector:** Stockroom Step 01
- **Authentication:** No sign in
- **Tool:** greet
- **Test name:** ClaudeConnectorTest
- **Actual response:** Hello, ClaudeConnectorTest! Welcome to Stockroom.
- **Screenshot:** claude.png

### ChatGPT — PASS

- **Status:** PASS
- **Plugin:** Stockroom Step 01
- **Authentication:** No authentication
- **Tool:** greet
- **Test name:** ChatGPTConnectorTest
- **Actual response:** Hello, ChatGPTConnectorTest! Welcome to Stockroom.
- **Screenshot:** chatgpt.png

### Screenshot and commit status

- **Screenshots exist locally:** Both `step-01-hello-world/claude.png` (62,927 bytes, valid PNG) and `step-01-hello-world/chatgpt.png` (48,907 bytes, valid PNG) are present in the step folder.
**Screenshots committed and pushed:** Both step-01-hello-world/claude.png and step-01-hello-world/chatgpt.png are committed and pushed, and are available in the step-01-done tag.

- **Deployment unchanged:** The Worker remains deployed at version `a783f24a-5868-4511-9389-5ec9e9a3cad0`. No redeployment was performed for this documentation update.

### Verification notes

- Both clients connected to the same deployed Worker version `a783f24a-5868-4511-9389-5ec9e9a3cad0`.
- No authentication was configured for either connection; the Worker uses stateless MCP 2026-07-28 without an initialize handshake.

## Reflection

- What I learned: How to build a stateless remote MCP server on Cloudflare Workers using `createMcpHandler` from `agents/mcp/server` (Cloudflare Agents) and `McpServer` from MCP SDK v2, with Zod 4 schemas wrapped in `z.object()`, a fresh `McpServer` per request via the factory pattern, and the Worker default export as `{ fetch: handler }`.
- What was hard: Matching the correct import boundaries (`createMcpHandler` from `agents/mcp/server`, not from `@modelcontextprotocol/server`); wrapping Zod schemas in `z.object()` per SDK v2 requirements; wrapping the Worker export in `{ fetch }`; configuring `@cloudflare/vitest-plugin` with `cloudflareTest()` and parsing SSE-format MCP responses in tests; finding a Wrangler version (4.170.0) that supports compatibility_date 2026-12-04 without the cloudflare@5.2.0 MODULE_NOT_FOUND defect.
- What I will learn next on my own: How to connect and test the MCP server in Claude and ChatGPT clients, and how to design better tools (Step 02).
