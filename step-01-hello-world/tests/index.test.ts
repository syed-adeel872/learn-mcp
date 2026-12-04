import { describe, it, expect } from "vitest";
import worker from "../src/index";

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

function parseSseBody(body: string): JsonRpcResponse {
  const dataLine = body.split("\n").find((line) => line.startsWith("data: "));
  if (!dataLine) {
    throw new Error(`No SSE data line found in response body: ${body}`);
  }
  const json = dataLine.slice("data: ".length);
  return JSON.parse(json) as JsonRpcResponse;
}

async function mcpCall(method: string, params?: unknown, id?: number | string): Promise<JsonRpcResponse> {
  const request = new Request("http://localhost/mcp", {
    method: "POST",
    headers: {
      Host: "localhost",
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: id ?? 1,
      method,
      params,
    }),
  });

  const response = await worker.fetch(
    request,
    {} as unknown as Env,
    {} as unknown as ExecutionContext
  );
  const body = await response.text();
  return parseSseBody(body);
}

async function mcpListTools(): Promise<JsonRpcResponse> {
  return mcpCall("tools/list", {}, 1);
}

async function mcpCallTool(name: string, arguments_: Record<string, unknown>, id: number | string): Promise<JsonRpcResponse> {
  return mcpCall("tools/call", { name, arguments: arguments_ }, id);
}

function responseText(response: JsonRpcResponse): string {
  const content = (response.result as { content?: Array<{ type: string; text?: string }> })?.content;
  if (!content) return "";
  return content
    .map((item) => item.text ?? "")
    .join("");
}

function responseIsError(response: JsonRpcResponse): boolean {
  return (response.result as { isError?: boolean })?.isError === true;
}

describe("MCP protocol — tools/list", () => {
  it("returns greet and get_time tools with correct schemas", async () => {
    const response = await mcpListTools();
    expect(response.id).toBe(1);
    expect(response.error).toBeUndefined();
    const tools = (response.result as { tools: Array<{ name: string; inputSchema?: unknown }> }).tools;
    expect(tools).toHaveLength(2);
    const names = tools.map((t) => t.name).sort();
    expect(names).toEqual(["get_time", "greet"]);

    const greet = tools.find((t) => t.name === "greet")!;
    const greetSchema = greet?.inputSchema as { type: string; properties?: unknown; required?: string[] };
    expect(greetSchema.type).toBe("object");
    expect(greetSchema.required).toContain("name");

    const getTime = tools.find((t) => t.name === "get_time")!;
    const getTimeSchema = getTime?.inputSchema as { type: string; properties?: unknown; required?: string[] };
    expect(getTimeSchema.type).toBe("object");
    expect(getTimeSchema.required?.includes("timezone")).toBeFalsy();
  });
});

describe("greet tool", () => {
  it("returns a greeting with a valid name", async () => {
    const response = await mcpCallTool("greet", { name: "Ada" }, 2);
    expect(response.id).toBe(2);
    expect(response.error).toBeUndefined();
    const text = responseText(response);
    expect(text).toContain("Ada");
    expect(text).toContain("Hello");
    expect(text).toContain("Welcome to Stockroom");
  });

  it("returns an MCP error for an empty name", async () => {
    const response = await mcpCallTool("greet", { name: "" }, 3);
    expect(response.id).toBe(3);
    expect(responseIsError(response)).toBe(true);
    expect(responseText(response)).toContain("name");
    expect(responseText(response)).toContain("Too small");
  });

  it("returns an MCP error for a missing name", async () => {
    const response = await mcpCallTool("greet", {}, 4);
    expect(response.id).toBe(4);
    expect(responseIsError(response)).toBe(true);
    expect(responseText(response)).toContain("name");
  });
});

describe("get_time tool", () => {
  it("returns current UTC time when no timezone given", async () => {
    const response = await mcpCallTool("get_time", {}, 5);
    expect(response.id).toBe(5);
    expect(response.error).toBeUndefined();
    const text = responseText(response);
    expect(text).toMatch(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
  });

  it("returns time in a valid IANA timezone", async () => {
    const response = await mcpCallTool("get_time", { timezone: "Asia/Karachi" }, 6);
    expect(response.id).toBe(6);
    expect(response.error).toBeUndefined();
    const text = responseText(response);
    expect(text).toMatch(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
  });

  it("returns an MCP error for an invalid timezone", async () => {
    const response = await mcpCallTool("get_time", { timezone: "Not/A_Zone" }, 7);
    expect(response.id).toBe(7);
    expect(responseIsError(response)).toBe(true);
    expect(responseText(response)).toContain("Unknown timezone");
  });
});

describe("concurrency — no shared request state", () => {
  it("handles 20 concurrent greet calls, each with its own name and request ID", async () => {
    const names = [
      "Ada", "Bob", "Carol", "Dan", "Eve",
      "Frank", "Grace", "Heidi", "Ivan", "Judy",
      "Karl", "Laura", "Mallory", "Niaj", "Olivia",
      "Peggy", "Quentin", "Rupert", "Sybil", "Trent",
    ];

    const results = await Promise.all(
      names.map((name, index) => mcpCallTool("greet", { name }, 100 + index))
    );

    expect(results).toHaveLength(20);

    names.forEach((name, index) => {
      const response = results[index];
      expect(response.id).toBe(100 + index);
      expect(response.error).toBeUndefined();
      const text = responseText(response);
      expect(text).toContain(name);
    });

    results.forEach((response, i) => {
      const text = responseText(response);
      names.forEach((otherName, j) => {
        if (i !== j) {
          expect(text).not.toContain(otherName);
        }
      });
    });
  });

  it("proves no request state leaks between concurrent calls", async () => {
    const calls = [
      { name: "Alpha", id: 200 },
      { name: "Beta", id: 201 },
      { name: "Gamma", id: 202 },
    ];

    const results = await Promise.all(
      calls.map((c) => mcpCallTool("greet", { name: c.name }, c.id))
    );

    results.forEach((response, i) => {
      expect(response.id).toBe(calls[i].id);
      const text = responseText(response);
      expect(text).toContain(calls[i].name);
      expect(text).not.toContain(calls[(i + 1) % calls.length].name);
    });
  });
});

describe("fresh server creation per request", () => {
  it("returns independent tool results across sequential calls", async () => {
    const first = await mcpCallTool("greet", { name: "First" }, 300);
    const second = await mcpCallTool("greet", { name: "Second" }, 301);

    expect(responseText(first)).toContain("First");
    expect(responseText(first)).not.toContain("Second");
    expect(responseText(second)).toContain("Second");
    expect(responseText(second)).not.toContain("First");
  });
});
