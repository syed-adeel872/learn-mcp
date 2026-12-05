/// <reference types="vitest" />
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import worker from "../src/index";
import { env } from "cloudflare:workers";

type JsonRpcRequest = {
  jsonrpc: "2.0";
  id: number | string;
  method: string;
  params?: unknown;
};

type JsonRpcResponse = {
  jsonrpc: "2.0";
  id: number | string;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
};

const META = {
  "io.modelcontextprotocol/protocolVersion": "2026-07-28",
  "io.modelcontextprotocol/clientInfo": {
    name: "test-client",
    version: "1.0.0",
  },
  "io.modelcontextprotocol/clientCapabilities": {},
};

function parseSseBody(body: string): JsonRpcResponse {
  // MCP 2026-07-28 with _meta envelope returns plain JSON; legacy returns SSE.
  // Handle both formats.
  const dataLine = body.split("\n").find((line) => line.startsWith("data: "));
  if (dataLine) {
    const json = dataLine.slice("data: ".length);
    return JSON.parse(json) as JsonRpcResponse;
  }
  return JSON.parse(body) as JsonRpcResponse;
}

async function cleanupKV(): Promise<void> {
  const list = await env.NOTES.list({ prefix: "note:" });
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
  const request = new Request("http://localhost/mcp", {
    method: "POST",
    headers: {
      Host: "localhost",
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

  const response = await worker.fetch(
    request,
    {} as unknown as { NOTES: KVNamespace },
    {} as unknown as ExecutionContext,
  );
  const body = await response.text();
  return parseSseBody(body);
}

async function mcpListTools(id: number | string = 1): Promise<JsonRpcResponse> {
  return mcpCall("tools/list", "tools/list", id, {});
}

async function mcpCallTool(
  name: string,
  arguments_: Record<string, unknown>,
  id: number | string,
): Promise<JsonRpcResponse> {
  return mcpCall("tools/call", "tools/call", id, { name, arguments: arguments_ }, name);
}

function responseText(response: JsonRpcResponse): string {
  const content = (response.result as { content?: Array<{ type: string; text?: string }> })?.content;
  if (!content) return "";
  return content.map((item) => item.text ?? "").join("");
}

function responseIsError(response: JsonRpcResponse): boolean {
  return (response.result as { isError?: boolean })?.isError === true;
}

function structuredContent(response: JsonRpcResponse): unknown {
  return (response.result as { structuredContent?: unknown })?.structuredContent;
}

beforeEach(async () => {
  await cleanupKV();
});

afterEach(async () => {
  vi.restoreAllMocks();
});

describe("MCP protocol — tools/list", () => {
  it("returns list_notes, get_note, create_note, delete_note with correct schemas", async () => {
    const response = await mcpListTools();
    expect(response.id).toBe(1);
    expect(response.error).toBeUndefined();
    const tools = (response.result as { tools: Array<{ name: string; inputSchema?: unknown; annotations?: unknown }> }).tools;
    expect(tools).toHaveLength(4);
    const names = tools.map((t) => t.name).sort();
    expect(names).toEqual(["create_note", "delete_note", "get_note", "list_notes"]);

    const listNotes = tools.find((t) => t.name === "list_notes")!;
    expect(listNotes.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });

    const getNote = tools.find((t) => t.name === "get_note")!;
    expect(getNote.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });

    const createNote = tools.find((t) => t.name === "create_note")!;
    expect(createNote.annotations).toMatchObject({ readOnlyHint: false, destructiveHint: false });

    const deleteNote = tools.find((t) => t.name === "delete_note")!;
    expect(deleteNote.annotations).toMatchObject({ destructiveHint: true, readOnlyHint: false });

    const createSchema = createNote.inputSchema as { type: string; properties?: unknown; required?: string[] };
    expect(createSchema.type).toBe("object");
    expect(createSchema.required).toContain("title");
    expect(createSchema.required).toContain("body");
  });
});

describe("list_notes tool", () => {
  it("returns empty when no notes exist", async () => {
    const response = await mcpCallTool("list_notes", {}, 2);
    expect(response.id).toBe(2);
    expect(response.error).toBeUndefined();
    const text = responseText(response);
    expect(text).toContain("No notes found");
    const data = structuredContent(response);
    expect((data as { notes: unknown[] }).notes).toEqual([]);
  });

  it("returns created notes newest first", async () => {
    await mcpCallTool("create_note", { title: "First note", body: "Body one" }, 3);
    await mcpCallTool("create_note", { title: "Second note", body: "Body two" }, 4);

    const response = await mcpCallTool("list_notes", {}, 5);
    expect(response.id).toBe(5);
    expect(response.error).toBeUndefined();
    const text = responseText(response);
    expect(text).toContain("Second note");
    expect(text).toContain("First note");
    const secondIndex = text.indexOf("Second note");
    const firstIndex = text.indexOf("First note");
    expect(secondIndex).toBeLessThan(firstIndex);

    const data = structuredContent(response) as { notes: Array<{ id: string; title: string }> };
    expect(data.notes).toHaveLength(2);
    expect(data.notes[0].title).toBe("Second note");
    expect(data.notes[1].title).toBe("First note");
  });
});

describe("create_note tool", () => {
  it("creates a note and returns its ID", async () => {
    const response = await mcpCallTool("create_note", { title: "Meeting notes", body: "Discussed Q3 plans" }, 6);
    expect(response.id).toBe(6);
    expect(response.error).toBeUndefined();
    const text = responseText(response);
    expect(text).toContain("Created note");
    expect(text).toContain("Meeting notes");

    const data = structuredContent(response) as { note: { id: string; title: string; body: string; tags: string[]; created_at: string; updated_at: string } };
    expect(data.note.title).toBe("Meeting notes");
    expect(data.note.body).toBe("Discussed Q3 plans");
    expect(data.note.tags).toEqual([]);
    expect(typeof data.note.id).toBe("string");
    expect(data.note.id.length).toBeGreaterThan(0);
  });

  it("accepts optional tags", async () => {
    const response = await mcpCallTool("create_note", { title: "Tagged note", body: "Has tags", tags: ["urgent", "work"] }, 7);
    expect(response.id).toBe(7);
    expect(response.error).toBeUndefined();
    const data = structuredContent(response) as { note: { tags: string[] } };
    expect(data.note.tags).toEqual(["urgent", "work"]);
  });

  it("returns an MCP error for a missing title", async () => {
    const response = await mcpCallTool("create_note", { body: "No title" }, 8);
    expect(response.id).toBe(8);
    expect(responseIsError(response)).toBe(true);
    expect(responseText(response)).toContain("title");
  });

  it("returns an MCP error for an empty title", async () => {
    const response = await mcpCallTool("create_note", { title: "", body: "Empty title" }, 9);
    expect(response.id).toBe(9);
    expect(responseIsError(response)).toBe(true);
    expect(responseText(response)).toContain("title");
  });

  it("returns an MCP error for a missing body", async () => {
    const response = await mcpCallTool("create_note", { title: "No body" }, 10);
    expect(response.id).toBe(10);
    expect(responseIsError(response)).toBe(true);
    expect(responseText(response)).toContain("body");
  });
});

describe("get_note tool", () => {
  it("retrieves a created note by ID", async () => {
    const create = await mcpCallTool("create_note", { title: "Retrievable", body: "Can be read back" }, 11);
    const data = structuredContent(create) as { note: { id: string } };
    const noteId = data.note.id;

    const response = await mcpCallTool("get_note", { note_id: noteId }, 12);
    expect(response.id).toBe(12);
    expect(response.error).toBeUndefined();
    const text = responseText(response);
    expect(text).toContain("Retrievable");
    expect(text).toContain("Can be read back");
  });

  it("returns an MCP error for a non-existent note", async () => {
    const response = await mcpCallTool("get_note", { note_id: "nonexistent-id" }, 13);
    expect(response.id).toBe(13);
    expect(responseIsError(response)).toBe(true);
    expect(responseText(response)).toContain("No note found");
    expect(responseText(response)).toContain("list_notes");
  });

  it("returns an MCP error for a missing note_id", async () => {
    const response = await mcpCallTool("get_note", {}, 14);
    expect(response.id).toBe(14);
    expect(responseIsError(response)).toBe(true);
    expect(responseText(response)).toContain("note_id");
  });
});

describe("delete_note tool", () => {
  it("deletes a created note", async () => {
    const create = await mcpCallTool("create_note", { title: "To be deleted", body: "Will vanish" }, 15);
    const data = structuredContent(create) as { note: { id: string } };
    const noteId = data.note.id;

    const response = await mcpCallTool("delete_note", { note_id: noteId }, 16);
    expect(response.id).toBe(16);
    expect(response.error).toBeUndefined();
    const text = responseText(response);
    expect(text).toContain("Deleted note");
    expect(text).toContain(noteId);

    const delData = structuredContent(response) as { deleted: boolean; id: string };
    expect(delData.deleted).toBe(true);
    expect(delData.id).toBe(noteId);

    const listResponse = await mcpCallTool("list_notes", {}, 17);
    const listText = responseText(listResponse);
    expect(listText).toContain("No notes found");
  });

  it("returns an MCP error for a non-existent note", async () => {
    const response = await mcpCallTool("delete_note", { note_id: "nonexistent-id" }, 18);
    expect(response.id).toBe(18);
    expect(responseIsError(response)).toBe(true);
    expect(responseText(response)).toContain("Nothing was deleted");
  });
});

describe("KV persistence", () => {
  it("note created in one call is visible in a subsequent call", async () => {
    await mcpCallTool("create_note", { title: "Persistent note", body: "Survives across calls" }, 19);

    const listResponse = await mcpCallTool("list_notes", {}, 20);
    const listText = responseText(listResponse);
    expect(listText).toContain("Persistent note");
  });

  it("deleted note is no longer listed", async () => {
    const create = await mcpCallTool("create_note", { title: "Ephemeral", body: "Gone soon" }, 21);
    const data = structuredContent(create) as { note: { id: string } };
    await mcpCallTool("delete_note", { note_id: data.note.id }, 22);

    const listResponse = await mcpCallTool("list_notes", {}, 23);
    const listText = responseText(listResponse);
    expect(listText).not.toContain("Ephemeral");
    expect(listText).toContain("No notes found");
  });
});

describe("concurrency — no shared request state", () => {
  it("handles concurrent create_note calls with independent results", async () => {
    const titles = ["Alpha", "Beta", "Gamma", "Delta", "Epsilon"];
    const results = await Promise.all(
      titles.map((title, index) =>
        mcpCallTool("create_note", { title, body: `Body ${index}` }, 100 + index),
      ),
    );

    expect(results).toHaveLength(5);
    results.forEach((response, i) => {
      expect(response.id).toBe(100 + i);
      expect(response.error).toBeUndefined();
      const text = responseText(response);
      expect(text).toContain(titles[i]);
    });

    const listResponse = await mcpCallTool("list_notes", {}, 200);
    const listText = responseText(listResponse);
    titles.forEach((title) => {
      expect(listText).toContain(title);
    });
  });
});

describe("annotations and safety", () => {
  it("all four tools have explicit annotations", async () => {
    const response = await mcpListTools();
    const tools = (response.result as { tools: Array<{ name: string; annotations?: unknown }> }).tools;

    const annotationsMap = new Map(
      tools.map((t) => [t.name, t.annotations]),
    );

    expect(annotationsMap.get("list_notes")).toMatchObject({ readOnlyHint: true, destructiveHint: false });
    expect(annotationsMap.get("get_note")).toMatchObject({ readOnlyHint: true, destructiveHint: false });
    expect(annotationsMap.get("create_note")).toMatchObject({ readOnlyHint: false, destructiveHint: false });
    expect(annotationsMap.get("delete_note")).toMatchObject({ readOnlyHint: false, destructiveHint: true });
  });
});

describe("KV failure handling", () => {
  it("returns MCP error when KV put fails during create_note", async () => {
    const putSpy = vi.spyOn(env.NOTES, "put").mockRejectedValueOnce(new Error("KV put failed"));

    const response = await mcpCallTool("create_note", { title: "Will fail", body: "This should error" }, 24);
    expect(response.id).toBe(24);
    expect(responseIsError(response)).toBe(true);
    const text = responseText(response);
    expect(text).toContain("Unable to create note");

    putSpy.mockRestore();
  });

  it("returns MCP error when KV get fails during get_note", async () => {
    const getSpy = vi.spyOn(env.NOTES, "get").mockRejectedValueOnce(new Error("KV get failed"));

    const response = await mcpCallTool("get_note", { note_id: "any-id" }, 25);
    expect(response.id).toBe(25);
    expect(responseIsError(response)).toBe(true);
    const text = responseText(response);
    expect(text).toContain("Unable to retrieve note");

    getSpy.mockRestore();
  });

  it("returns MCP error when KV list fails during list_notes", async () => {
    const listSpy = vi.spyOn(env.NOTES, "list").mockRejectedValueOnce(new Error("KV list failed"));

    const response = await mcpCallTool("list_notes", {}, 26);
    expect(response.id).toBe(26);
    expect(responseIsError(response)).toBe(true);
    const text = responseText(response);
    expect(text).toContain("Unable to list notes");

    listSpy.mockRestore();
  });

  it("returns MCP error when KV delete fails during delete_note", async () => {
    const create = await mcpCallTool("create_note", { title: "To be deleted", body: "Will fail on delete" }, 27);
    const data = structuredContent(create) as { note: { id: string } };
    const deleteSpy = vi.spyOn(env.NOTES, "delete").mockRejectedValueOnce(new Error("KV delete failed"));

    const response = await mcpCallTool("delete_note", { note_id: data.note.id }, 28);
    expect(response.id).toBe(28);
    expect(responseIsError(response)).toBe(true);
    const text = responseText(response);
    expect(text).toContain("Unable to delete note");

    deleteSpy.mockRestore();
  });
});

describe("Malformed stored records", () => {
  it("returns MCP error when stored record is corrupt JSON", async () => {
    await env.NOTES.put("note:corrupt-id", "{invalid json");

    const response = await mcpCallTool("get_note", { note_id: "corrupt-id" }, 28);
    expect(response.id).toBe(28);
    expect(responseIsError(response)).toBe(true);
    const text = responseText(response);
    expect(text).toContain("corrupt");
  });
});
