import { z } from "zod";
// Import zod before agents/mcp/server so that zod classic's init_schemas2()
// (which assigns the ZodLazy constructor) runs before the MCP SDK's module-
// top-level code calls z.lazy(). esbuild evaluates imported modules in import
// statement order; without this, agents/mcp/server's top-level lazy() call
// executes while ZodLazy is still undefined, throwing "ZodLazy is not a
// constructor" at Worker startup.
import { createMcpHandler } from "agents/mcp/server";
import {
  type AuthInfo,
  McpServer,
  ResourceTemplate,
  ServerNotifier,
} from "@modelcontextprotocol/server";
import { env } from "cloudflare:workers";
import { requireMcpAuth } from "@better-auth/mcp";
import { createAuth } from "./auth";
import { resolveCallerIdentityFromClaims, type CallerIdentity } from "./identity";
import { renderConsentPage, renderSignInPage } from "./pages";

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

function noteKey(identity: CallerIdentity, id: string): string {
  return `org:${identity.orgId}:user:${identity.userId}:note:${id}`;
}

function ownNotePrefix(identity: CallerIdentity): string {
  return `org:${identity.orgId}:user:${identity.userId}:`;
}

async function listNotesHandler(
  identity: CallerIdentity,
): Promise<{ notes: Note[] } | { error: string }> {
  try {
    const list = await env.NOTES.list({ prefix: ownNotePrefix(identity) });
    const notes: Note[] = [];
    for (const key of list.keys) {
      if (!key.name.startsWith(ownNotePrefix(identity) + "note:")) {
        continue;
      }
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
  identity: CallerIdentity,
  input: { note_id: string },
): Promise<{ note: Note } | { error: string }> {
  try {
    const value = await env.NOTES.get(noteKey(identity, input.note_id));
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
    return { error: "Unable to retrieve note. Please try again later." };
  }
}

async function createNoteHandler(
  identity: CallerIdentity,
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
    await env.NOTES.put(noteKey(identity, id), JSON.stringify(note));
    notify.resourcesChanged();
    return { note };
  } catch {
    return { error: "Unable to create note. Please try again later." };
  }
}

async function deleteNoteHandler(
  identity: CallerIdentity,
  input: { note_id: string },
  notify: ServerNotifier,
): Promise<{ deleted: boolean; id: string } | { error: string }> {
  try {
    const value = await env.NOTES.get(noteKey(identity, input.note_id));
    if (!value) {
      return {
        error: `Nothing was deleted for id "${input.note_id}".`,
      };
    }
    await env.NOTES.delete(noteKey(identity, input.note_id));
    notify.resourcesChanged();
    return { deleted: true, id: input.note_id };
  } catch {
    return { error: "Unable to delete note. Please try again later." };
  }
}

async function listCompanyMembersHandler(
  identity: CallerIdentity,
): Promise<{ members: Array<{ userId: string; role: string }> } | { error: string }> {
  if (identity.role !== "admin") {
    return { error: "Forbidden: admin role required." };
  }
  try {
    const result = await env.DB.prepare(
      "SELECT user_id, role FROM member WHERE organization_id = ?",
    )
      .bind(identity.orgId)
      .all<{ user_id: string; role: string }>();
    const members = result.results.map((m) => ({ userId: m.user_id, role: m.role }));
    return { members };
  } catch {
    return { error: "Unable to list company members." };
  }
}

export function createServer(identity: CallerIdentity, notify: ServerNotifier) {
  const server = new McpServer({
    name: "learn-mcp-step-04",
    version: "1.0.0",
  });

  server.registerTool(
    "list_notes",
    {
      description:
        "List all saved notes of the signed-in user, newest first. Returns note IDs, titles, tags and previews.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true, destructiveHint: false },
    },
    async () => {
      const result = await listNotesHandler(identity);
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
      const result = await getNoteHandler(identity, { note_id });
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
      const result = await createNoteHandler(identity, { title, body, tags }, notify);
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
      const result = await deleteNoteHandler(identity, { note_id }, notify);
      if ("error" in result) {
        return { content: [{ type: "text", text: result.error }], isError: true };
      }
      return {
        content: [{ type: "text", text: `Deleted note ${result.id}.` }],
        structuredContent: { deleted: true, id: result.id },
      };
    },
  );

  server.registerTool(
    "list_company_members",
    {
      description: "List the members of the signed-in user's company. Admin only.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true, destructiveHint: false },
    },
    async () => {
      const result = await listCompanyMembersHandler(identity);
      if ("error" in result) {
        return { content: [{ type: "text", text: result.error }], isError: true };
      }
      return {
        content: [
          {
            type: "text",
            text:
              result.members.length === 0
                ? "No company members found."
                : result.members.map((m) => `- ${m.userId} (${m.role})`).join("\n"),
          },
        ],
        structuredContent: { members: result.members },
      };
    },
  );

  server.registerResource(
    "notes",
    new ResourceTemplate("note://{id}", {
      list: async () => {
        const result = await listNotesHandler(identity);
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
      const result = await getNoteHandler(identity, { note_id: noteId });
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

const mcpHandler = createMcpHandler(
  (ctx) => {
    const identity = ctx.authInfo?.extra?.identity as CallerIdentity | undefined;
    if (!identity) {
      throw new Error(
        "MCP request reached the server factory without a resolved caller identity.",
      );
    }
    return createServer(identity, mcpHandler.notify);
  },
  { route: "/mcp", legacy: "reject" },
);

function readBearerToken(request: Request): string {
  const match = (request.headers.get("authorization") ?? "").match(/^Bearer\s+(\S+)$/i);
  return match?.[1] ?? "";
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

// Lazily initialized auth and MCP protector, cached per Worker isolate.
// Cloudflare secrets (BETTER_AUTH_URL, BETTER_AUTH_SECRET) are only injected
// into the fetch handler's env at request time — they are unavailable during
// module evaluation and Cloudflare upload validation. Initializing createAuth
// and requireMcpAuth here would produce resource "undefined/mcp" and fail
// validateMcpResource with "MCP resource must be an absolute URL".
let authInstance: ReturnType<typeof createAuth> | null = null;
let protectedMcpInstance: ReturnType<typeof requireMcpAuth> | null = null;

async function getAuthInstance(env: Env): Promise<ReturnType<typeof createAuth>> {
  if (!authInstance) {
    authInstance = createAuth(env);
    // Await the auth context promise so it settles within this request.
    // betterAuth stores initFn(options) as auth.$context (a Promise from the
    // async init() function). On production Cloudflare Workers, awaiting it
    // after the request ends triggers "handle_cross_request_promise_resolution"
    // errors. Awaiting here ensures it settles within the creating request.
    await authInstance.$context;
  }
  return authInstance;
}

function getProtectedMcpInstance(
  auth: ReturnType<typeof createAuth>,
  env: Env,
): ReturnType<typeof requireMcpAuth> {
  if (!protectedMcpInstance) {
    protectedMcpInstance = requireMcpAuth(
      auth,
      async (request, accessTokenClaims) => {
        const identity = await resolveCallerIdentityFromClaims(accessTokenClaims);
        if (!identity) {
          return json(
            { error: "Unauthorized: could not resolve caller identity from token" },
            401,
          );
        }
        const authInfo: AuthInfo = {
          token: readBearerToken(request),
          clientId:
            typeof accessTokenClaims.azp === "string" ? accessTokenClaims.azp : "",
          scopes:
            typeof accessTokenClaims.scope === "string"
              ? accessTokenClaims.scope.split(" ").filter(Boolean)
              : [],
          expiresAt:
            typeof accessTokenClaims.exp === "number" ? accessTokenClaims.exp : undefined,
          extra: { identity },
        };
        return mcpHandler.fetch(request, { authInfo });
      },
      {
        issuer: env.BETTER_AUTH_URL,
        resource: `${env.BETTER_AUTH_URL}/mcp`,
      },
    );
  }
  return protectedMcpInstance;
}

interface Env {
  NOTES: KVNamespace;
  DB: D1Database;
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
}

export default {
  async fetch(request: Request, _runtimeEnv: Env, _ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    // Lazily initialize auth from the actual request environment so that
    // BETTER_AUTH_URL and BETTER_AUTH_SECRET (Cloudflare secrets) are available.
    const auth = await getAuthInstance(_runtimeEnv);

    if (url.pathname === "/auth/sign-in" && (request.method === "GET" || request.method === "HEAD")) {
      return renderSignInPage();
    }
    if (url.pathname === "/auth/consent" && (request.method === "GET" || request.method === "HEAD")) {
      return renderConsentPage();
    }
    if (url.pathname === "/health") {
      return json({ status: "ok" });
    }
    if (url.pathname === "/mcp") {
      if (request.method === "OPTIONS") {
        return mcpHandler.fetch(request);
      }
      if (request.method !== "POST") {
        return new Response("Method Not Allowed", {
          status: 405,
          headers: { Allow: "POST, OPTIONS" },
        });
      }
      return getProtectedMcpInstance(auth, _runtimeEnv)(request);
    }

    return auth.handler(request);
  },
};
