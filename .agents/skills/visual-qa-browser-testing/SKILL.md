---
name: visual-qa-browser-testing
description: Use after any frontend/UI/CSS/widget change, before accepting a React MCP App, or when a local URL/iframe renders blank, unstyled, clipped, misaligned, or differently in Claude and ChatGPT. Performs browser/host visual checks, responsive and theme inspection, interaction checks, and console/network/CSP diagnosis.
compatibility: Kilo Code / Agent Skills compatible agents
---

# Visual QA and Browser Testing

## Read first

- `PROJECT_DOCS/VISUAL_QA_AND_BROWSER_TESTING.md`
- `PROJECT_DOCS/FRONTEND_UI_UX_STANDARD.md`
- Active step README and the step-specific screenshot requirements.
- Current MCP App resource registration, build config, host bridge and bundle outputs.

## Do not confuse a server URL with the widget UI

MCP Apps are `ui://` resources rendered by compatible hosts. A local Worker root URL may return no page. First confirm the correct MCP endpoint/tool/resource. Use the step's preview harness only as one layer; a preview alone does not prove host rendering.

## Test sequence

1. Inspect `git status`, existing screenshots and current build scripts.
2. Run the widget build/typecheck and confirm generated JS/CSS/assets exist at the paths the server actually imports/serves.
3. Start the local MCP server using the exact step command. Record the endpoint/resource URI.
4. Use MCP Inspector to inspect tools/resource metadata and confirm the widget resource can be read.
5. Use an existing browser preview/test harness if available. Do not install a new browser framework without a justified plan and approval.
6. Inspect real rendering in Claude and ChatGPT as required. If only one host is accessible, record the other as not verified.
7. Inspect light/dark, widths 320–375px, 768px and 1024–1280px (or nearest meaningful host sizes), and inline/fullscreen modes only when applicable.
8. Exercise every visible control, form validation, pending state, successful action and recoverable error.
9. Inspect console and network for JS errors, React warnings, missing CSS/JS, wrong MIME type, failed resource reads and CSP violations.
10. Capture genuine screenshots of the actual step's UI. Crop private content, never fabricate or reuse evidence.
11. Fix root causes, rebuild, and rerun the complete affected matrix.

## Blank/unstyled UI diagnosis order

Check in this order, without random CSS edits:

1. Is the correct Worker and `/mcp` endpoint running?
2. Is the intended tool registered?
3. Does its `_meta.ui.resourceUri` exactly match the registered `ui://` resource URI?
4. Can the MCP host/Inspector read the resource with expected MIME type?
5. Was the widget build actually run? Are all output modules produced?
6. Does the Worker import/reference the correct bundle file?
7. Are CSS and assets included/served? Are paths relative to the actual resource rather than the developer's machine?
8. Did the sandbox block a network or asset request because CSP was missing/incorrect?
9. Did the bridge initialize and did the UI apply host theme/context?
10. Does the issue occur in preview only, Claude only, ChatGPT only, or all hosts?

Do not fix a missing bundle by adding an unrelated framework. Fix the root path/build/resource/CSP issue.

## Output format

Report:

- endpoint, tool and `ui://` URI checked;
- build command and actual outcome;
- MCP Inspector outcome;
- host(s), version if known, viewport and theme checked;
- interactions tested;
- console/network/CSP errors and root cause;
- screenshot paths;
- status `PASS`, `PARTIAL`, `BLOCKED` or `NOT VERIFIED`.

Never declare visual QA PASS if you only ran unit tests or inspected source code.
