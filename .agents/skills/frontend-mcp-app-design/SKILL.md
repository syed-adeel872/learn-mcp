---
name: frontend-mcp-app-design
description: Use when designing, implementing, refactoring, or reviewing React UI widgets for MCP Apps, especially Panaversity steps 09, 19, or 21. Covers task-first layout, accessible interactions, host-aware light/dark themes, responsive iframe containers, and portable @modelcontextprotocol/ext-apps integration.
compatibility: Kilo Code / Agent Skills compatible agents
---

# Frontend MCP App Design

## 1. Read first

- `PROJECT_DOCS/FRONTEND_UI_UX_STANDARD.md`
- `PROJECT_DOCS/VISUAL_QA_AND_BROWSER_TESTING.md`
- `PROJECT_DOCS/AI_CODE_READABILITY_AND_HUMAN_REVIEW.md`
- The active step README and its full submission checklist.
- Existing widget source, build scripts, `ui://` resource registration, types and tests.
- Official MCP Apps `build-mcp-app` skill and current `@modelcontextprotocol/ext-apps` docs.

Do not invent a standalone web app when the step asks for MCP widgets. Confirm the current step actually requires UI.

## 2. Begin with a design brief, not JSX

Write down:

- user persona and task;
- what the user must understand at a glance;
- primary action and any secondary action;
- data contract and source of truth;
- authorization assumptions (the server must enforce them);
- loading, populated, empty, error, pending, disabled and long-content states;
- host inline/fullscreen behaviour;
- light/dark and narrow/wide requirements;
- acceptance criteria and screenshots required.

Create a text wireframe/component map. Keep the widget focused. Use a table, chart or form only when it materially helps the task.

## 3. Follow the design language

Use the “Calm Utility” direction from the frontend standard: warm muted surfaces, clear typography, modest borders/radii, a restrained sage/teal accent, readable status colours, and a clean information hierarchy. Avoid visual noise and generic dashboard clutter.

Use semantic CSS tokens. Respect host-provided styles first, with tested fallbacks. Both themes must be intentionally designed; do not invert colours mechanically or force pure white/black.

## 4. Use the standard MCP Apps host bridge

- Use the official `@modelcontextprotocol/ext-apps` APIs and standard `ui://` resources.
- Check host context for theme, CSS variables, fonts, display mode, available modes, dimensions and safe-area insets when available.
- Apply initial host context after connection and subscribe to context changes; do not only check theme once at page load.
- Start with inline UI. Request fullscreen only when supported and useful.
- Preserve a non-UI text/tool fallback where the bootcamp requires portability.
- Do not assume access to host DOM, cookies, local storage or arbitrary network access.
- Do not introduce ChatGPT-only `window.openai` APIs or a custom chat frontend as the shared foundation.
- Declare only required CSP network/resource domains in the correct MCP resource metadata. Diagnose CSP failures instead of adding broad wildcards.

## 5. Component and interaction rules

- Use semantic React/HTML elements, clear labels and accessible names.
- Use typed props/data contracts. Keep rendering separate from domain calculations and server authorization.
- Every visible button/control must work; no placeholder actions.
- Prevent double submit and show pending state.
- Preserve form input when a safe recoverable error occurs.
- Use field-level validation feedback and clear outcome messages.
- Keep inline cards simple: no deep navigation, unnecessary tabs or nested scrolling. Keep actions focused.
- Do not use `dangerouslySetInnerHTML` for user/database/import text.
- Use charts only where they answer a meaningful question; include readable units/labels and a textual summary.

## 6. Implementation plan

Before coding, state the component hierarchy, data flow, files to change, bundle output path, `ui://` URI and tests. Then:

1. Build the smallest working component using real typed data shape.
2. Add states and accessible interactions.
3. Integrate the MCP Apps bridge and host context.
4. Bundle the UI using the active step's build command.
5. Verify that the Worker imports/serves the generated output at the exact resource URI.
6. Run typecheck, component tests and actual visual QA.

Do not add dependencies or alter the stack without explaining why and requesting approval if significant.

## 7. Acceptance criteria

Use the full checklist in `FRONTEND_UI_UX_STANDARD.md` and `VISUAL_QA_AND_BROWSER_TESTING.md`. At minimum, test:

- light and dark theme;
- narrow (320–375px), medium and wide container widths;
- populated, empty, loading and error states;
- all visible interactions;
- browser console/network/CSP and bundle loading;
- real host rendering in Claude and ChatGPT as required by the step;
- screenshots of the current step, not reused screenshots.

A successful `npm run build` or test suite is not visual approval. If real-host rendering was not checked, report `NOT VERIFIED` or `PARTIAL`.
