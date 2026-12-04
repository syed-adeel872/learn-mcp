# Frontend Quality — Always On for UI Work

- Read `PROJECT_DOCS/FRONTEND_UI_UX_STANDARD.md` and `PROJECT_DOCS/VISUAL_QA_AND_BROWSER_TESTING.md` before any UI edit. Load `frontend-mcp-app-design` and/or `visual-qa-browser-testing` when relevant.
- Do not invent a standalone frontend in a step that only requires an MCP server. The main UI work is MCP Apps in Steps 09, 19 and a possible Step 21 capstone UI.
- Build portable React MCP Apps using the official standard `@modelcontextprotocol/ext-apps` bridge. Do not base the UI on ChatGPT-only APIs or a separate self-hosted chat frontend.
- Respect host theme, width, platform, safe areas, display-mode availability, CSS variables, sandbox and CSP. Do not assume a full browser viewport.
- Use the calm, warm, readable visual direction in the frontend standard. Light and dark themes must both work; avoid stark white/black, low contrast, excessive decoration and tiny controls.
- Design loading, empty, error, pending, success and long-content states.
- Every visible control must work. Keep authorization and business rules on the server.
- A green build/unit test is not visual proof. Inspect screenshots, console/network/CSP errors, responsive widths, both themes, and real Claude/ChatGPT host rendering as required.
- If browser/host visual testing was not performed, report `NOT VERIFIED` or `PARTIAL`—never claim the UI is finished.
