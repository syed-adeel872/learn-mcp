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

describe("Resources — list and templates", () => {
  it("resources/list returns all notes as resources with note:// URIs", async () => {
    await mcpCallTool("create_note", { title: "Resource Test 1", body: "Body one" }, 31);
    await mcpCallTool("create_note", { title: "Resource Test 2", body: "Body two" }, 32);

    const response = await mcpCall("resources/list", "resources/list", 33, {}, "resources/list");
    expect(response.id).toBe(33);
    expect(response.error).toBeUndefined();
    const data = (response.result as { resources: Array<{ uri: string; name: string; mimeType?: string }> }).resources;
    expect(data).toHaveLength(2);
    const uris = data.map((r) => r.uri);
    for (const uri of uris) {
      expect(uri.startsWith("note://")).toBe(true);
    }
  });

  it("resources/templates/list returns the note://{id} template", async () => {
    const response = await mcpCall("resources/templates/list", "resources/templates/list", 34, {}, "resources/templates/list");
    expect(response.id).toBe(34);
    expect(response.error).toBeUndefined();
    const data = (response.result as { resourceTemplates: Array<{ uriTemplate: string; name?: string }> }).resourceTemplates;
    expect(data.length).toBeGreaterThanOrEqual(1);
    const noteTemplate = data.find((t) => t.uriTemplate === "note://{id}");
    expect(noteTemplate).toBeDefined();
  });
});

describe("Resources — read", () => {
  it("resources/read returns the note content for a valid URI", async () => {
    const create = await mcpCallTool("create_note", { title: "Readable Note", body: "This is the body content" }, 35);
    const data = structuredContent(create) as { note: { id: string } };
    const noteId = data.note.id;

    const response = await mcpCall("resources/read", "resources/read", 36, { uri: `note://${noteId}` }, `note://${noteId}`);
    expect(response.id).toBe(36);
    expect(response.error).toBeUndefined();
    const resData = (response.result as { contents: Array<{ uri: string; mimeType?: string; text?: string }> }).contents;
    expect(resData).toHaveLength(1);
    expect(resData[0].uri).toBe(`note://${noteId}`);
    expect(resData[0].text).toContain("Readable Note");
    expect(resData[0].text).toContain("This is the body content");
  });

  it("resources/read returns an error for a missing note", async () => {
    const response = await mcpCall("resources/read", "resources/read", 37, { uri: "note://nonexistent-id" }, "note://nonexistent-id");
    expect(response.id).toBe(37);
    expect(response.error).toBeUndefined();
    const resData = (response.result as { contents: Array<{ uri: string; mimeType?: string; text?: string }> }).contents;
    expect(resData).toHaveLength(1);
    expect(resData[0].text).toContain("No note found");
  });
});

describe("Prompts — list and get", () => {
  it("prompts/list returns summarize_notes prompt", async () => {
    const response = await mcpCall("prompts/list", "prompts/list", 38, {}, "prompts/list");
    expect(response.id).toBe(38);
    expect(response.error).toBeUndefined();
    const data = (response.result as { prompts: Array<{ name: string; title?: string; description?: string }> }).prompts;
    const names = data.map((p) => p.name);
    expect(names).toContain("summarize_notes");
    const prompt = data.find((p) => p.name === "summarize_notes");
    expect(prompt).toBeDefined();
    expect(prompt!.description).toContain("Summarize");
  });

  it("prompts/get returns summarize_notes messages with tag argument", async () => {
    const response = await mcpCall("prompts/get", "prompts/get", 39, {
      name: "summarize_notes",
      arguments: { tag: "work" },
    }, "summarize_notes");
    expect(response.id).toBe(39);
    expect(response.error).toBeUndefined();
    const resData = (response.result as { messages: Array<{ role: string; content: { type: string; text: string } }> }).messages;
    expect(resData).toHaveLength(1);
    expect(resData[0].role).toBe("user");
    expect(resData[0].content.text).toContain("work");
    expect(resData[0].content.text).toContain("list_notes");
    expect(resData[0].content.text).toContain("note://");
  });

  it("prompts/get returns summarize_notes messages without tag", async () => {
    const response = await mcpCall("prompts/get", "prompts/get", 40, {
      name: "summarize_notes",
      arguments: {},
    }, "summarize_notes");
    expect(response.id).toBe(40);
    expect(response.error).toBeUndefined();
    const resData = (response.result as { messages: Array<{ role: string; content: { type: string; text: string } }> }).messages;
    expect(resData).toHaveLength(1);
    expect(resData[0].content.text).toContain("summarize all notes");
    expect(resData[0].content.text).toContain("list_notes");
  });
});

describe("Resources — list-changed notification", () => {
  it("create_note sends resources/list_changed via SSE stream", async () => {
    // Open subscriptions/listen SSE stream
    const listenRequest = new Request("http://localhost/mcp", {
      method: "POST",
      headers: {
        Host: "localhost",
        "Content-Type": "application/json",
        Accept: "text/event-stream",
        "MCP-Protocol-Version": "2026-07-28",
        "Mcp-Method": "subscriptions/listen",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 41,
        method: "subscriptions/listen",
        params: {
          notifications: { resourcesListChanged: true },
          _meta: META,
        },
      }),
    });

    const listenResponse = await worker.fetch(
      listenRequest,
      {} as unknown as { NOTES: KVNamespace },
      {} as unknown as ExecutionContext,
    );
    expect(listenResponse.status).toBe(200);

    const reader = listenResponse.body?.getReader();
    expect(reader).toBeDefined();
    if (!reader) throw new Error("No response body for subscriptions/listen");

    const decoder = new TextDecoder();
    let buffer = "";
    let sawCreateNotification = false;

    try {
      // Read initial events from the stream (ack/subscription confirmation)
      const initDeadline = Date.now() + 5000;
      while (Date.now() < initDeadline) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        if (buffer.includes("subscriptions/ack") || buffer.includes("endpoint")) {
          break;
        }
      }

      // Create a note while the listen stream is open
      const createResponse = await mcpCallTool("create_note", { title: "Notification Test", body: "Notification body" }, 42);
      expect(createResponse.id).toBe(42);
      expect(createResponse.error).toBeUndefined();

      // Read from the SSE stream to find resources/list_changed notification
      const notifyDeadline = Date.now() + 5000;
      while (!sawCreateNotification && Date.now() < notifyDeadline) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const data = JSON.parse(line.slice(6));
              if (data.method === "notifications/resources/list_changed") {
                sawCreateNotification = true;
              }
            } catch {
              // Not a JSON data line, skip
            }
          }
        }
      }
    } finally {
      reader.releaseLock();
    }

    expect(sawCreateNotification).toBe(true);
  });

  it("delete_note sends resources/list_changed via SSE stream", async () => {
    // First create a note to delete
    const createResponse = await mcpCallTool("create_note", { title: "To Notify Delete", body: "Will be deleted" }, 43);
    expect(createResponse.error).toBeUndefined();
    const createData = structuredContent(createResponse) as { note: { id: string } };
    const noteId = createData.note.id;

    // Open subscriptions/listen SSE stream
    const listenRequest = new Request("http://localhost/mcp", {
      method: "POST",
      headers: {
        Host: "localhost",
        "Content-Type": "application/json",
        Accept: "text/event-stream",
        "MCP-Protocol-Version": "2026-07-28",
        "Mcp-Method": "subscriptions/listen",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 44,
        method: "subscriptions/listen",
        params: {
          notifications: { resourcesListChanged: true },
          _meta: META,
        },
      }),
    });

    const listenResponse = await worker.fetch(
      listenRequest,
      {} as unknown as { NOTES: KVNamespace },
      {} as unknown as ExecutionContext,
    );
    expect(listenResponse.status).toBe(200);

    const reader = listenResponse.body?.getReader();
    expect(reader).toBeDefined();
    if (!reader) throw new Error("No response body for subscriptions/listen");

    const decoder = new TextDecoder();
    let buffer = "";
    let sawDeleteNotification = false;

    try {
      // Read initial events from the stream
      const initDeadline = Date.now() + 5000;
      while (Date.now() < initDeadline) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        if (buffer.includes("subscriptions/ack") || buffer.includes("endpoint")) {
          break;
        }
      }

      // Delete the note while the stream is open
      const deleteResponse = await mcpCallTool("delete_note", { note_id: noteId }, 45);
      expect(deleteResponse.id).toBe(45);
      expect(deleteResponse.error).toBeUndefined();

      // Read from the SSE stream to find resources/list_changed notification
      const notifyDeadline = Date.now() + 5000;
      while (!sawDeleteNotification && Date.now() < notifyDeadline) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const data = JSON.parse(line.slice(6));
              if (data.method === "notifications/resources/list_changed") {
                sawDeleteNotification = true;
              }
            } catch {
              // Not a JSON data line, skip
            }
          }
        }
      }
    } finally {
      reader.releaseLock();
    }

    expect(sawDeleteNotification).toBe(true);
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
