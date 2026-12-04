# Frontend UI/UX Standard — Calm Utility for MCP Apps

**Status:** Mandatory for UI work.  
**Applies to:** React MCP Apps in Steps 09 and 19, and the Step 21 capstone if it includes a UI.  
**Design goal:** A friendly, calm, clear interface that feels polished and distinctive without visual noise. A user should understand the screen quickly and feel comfortable working in it.

> This is a project design standard, not a replacement for the official MCP Apps specification or the active step requirements. Use standard `@modelcontextprotocol/ext-apps` APIs and keep the UI portable across Claude and ChatGPT. Do not introduce ChatGPT-only `window.openai` APIs, a self-hosted frontend framework, or another component platform unless the active official step explicitly requires it and a portable fallback is preserved.

## 1. First identify what surface is being built

The bootcamp is primarily a remote MCP server project, not a conventional website from Step 01 onward. Before Step 09, do not invent a frontend where the step asks only for MCP tools/resources. The main UI work is:

- Step 09: focused React widgets such as an orders table, sales chart and order form.
- Step 19: an intent-driven sales dashboard made from appropriate, composable widgets.
- Step 21: a new client-ready capstone product, whose UI must follow the actual client brief and core requirements.

MCP App views are delivered as `ui://` resources and rendered by a compatible host in a sandboxed iframe. They are not guaranteed to behave like a normal page opened directly at the MCP server's root URL.

## 2. Mandatory design process before coding

Before creating or changing components:

1. Read the active step README, its `What you will build`, official widget prompts, relevant submission checklist and prior-step UI implementation.
2. Identify the user, task, key information, primary action, secondary actions, data source, states and constraints.
3. Write a compact UI brief in the step's `NOTES.md`: purpose, component hierarchy, responsive behaviour, light/dark approach, and acceptance criteria.
4. Sketch the layout in text before implementing it. Map each region to a React component and data contract.
5. Reuse the existing component and token system when it is sound. Do not add a UI library or CSS framework without checking the official stack and current dependencies.
6. Implement a small vertical slice and visually inspect it before expanding the component set.

Do not start by generating an entire dashboard from one vague prompt.

## 3. Visual direction: calm, warm, precise

Use the provisional design direction **Calm Utility**:

- Warm, slightly tinted surfaces rather than stark white pages.
- Deep charcoal/green-black text rather than pure black.
- A muted sage/teal accent for primary actions and selected states.
- Restrained amber for warnings and restrained red for errors/destructive states.
- Clear spacing, quiet borders, modest corner radii, and strong information hierarchy.
- Friendly microcopy, direct labels and predictable controls.
- Minimal motion. No decorative animation that competes with the task.

Avoid: pure black full-screen backgrounds, pure white glare-heavy surfaces, neon accents, excessive gradients, glassmorphism, noisy shadows, tiny grey text, oversized hero headings, excessive pills/badges, decorative icons on every row, and layouts that look like a generic admin template without a clear task hierarchy.

The palette below is a **fallback design proposal**, not a mandate to override the host's design system. If the MCP host provides style variables, prefer them for host-owned surfaces and typography; use the project accent sparingly for identity and focus.

### Suggested fallback tokens

| Token | Light | Dark |
|---|---|---|
| App background | `#F3F6F2` | `#151D19` |
| Surface | `#FBFCFA` | `#1D2922` |
| Raised surface | `#F9FBF8` | `#25332B` |
| Main text | `#1D2A22` | `#EDF3EE` |
| Muted text | `#5E6D63` | `#B4C0B7` |
| Border | `#DCE5DD` | `#35463B` |
| Primary accent | `#3F765B` | `#91C5A2` |
| Accent subtle | `#E5F0E8` | `#263D30` |
| Info | `#416C87` | `#8FB9D2` |
| Warning | `#805A20` | `#E8BF75` |
| Danger | `#A54141` | `#E5A0A0` |

Do not copy these values blindly into every component. Define semantic CSS variables once (for example `--app-bg`, `--app-surface`, `--app-text`, `--app-muted`, `--app-border`, `--app-accent`, `--app-danger`) and consume them consistently. Verify contrast for the actual pairings. If the host's CSS variables are available, use them with tested fallbacks, e.g. `var(--color-background-primary, #F3F6F2)` and `var(--font-sans, system-ui, sans-serif)`.

## 4. Light and dark themes are both complete designs

- Support the host-provided theme through `McpUiHostContext` and the `onhostcontextchanged` lifecycle.
- Apply the initial host context after the app connects; do not rely only on `prefers-color-scheme`.
- If host theme is unavailable, use a sensible system preference fallback and a defined default.
- Update colors when the host changes theme without requiring a reload.
- Never hardcode a light-only white background or dark-only black foreground.
- Check cards, charts, tables, inputs, borders, focus rings, tooltips, skeletons, empty states and error states in both themes.
- Do not encode meaning by color alone. Pair status colors with text or icons.

## 5. Use host context and MCP Apps conventions correctly

- Read the host theme, available display modes, container dimensions, platform and safe-area insets when supplied.
- Use MCP Apps host CSS variables for supported host colors, typography and borders, with semantic fallbacks.
- Use host fonts when provided; keep robust system fallbacks.
- Respect container width and inline/fullscreen mode. Do not assume the view occupies the whole browser window.
- Start with inline UI. Request fullscreen only when the workflow genuinely needs space and the host declares that mode available.
- Respect safe-area insets where relevant.
- Use only the standard `@modelcontextprotocol/ext-apps` bridge and documented resource metadata. Keep business logic and authorization on the server.
- Treat the iframe as sandboxed: do not depend on host DOM access, cookies, local storage shared with the host, or arbitrary external network calls.
- Declare required network origins through the proper MCP App CSP metadata. Do not add broad wildcard domains to make a broken request work.

## 6. Layout and hierarchy

- One clear page/widget title, followed by a short contextual subtitle only when it adds meaning.
- Put the most important answer or action first. Secondary details should not compete with it.
- Use a consistent spacing scale: 4, 8, 12, 16, 24, 32 px. Use 16–24 px as the common card padding, adjusted for narrow widths.
- Use a small, consistent radius scale (for example 8, 12, 16 px); do not round everything into pills.
- Use borders and subtle surface changes before heavy shadows.
- Use a predictable type scale: readable body text around 14–16 px, labels not excessively small, and headings proportionate to the widget.
- Align table columns, numeric values and labels consistently. Format currency, date, quantity and percentages explicitly.
- Do not create excessive dashboard cards. Each widget must answer a real question or enable a real action.
- Do not duplicate the model's explanatory text or repeat information already present in the host conversation.

## 7. Responsive behaviour

MCP views can be embedded in narrow inline containers, mobile layouts and fullscreen surfaces. Design for the **actual container width**, not just the desktop monitor.

- Support a narrow layout down to approximately 320 CSS px without losing core content or controls.
- Use content-driven breakpoints; do not assume the host's viewport equals the browser viewport.
- Collapse multi-column layouts to one column as space narrows.
- Keep primary actions visible and reachable; move secondary actions into a clear overflow/disclosure pattern only when necessary.
- Tables may need a deliberately designed horizontal scroller when two-dimensional data is essential, but avoid making the whole widget scroll horizontally.
- Avoid fixed widths/heights that clip text, buttons, tooltips or forms.
- Let inline cards grow to content height; avoid nested scroll containers in compact cards.
- Test mobile and desktop separately; a desktop screenshot does not prove mobile responsiveness.

## 8. Interaction quality

Every visible control must have a real, working action.

- Buttons use clear verbs: “Create order”, “Retry”, “View details”. Avoid vague labels such as “Go” or “Submit” without context.
- Use one clear primary action. Keep secondary actions visually quieter.
- Prevent accidental double submission; show pending/disabled state while an action is in flight.
- Provide labels and helper text for form inputs, validation messages beside the field, and a concise summary of submission outcome.
- Confirm destructive or irreversible actions according to the server-side step requirements. A hidden button or UI confirmation is not authorization.
- Preserve user input when a recoverable server error occurs where safe.
- Show focus and hover states. Keyboard navigation must reach all interactive controls in a logical order.
- No dead links, placeholder buttons, fake counters, fake progress, or demo-only values in production evidence.

## 9. Required component states

For each data-backed widget, design and test:

1. **Loading:** meaningful skeleton or progress state; avoid flashing an empty white box.
2. **Success with data:** normal populated state.
3. **Empty:** explain that there is no data and give the next useful action when applicable.
4. **Error:** plain-language reason, safe detail, and a retry path when retry can help.
5. **Partial/degraded:** indicate what is missing without pretending the full result succeeded.
6. **Disabled/pending:** explain why an action is disabled or pending.
7. **Long content:** handle long names, many rows, large numbers, long translations and overflowing labels.

Do not conceal data or security errors by replacing them with a generic “No results”.

## 10. Charts, tables and data visualisation

- A chart must answer a question that a table or one number does not answer as well.
- Include a title or accessible description, units, time range, labels and clear zero/missing-data treatment.
- Use color palettes that work in light and dark themes and remain distinguishable without color alone.
- Avoid 3D charts, chartjunk, misleading axes, missing units, truncated labels and arbitrary decorative gradients.
- Provide a text summary or accessible tabular equivalent for important chart values.
- Tables need clear column headings, aligned numeric values, empty/error states, and sensible behaviour on narrow screens.
- Use real data returned by typed tool results. Never fabricate metrics to improve the screenshot.

## 11. Accessibility baseline

Target WCAG 2.2 AA where applicable:

- Normal text contrast at least 4.5:1; large text at least 3:1.
- Necessary non-text UI boundaries and graphical indicators at least 3:1 against adjacent colors.
- Visible keyboard focus; do not remove outlines without a clear replacement.
- Proper labels, roles, names and values; use semantic HTML.
- Status must not be communicated by color alone.
- Keep pointer targets comfortably large (prefer about 40–44 px when layout allows); do not deliberately make critical actions tiny.
- Respect reduced-motion preferences and avoid flashing/high-frequency animation.
- Text remains usable when resized and layout reflows without losing functionality.

A visual contrast checker or automated accessibility scan is helpful, but it does not replace keyboard and screen-reader spot checks.

## 12. Frontend implementation rules

- Use React and the exact official stack for the relevant step.
- Keep components small and cohesive: data presentation, form inputs, state handling and host bridge logic should have clear boundaries.
- Prefer semantic HTML and CSS tokens over custom controls.
- Keep styling in the project's chosen CSS approach; do not introduce a second styling system without approval.
- Do not use untrusted strings as HTML. Never use `dangerouslySetInnerHTML` for database/user/import text.
- Do not place auth, billing, tenant authorization, business calculations or sensitive logic in the widget. The server is authoritative.
- Avoid client-specific APIs. Capability-detect supported standard MCP Apps features and preserve plain-text/tool fallback.
- Avoid global CSS selectors that unintentionally affect the whole host iframe content.
- Bundle assets using the exact step's build pipeline. Make sure the output file names and resource URIs match what the server actually serves.
- Do not leave unused packages, dead components, mock values or preview-only routes in the submitted build unless the step explicitly asks for them.

## 13. Definition of done for UI work

A UI is not complete merely because TypeScript builds. It is `PASS` only when the applicable checks in `VISUAL_QA_AND_BROWSER_TESTING.md` pass, including:

- both light and dark theme review;
- narrow and wide container review;
- loading, empty, error, pending and success states;
- no clipped, overlapping, misaligned or invisible controls;
- actual control interactions verified;
- browser console and network/CSP errors reviewed;
- a real MCP host test in each required client (Claude and ChatGPT), with per-client limitations recorded;
- step-specific screenshots committed to the step folder before tagging.

If real-host visual testing is not available, label the UI `NOT VERIFIED` or `PARTIAL`; do not claim visual completion based on unit tests.

## References

- [MCP Apps overview](https://apps.extensions.modelcontextprotocol.io/api/documents/overview.html)
- [MCP Apps patterns: host context, theming, CSP and display modes](https://apps.extensions.modelcontextprotocol.io/api/documents/Patterns.html)
- [MCP Apps API](https://apps.extensions.modelcontextprotocol.io/api/)
- [ChatGPT UI guidelines](https://developers.openai.com/plugins/concepts/ui-guidelines)
- [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/)
