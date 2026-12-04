# Visual QA and Browser Testing — Mandatory UI Release Gate

**Purpose:** Prevent the recurring failure where the agent reports green builds/tests but the real UI is white, broken, clipped, unstyled, or unusable when the owner opens it manually.

## 1. Why a separate visual gate is necessary

A TypeScript check proves type compatibility. A unit test proves the behaviour it actually exercises. Neither proves that CSS loaded, the widget bundle was served under the expected `ui://` resource, the iframe received host context, a CSP rule allowed an asset, or that the result looks correct in ChatGPT/Claude. Visual correctness needs browser/host evidence.

MCP Apps are rendered by hosts inside sandboxed iframes. Opening the MCP server's base local URL may not display the widget at all. The widget is exposed by an MCP tool/resource and is fetched/rendered through a compatible host. Use the exact step's development instructions and MCP Inspector for protocol checks, then the actual target clients for real rendering.

## 2. The required test layers

1. **Static/build:** TypeScript typecheck, lint (if configured), widget bundling, no missing output modules.
2. **Component/browser preview:** run the exact local preview/test harness if the step provides one. Check computed styles and actual rendered output.
3. **MCP protocol:** run the server and inspect tool/resource metadata and widget resource through MCP Inspector or the prescribed MCP client.
4. **Real host:** connect the deployed/local server to Claude and ChatGPT as the official step requires; test actual iframe render and bridge interactions.
5. **Responsive/theme:** inspect both light and dark themes at narrow, medium and wide widths.
6. **Regression:** repeat the relevant checks after each UI change and before creating the step tag.

Do not substitute one layer for another.

## 3. Mandatory visual test matrix

Use real available host/browser tooling. Suggested viewport widths are test targets, not assumptions about each host's exact iframe dimensions.

| View | Width | Theme | What to inspect |
|---|---:|---|---|
| Narrow mobile | 320–375 px | Light | No clipped title, form, button, table labels or content; controls stack clearly |
| Narrow mobile | 320–375 px | Dark | Same checks; readable contrast and visible borders/focus |
| Medium | 768 px | Light + dark | Cards/grid collapse gracefully; table/chart fits |
| Wide | 1024–1280 px | Light + dark | Clear hierarchy, balanced whitespace, no excessively stretched text or card widths |
| Host inline | Actual host width | Light + dark if available | Compact height, no nested scrolling, no control clipping |
| Host fullscreen | Only if supported and needed | Light + dark | Layout expands correctly; return/close controls respect host |

## 4. Before and after screenshots

For each meaningful UI change:

- Capture a screenshot of the actual rendered UI before and after the change when a previous UI exists.
- For a new widget, capture its final populated state and at least one important empty/loading/error state when the step requires evidence or when those states are central to the workflow.
- Keep screenshots free of private chats, email addresses, tokens, API keys, customer data or unrelated personal information.
- Do not fabricate data or edit screenshots to hide defects.
- Add the official required client screenshots (`claude.png`, `chatgpt.png`, plus clearly named additional screenshots if needed) to the step folder before making the final tag.

If browser screenshot tooling is unavailable to the agent, the agent must say `NOT VERIFIED` and give the owner a precise manual test route. Do not claim that a screenshot was inspected when it was not.

## 5. Actual browser/host inspection checklist

### Layout and styling

- [ ] Correct font, sizes, weights, spacing and component borders are visible.
- [ ] Background and surface colors are theme-appropriate; no unexpected all-white/all-black screen.
- [ ] CSS and bundled assets actually load; no unstyled HTML fallback.
- [ ] No content overlap, clipping, off-screen controls, horizontal page scroll, or unexplained large blank regions.
- [ ] Cards and forms fit the available host container.
- [ ] Long customer names, product labels, numbers, currency and dates do not break the layout.
- [ ] Charts have readable labels, axes, units and legend.

### Interaction

- [ ] Every button has a real action.
- [ ] Inputs accept valid data and reject invalid data with field-level feedback.
- [ ] Submitting prevents accidental duplicate writes.
- [ ] Pending/disabled state appears while work is running.
- [ ] Successful action updates or confirms the correct state.
- [ ] Recoverable error presents a useful retry path.
- [ ] Keyboard navigation order is logical and focus is visible.

### Theme and host context

- [ ] Initial host theme is applied after bridge connection.
- [ ] Theme changes are handled while the widget remains open.
- [ ] Host CSS variables are used with tested fallbacks.
- [ ] Fonts and safe-area insets are respected when provided.
- [ ] Inline/fullscreen mode is capability-checked; unsupported mode is not assumed.

### Console and network

- [ ] No uncaught JavaScript/React errors.
- [ ] No missing CSS/JS asset, MIME-type error, failed module load or failed widget resource read.
- [ ] No CSP refusal for a required resource. If a request is required, add only its exact allowed origin under the proper MCP App CSP metadata.
- [ ] No unsafe external request, leaked token, or unapproved network origin.
- [ ] No React key warnings or accessibility-breaking console warnings.

## 6. MCP App-specific diagnostic sequence for a blank/unstyled widget

Do not randomly change CSS. Diagnose in this order:

1. Confirm the server is running and the correct step's `/mcp` endpoint is being used.
2. Confirm the expected tool is registered and its metadata points to the exact `ui://` resource URI.
3. Confirm the resource read succeeds and returns the expected MIME type/content.
4. Confirm the widget build script ran and the generated bundle exists at the path imported/served by the Worker.
5. Check that the HTML references the correct bundled assets. Avoid paths that only work on the developer's machine.
6. Inspect browser console/network output for failed module, CSS, MIME or CSP requests.
7. Confirm the host bridge initializes and initial host context is read after connection.
8. Compare standalone preview with the real host. A standalone preview is not proof of host integration.
9. Test the same resource in Claude and ChatGPT and record client-specific differences.
10. Make the smallest root-cause fix; rebuild; rerun all applicable checks.

Possible causes include: the widget bundler output filename changed, the server still serves an old path, CSS was not included in the self-contained bundle, the resource URI differs, the host sandbox blocked an undeclared resource, an unsupported host-only API was called, or the code assumed a full browser viewport.

## 7. Automated visual testing

- Reuse the repository's existing test and browser tooling first.
- If Playwright or another browser harness is already installed, add targeted component/visual checks to it.
- Do not install Playwright, Storybook, a design system, or another large package automatically. First explain the benefit, package size/cost/maintenance impact, and the alternative. Ask approval if it materially changes the stack.
- Visual snapshots are useful regression evidence but do not replace manual review in the real host. The host iframe and bridge are not fully represented by a static screenshot test.
- Avoid brittle snapshots that fail on harmless host differences; assert key content, layout boundaries and critical interactions.

## 8. Required visual QA report

After UI implementation, report:

- Widget/resource URI and route used.
- Local build/preview command and actual outcome.
- Host(s) tested: Claude, ChatGPT, MCP Inspector, or unavailable.
- Viewports and themes tested.
- Screenshot file paths.
- Console/network/CSP errors found and resolved.
- Interaction paths tested.
- Remaining gaps labelled `PARTIAL`, `BLOCKED` or `NOT VERIFIED`.

A UI is `PASS` only when required checks succeed. “Build passed” is not a visual QA result.
