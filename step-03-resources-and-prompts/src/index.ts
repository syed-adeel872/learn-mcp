import { createMcpHandler } from "agents/mcp/server";
import { McpServer, ResourceTemplate, ServerNotifier } from "@modelcontextprotocol/server";
import { z } from "zod";
import { env } from "cloudflare:workers";

interface Note {
  id: string;
  title: string;
  body: string;
  tags: string[];
  created_at: string;
  updated_at: string;
}

function nowIso(): string {
  return new Date().toISOString();
}

function noteKey(id: string): string {
  return `note:${id}`;
}

async function listNotesHandler(): Promise<{ notes: Note[] } | { error: string }> {
  try {
    const list = await env.NOTES.list({ prefix: "note:" });
    const notes: Note[] = [];
    for (const key of list.keys) {
      const value = await env.NOTES.get(key.name);
      if (value) {
        try {
          notes.push(JSON.parse(value) as Note);
        } catch {
          // Skip corrupt entries
        }
      }
    }
    notes.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    return { notes };
  } catch {
    return { error: "Unable to list notes. Please try again later." };
  }
}

async function getNoteHandler(
  input: { note_id: string },
): Promise<{ note: Note } | { error: string }> {
  try {
    const value = await env.NOTES.get(noteKey(input.note_id));
    if (!value) {
      return {
        error: `No note found with id "${input.note_id}". Use list_notes to see available notes.`,
      };
    }
    try {
      return { note: JSON.parse(value) as Note };
    } catch {
      return { error: `Note "${input.note_id}" is corrupt and cannot be read.` };
    }
  } catch {
    return { error: `Unable to retrieve note "${input.note_id}". Please try again later.` };
  }
}

async function createNoteHandler(
  input: { title: string; body: string; tags?: string[] },
  notify: ServerNotifier,
): Promise<{ note: Note } | { error: string }> {
  try {
    const id = crypto.randomUUID();
    const timestamp = nowIso();
    const note: Note = {
      id,
      title: input.title,
      body: input.body,
      tags: input.tags ?? [],
      created_at: timestamp,
      updated_at: timestamp,
    };
    await env.NOTES.put(noteKey(id), JSON.stringify(note));
    // Notify clients that the resource list has changed
    notify.resourcesChanged();
    return { note };
  } catch {
    return { error: "Unable to create note. Please try again later." };
  }
}

async function deleteNoteHandler(
  input: { note_id: string },
  notify: ServerNotifier,
): Promise<{ deleted: boolean; id: string } | { error: string }> {
  try {
    const value = await env.NOTES.get(noteKey(input.note_id));
    if (!value) {
      return {
        error: `No note found with id "${input.note_id}". Nothing was deleted.`,
      };
    }
    await env.NOTES.delete(noteKey(input.note_id));
    // Notify clients that the resource list has changed
    notify.resourcesChanged();
    return { deleted: true, id: input.note_id };
  } catch {
    return { error: `Unable to delete note "${input.note_id}". Please try again later.` };
  }
}

export function createServer(notify: ServerNotifier) {
  const server = new McpServer({
    name: "learn-mcp-step-03",
    version: "1.0.0",
  });

  server.registerTool(
    "list_notes",
    {
      description:
        "List all saved notes, newest first. Returns note IDs, titles, tags and previews.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true, destructiveHint: false },
    },
    async () => {
      const result = await listNotesHandler();
      if ("error" in result) {
        return { content: [{ type: "text", text: result.error }], isError: true };
      }
      return {
        content: [
          {
            type: "text",
            text:
              result.notes.length === 0
                ? "No notes found. Create one with create_note."
                : `Found ${result.notes.length} note(s):\n` +
                  result.notes
                    .map(
                      (n) =>
                        `- ${n.id}: ${n.title} (${n.tags.join(", ") || "no tags"})`,
                    )
                    .join("\n"),
          },
        ],
        structuredContent: { notes: result.notes },
      };
    },
  );

  server.registerTool(
    "get_note",
    {
      description: "Get the full content of a single note by its ID.",
      inputSchema: z.object({
        note_id: z.string().min(1).describe("The ID of the note to retrieve"),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false },
    },
    async ({ note_id }) => {
      const result = await getNoteHandler({ note_id });
      if ("error" in result) {
        return { content: [{ type: "text", text: result.error }], isError: true };
      }
      return {
        content: [
          {
            type: "text",
            text: `# ${result.note.title}\n\n${result.note.body}\n\nTags: ${result.note.tags.join(", ") || "none"}\n\nCreated: ${result.note.created_at}\nUpdated: ${result.note.updated_at}`,
          },
        ],
        structuredContent: { note: result.note },
      };
    },
  );

  server.registerTool(
    "create_note",
    {
      description:
        "Create a new note with a title, body and optional tags. Returns the new note's ID.",
      inputSchema: z.object({
        title: z
          .string()
          .min(1)
          .max(200)
          .describe("The note title, 1-200 characters"),
        body: z
          .string()
          .min(1)
          .max(5000)
          .describe("The note body text, 1-5000 characters"),
        tags: z
          .array(z.string().max(50))
          .optional()
          .describe("Optional tags for the note, each up to 50 characters"),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async ({ title, body, tags }) => {
      const result = await createNoteHandler({ title, body, tags }, notify);
      if ("error" in result) {
        return { content: [{ type: "text", text: result.error }], isError: true };
      }
      return {
        content: [
          {
            type: "text",
            text: `Created note ${result.note.id}: "${result.note.title}".`,
          },
        ],
        structuredContent: { note: result.note },
      };
    },
  );

  server.registerTool(
    "delete_note",
    {
      description: "Delete a note by its ID. This cannot be undone.",
      inputSchema: z.object({
        note_id: z.string().min(1).describe("The ID of the note to delete"),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ note_id }) => {
      const result = await deleteNoteHandler({ note_id }, notify);
      if ("error" in result) {
        return { content: [{ type: "text", text: result.error }], isError: true };
      }
      return {
        content: [{ type: "text", text: `Deleted note ${result.id}.` }],
        structuredContent: { deleted: true, id: result.id },
      };
    },
  );

  // Resources: expose each note at note://{id}
  server.registerResource(
    "notes",
    new ResourceTemplate("note://{id}", {
      list: async () => {
        const result = await listNotesHandler();
        if ("error" in result) {
          return { resources: [] };
        }
        return {
          resources: result.notes.map((n) => ({
            uri: `note://${n.id}`,
            name: n.title,
            mimeType: "text/plain",
          })),
        };
      },
    }),
    {
      title: "Notes",
      mimeType: "text/plain",
    },
    async (uri, variables) => {
      const noteId = variables.id as string;
      const result = await getNoteHandler({ note_id: noteId });
      if ("error" in result) {
        return {
          contents: [
            {
              uri: uri.href,
              mimeType: "text/plain",
              text: result.error,
            },
          ],
        };
      }
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "text/plain",
            text: `# ${result.note.title}\n\n${result.note.body}\n\nTags: ${result.note.tags.join(", ") || "none"}\n\nCreated: ${result.note.created_at}\nUpdated: ${result.note.updated_at}`,
          },
        ],
      };
    },
  );

  // Prompt: summarize_notes with optional tag argument
  server.registerPrompt(
    "summarize_notes",
    {
      title: "Summarize Notes",
      description:
        "Summarize all notes, optionally filtered by tag. Tells the model to use the notes tools and resources.",
      argsSchema: z.object({
        tag: z.string().optional().describe("Optional tag to filter notes by"),
      }),
    },
    ({ tag }) => {
      const tagFilter = tag ? ` with the tag "${tag}"` : "";
      return {
        messages: [
          {
            role: "user" as const,
            content: {
              type: "text" as const,
              text: `Please summarize all notes${tagFilter}. Use the list_notes tool to find notes, then read each note using the note://{id} resource to get the full content. Provide a concise summary of the key points.`,
            },
          },
        ],
      };
    },
  );

  return server;
}

const mcpHandler = createMcpHandler(() => createServer(mcpHandler.notify));

interface Env {
  NOTES: KVNamespace;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    return mcpHandler.fetch(request, {});
  },
};
