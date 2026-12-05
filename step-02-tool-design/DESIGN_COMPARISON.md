# Bad vs. Good Tool Design Comparison

## Bad Design: `do_stuff` (src/bad-design.ts)

| Aspect | Bad Design | Why It Fails |
|--------|-----------|--------------|
| **Name** | `do_stuff` | Vague, gives the model no signal about what the tool does. Clients that search tools by keyword will never match it to a user's request. |
| **Description** | None | The model reads descriptions to decide when to call a tool. Without one, the model has no guidance. |
| **Input schema** | `action: string`, `data: any` | No constraints. Any action string passes, any data value passes. Invalid calls fail only at runtime, not at the schema boundary. |
| **Annotations** | None | The host cannot tell if this tool reads data, creates data, or deletes data. No confirmation prompts, no permission distinctions. |
| **Granularity** | One tool for everything | A harmless "list" action shares the same schema and annotations as a destructive "delete" action. The host treats them identically. |

## Good Design: Notes toolset (src/index.ts)

| Tool | Name | Description | Schema | Annotations |
|------|------|-------------|--------|-------------|
| List | `list_notes` | "List all saved notes, newest first. Returns note IDs, titles, tags and previews." | Empty object (no input needed) | `readOnlyHint: true` |
| Get | `get_note` | "Get the full content of a single note by its ID." | `note_id: string` (required, min 1) | `readOnlyHint: true` |
| Create | `create_note` | "Create a new note with a title, body and optional tags." | `title` (1-200 chars), `body` (1-5000 chars), `tags` (optional array) | `readOnlyHint: false`, `destructiveHint: false` |
| Delete | `delete_note` | "Delete a note by its ID. This cannot be undone." | `note_id: string` (required, min 1) | `readOnlyHint: false`, `destructiveHint: true` |

## Why the good design wins

1. **Names are search keys**: `list_notes`, `get_note`, `create_note`, `delete_note` use the words a user would say ("list my notes", "get the note", "create a note", "delete the note"). `do_stuff` matches nothing.

2. **Descriptions are prompts**: Each tool's description tells the model exactly when to use it. The bad design has no description, so the model never knows to call it.

3. **Schemas are guardrails**: Zod schemas constrain inputs — required fields, string length limits, optional fields. Invalid calls fail early with clear errors instead of silently failing at runtime.

4. **Annotations enable host safety**: `readOnlyHint` tells hosts a tool is safe to call without confirmation. `destructiveHint` on `delete_note` tells hosts to ask before executing. The bad design has no annotations, so hosts cannot protect users.

5. **Proper granularity**: Separate tools for read vs. write operations mean hosts can apply different permissions. A "list" call and a "delete" call are treated differently by the host. The bad design lumps them together.
