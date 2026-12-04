import { createMcpHandler } from "agents/mcp/server";
import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

export async function greetHandler(input: { name: string }) {
  return {
    content: [{ type: "text" as const, text: `Hello, ${input.name}! Welcome to Stockroom.` }],
  };
}

export async function getTimeHandler(input: { timezone?: string }) {
  let now: Date;
  if (input.timezone) {
    try {
      now = new Date(new Date().toLocaleString("en-US", { timeZone: input.timezone }));
    } catch {
      return {
        content: [{ type: "text" as const, text: `Unknown timezone: ${input.timezone}` }],
        isError: true,
      };
    }
  } else {
    now = new Date();
  }
  return {
    content: [{ type: "text" as const, text: now.toISOString() }],
  };
}

export function createServer() {
  const server = new McpServer({
    name: "learn-mcp-step-01",
    version: "1.0.0",
  });

  server.registerTool(
    "greet",
    {
      description: "Return a friendly greeting for the given name.",
      inputSchema: z.object({
        name: z.string().min(1).describe("The name to greet"),
      }),
    },
    async ({ name }) => greetHandler({ name })
  );

  server.registerTool(
    "get_time",
    {
      description: "Return the current time, optionally in an IANA timezone.",
      inputSchema: z.object({
        timezone: z.string().optional().describe("IANA timezone name, e.g. America/New_York or Asia/Karachi"),
      }),
    },
    async ({ timezone }) => getTimeHandler({ timezone })
  );

  return server;
}

const handler = createMcpHandler(() => createServer());

export default {
  fetch: handler,
};
