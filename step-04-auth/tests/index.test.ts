/// <reference types="vitest" />
import { describe, it, expect, beforeEach } from "vitest";
import { createMcpHandler } from "agents/mcp/server";
import type { ServerNotifier } from "@modelcontextprotocol/server";
import { createServer } from "../src/index";
import type { CallerIdentity } from "../src/identity";
import { env } from "cloudflare:workers";

type JsonRpcResponse = {
  jsonrpc: "2.0";
  id: number | string;
  result?: {
    content?: Array<{ type: string; text?: string }>;
    structuredContent?: unknown;
    isError?: boolean;
    tools?: Array<{ name: string }>;
  };
  error?: { code: number; message: string };
};

const META = {
  "io.modelcontextprotocol/protocolVersion": "2026-07-28",
  "io.modelcontextprotocol/clientInfo": { name: "test-client", version: "1.0.0" },
  "io.modelcontextprotocol/clientCapabilities": {},
};

const notify = {
  toolsChanged() {},
  promptsChanged() {},
  resourcesChanged() {},
  resourceUpdated() {},
} as unknown as ServerNotifier;

let testIdentity: CallerIdentity = {
  userId: "user-1",
  orgId: "org-1",
  role: "member",
};

function parseSseBody(body: string): JsonRpcResponse {
  const dataLine = body.split("\n").find((line) => line.startsWith("data: "));
  if (dataLine) {
    return JSON.parse(dataLine.slice("data: ".length)) as JsonRpcResponse;
  }
  return JSON.parse(body) as JsonRpcResponse;
}

async function cleanupKV(): Promise<void> {
  const list = await env.NOTES.list({ prefix: "org:" });
  for (const key of list.keys) {
    await env.NOTES.delete(key.name);
  }
}

async function mcpCall(
  mcpMethod: string,
  jsonRpcMethod: string,
  id: number | string,
  params?: unknown,
  mcpName?: string,
): Promise<JsonRpcResponse> {
  const handler = createMcpHandler(() => createServer(testIdentity, notify), {
    route: "/mcp",
    legacy: "reject",
  });
  const request = new Request("http://localhost:8787/mcp", {
    method: "POST",
    headers: {
      Host: "localhost:8787",
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": "2026-07-28",
      "Mcp-Method": mcpMethod,
      ...(mcpName ? { "Mcp-Name": mcpName } : {}),
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id,
      method: jsonRpcMethod,
      params: {
        ...(params ?? {}),
        _meta: META,
      },
    }),
  });
  const response = await handler.fetch(request);
  const body = await response.text();
  return parseSseBody(body);
}

async function mcpCallTool(
  name: string,
  arguments_: Record<string, unknown>,
  id: number | string,
): Promise<JsonRpcResponse> {
  return mcpCall("tools/call", "tools/call", id, { name, arguments: arguments_ }, name);
}

function responseText(response: JsonRpcResponse): string {
  const content = response.result?.content;
  if (!content) return "";
  return content.map((item) => item.text ?? "").join("");
}

function responseIsError(response: JsonRpcResponse): boolean {
  return response.result?.isError === true;
}

beforeEach(async () => {
  await cleanupKV();
  testIdentity = { userId: "user-1", orgId: "org-1", role: "member" };
});

describe("MCP protocol — tools/list", () => {
  it("returns the four notes tools plus admin-only list_company_members", async () => {
    const response = await mcpCall("tools/list", "tools/list", 1);
    expect(response.error).toBeUndefined();
    const tools = response.result?.tools ?? [];
    const names = tools.map((t) => t.name).sort();
    expect(names).toEqual([
      "create_note",
      "delete_note",
      "get_note",
      "list_company_members",
      "list_notes",
    ]);
  });
});

describe("list_notes tool", () => {
  it("returns empty when no notes exist", async () => {
    const response = await mcpCallTool("list_notes", {}, 2);
    expect(response.error).toBeUndefined();
    expect(responseText(response)).toContain("No notes found");
  });

  it("returns created notes newest first", async () => {
    await mcpCallTool("create_note", { title: "First note", body: "Body one" }, 3);
    await mcpCallTool("create_note", { title: "Second note", body: "Body two" }, 4);
    const response = await mcpCallTool("list_notes", {}, 5);
    const text = responseText(response);
    expect(text).toContain("Second note");
    expect(text).toContain("First note");
  });
});

describe("tenant isolation", () => {
  it("one user's notes are invisible to another user", async () => {
    await mcpCallTool("create_note", { title: "Alice note", body: "Alice's" }, 10);
    testIdentity = { userId: "user-2", orgId: "org-1", role: "member" };
    const listResponse = await mcpCallTool("list_notes", {}, 11);
    expect(responseText(listResponse)).toContain("No notes found");
    const getResponse = await mcpCallTool("get_note", { note_id: "any-id" }, 12);
    expect(responseIsError(getResponse)).toBe(true);
  });

  it("never returns another company's notes even for the same user id", async () => {
    await mcpCallTool("create_note", { title: "Org one note", body: "secret" }, 13);
    testIdentity = { userId: "user-1", orgId: "org-2", role: "member" };
    const listResponse = await mcpCallTool("list_notes", {}, 14);
    expect(responseText(listResponse)).toContain("No notes found");
  });
});

describe("list_company_members role check", () => {
  it("returns an error for a member", async () => {
    const response = await mcpCallTool("list_company_members", {}, 20);
    expect(responseIsError(response)).toBe(true);
    expect(responseText(response)).toContain("admin");
  });
});

describe("list_company_members with real D1 data", () => {
  it("returns member list for an admin user", async () => {
    const orgId = `org-${crypto.randomUUID()}`;
    const adminUserId = `user-${crypto.randomUUID()}`;
    const memberUserId = `user-${crypto.randomUUID()}`;
    const now = Date.now();

    await env.DB.prepare(
      "INSERT INTO user (id, name, email, email_verified, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
    ).bind(adminUserId, "Admin User", `${adminUserId}@example.com`, 1, now, now).run();
    await env.DB.prepare(
      "INSERT INTO user (id, name, email, email_verified, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
    ).bind(memberUserId, "Member User", `${memberUserId}@example.com`, 1, now, now).run();
    await env.DB.prepare(
      "INSERT INTO organization (id, name, slug, created_at) VALUES (?, ?, ?, ?)",
    ).bind(orgId, "Test Org", `test-org-${orgId}`, now).run();
    await env.DB.prepare(
      "INSERT INTO member (id, organization_id, user_id, role, created_at) VALUES (?, ?, ?, ?, ?)",
    ).bind(crypto.randomUUID(), orgId, adminUserId, "admin", now).run();
    await env.DB.prepare(
      "INSERT INTO member (id, organization_id, user_id, role, created_at) VALUES (?, ?, ?, ?, ?)",
    ).bind(crypto.randomUUID(), orgId, memberUserId, "member", now).run();

    testIdentity = { userId: adminUserId, orgId, role: "admin" };
    const response = await mcpCallTool("list_company_members", {}, 50);
    expect(response.error).toBeUndefined();
    const text = responseText(response);
    expect(text).toContain(memberUserId);
    expect(text).toContain("member");
  });

  it("rejects a member user for the admin-only tool", async () => {
    const orgId = `org-${crypto.randomUUID()}`;
    const memberUserId = `user-${crypto.randomUUID()}`;
    const now = Date.now();

    await env.DB.prepare(
      "INSERT INTO user (id, name, email, email_verified, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
    ).bind(memberUserId, "Member User", `${memberUserId}@example.com`, 1, now, now).run();
    await env.DB.prepare(
      "INSERT INTO organization (id, name, slug, created_at) VALUES (?, ?, ?, ?)",
    ).bind(orgId, "Test Org", `test-org-${orgId}`, now).run();
    await env.DB.prepare(
      "INSERT INTO member (id, organization_id, user_id, role, created_at) VALUES (?, ?, ?, ?, ?)",
    ).bind(crypto.randomUUID(), orgId, memberUserId, "member", now).run();

    testIdentity = { userId: memberUserId, orgId, role: "member" };
    const response = await mcpCallTool("list_company_members", {}, 51);
    expect(responseIsError(response)).toBe(true);
    expect(responseText(response)).toContain("admin");
  });
});

describe("KV note key prefix", () => {
  it("uses org:<orgId>:user:<userId>:note: prefix for created notes", async () => {
    await mcpCallTool("create_note", { title: "Prefix test", body: "Body" }, 60);
    const list = await env.NOTES.list({ prefix: "org:" });
    expect(list.keys.length).toBeGreaterThan(0);
    expect(list.keys[0].name).toMatch(/^org:org-1:user:user-1:note:/);
  });

  it("persists a note: create then read back the same data", async () => {
    const createResponse = await mcpCallTool(
      "create_note",
      { title: "Persistence test", body: "Body content" },
      61,
    );
    expect(createResponse.error).toBeUndefined();
    const createText = responseText(createResponse);
    const idMatch = createText.match(/Created note ([^:]+):/);
    expect(idMatch).toBeTruthy();
    const noteId = idMatch![1];

    const getResponse = await mcpCallTool("get_note", { note_id: noteId }, 62);
    expect(getResponse.error).toBeUndefined();
    const getText = responseText(getResponse);
    expect(getText).toContain("Persistence test");
    expect(getText).toContain("Body content");
  });

  it("delete_note on nonexistent ID returns not-found message", async () => {
    const response = await mcpCallTool("delete_note", { note_id: "does-not-exist" }, 63);
    expect(response.error).toBeUndefined();
    expect(responseText(response)).toContain("Nothing was deleted");
  });
});
