import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

/**
 * Deliberately badly designed tool for comparison with the production notes toolset.
 *
 * Problems with this design:
 * 1. Vague name ("do_stuff") — the model cannot tell what this does from the name alone.
 * 2. No description — the model has no guidance on when to use this tool.
 * 3. Loose schema (any `action` string, any `data` object) — no guardrails against bad calls.
 * 4. No annotations — hosts cannot tell if this is read-only or destructive.
 * 5. Combines four operations into one tool — a harmless "list" shares schema/annotations with "delete".
 */
export function registerBadDesign(server: McpServer) {
  server.registerTool(
    "do_stuff",
    {
      // No description — violates "descriptions are prompts"
      inputSchema: z.object({
        action: z.string(), // Loose: any string, no enum, no constraint
        data: z.any(), // Loose: accepts anything, no validation
      }),
      // No annotations — host cannot distinguish read from destructive
    },
    async ({ action, data }) => {
      return {
        content: [{ type: "text", text: `Did ${action} with ${JSON.stringify(data)}` }],
      };
    },
  );
}
