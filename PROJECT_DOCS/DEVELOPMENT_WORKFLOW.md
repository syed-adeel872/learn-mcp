# Development Workflow — Kilo-First, Human-Approved

## 1. Why this workflow exists

The goal is not to make the AI type faster. The goal is to make changes planned, reviewable, reproducible, secure and understandable. Follow the official Panaversity AI Method and the active step's prompts/checklist.

## 2. Kilo instruction loading

Current Kilo documentation describes these project instruction sources:

- `AGENTS.md` — primary standard instruction file;
- `CLAUDE.md` — compatibility instruction file;
- `CONTEXT.md` — project context;
- extra instruction files loaded using the `instructions` array in `kilo.jsonc`;
- project skills discovered in supported skill directories and loaded on demand.

This kit therefore:

- leaves official root `AGENTS.md` and `CLAUDE.md` untouched;
- adds root `CONTEXT.md`;
- adds concise always-on `.kilo/rules/*.md` files loaded by `kilo.jsonc`;
- stores detailed reference standards under `PROJECT_DOCS/`;
- stores specialized skills under `.agents/skills/`.

Kilo's skill loading is intentionally on-demand: it discovers skill metadata first, then the model loads a full `SKILL.md` when its description clearly matches the task. Make descriptions precise; do not write one vague skill that claims to cover everything.

## 3. Kilo configuration verification

After merging `kilo.jsonc.example`:

1. Check the installed Kilo version in the extension UI and/or CLI (`kilo --version` if that CLI is installed). Record the actual version in `PROJECT_STATE.md`.
2. Confirm the project root opened in Kilo is the root of the local `learn-mcp` clone, not a subfolder or parent folder.
3. Start a new task/session after configuration changes.
4. Ask Kilo to identify the project instruction files and summarize the non-negotiable preflight and Git restrictions. Treat its answer as a sanity check, not cryptographic proof of instruction loading.
5. Ask it to discover the skill names/descriptions for `task-preflight`, `frontend-mcp-app-design`, and `visual-qa-browser-testing`; request that it load the relevant skill and explain its workflow without editing files.
6. Run a harmless test task in Plan/Architect mode: “Inspect the current active step, do not edit anything, report the files and acceptance criteria you must read before a UI change.” Compare its report against official files and the kit.
7. Verify actual Kilo permissions: ensure it cannot silently push to GitHub, expose secrets, create paid cloud resources or delete remote data. Instructions do not enforce these permissions.
8. If the expected files/skills are not discovered, stop and inspect the actual Kilo version/config schema. Do not keep coding under the assumption that rules loaded.

Kilo docs can change. Use the current official docs before editing the config if the installed release differs:

- [Kilo custom instructions](https://kilo.ai/docs/customize/custom-instructions)
- [Kilo custom rules](https://kilo.ai/docs/customize/custom-rules)
- [Kilo skills](https://kilo.ai/docs/customize/skills)

## 4. Task loop

For each task:

### A. Preflight

Load `task-preflight`. Identify the current step, read sources and notes, inspect code/Git state, identify risk and acceptance criteria. Provide a concise read/plan report. No changes yet.

### B. Plan

- Write the intended behaviour and out-of-scope boundaries.
- Map affected components/files and dependencies.
- Identify security/data-flow invariants.
- Define tests and expected outputs before implementation.
- State any human action required (account setup, credentials, dashboard click, GitHub Desktop, live host test).
- Wait for explicit approval for high-risk or externally visible work.

### C. Implement incrementally

- Work in small, reviewable changes.
- Follow the official step prompt order.
- Do not refactor unrelated files.
- Keep generated and source files distinct.
- Explain non-obvious code decisions and update the step's `NOTES.md` as the work proceeds.

### D. Verify

Run the exact checks that prove the acceptance criteria. For UI changes, use `visual-qa-browser-testing`. For security/tenant changes, use `security-tenant-isolation-review`. For evaluation work, use `testing-evaluation`.

### E. Review and teach back

Use `code-review-teachback`. Review the complete diff; get independent second-AI review where official method requires it. Explain the important flow in Roman Urdu. The owner must be able to explain the relevant code in their own words before milestone defence.

### F. Human Git decision

The agent may inspect `git status` and diffs. The user reviews the GitHub Desktop Changes tab and performs commit, tag, push and submission according to the official instructions. Never create a tag before all required evidence is committed.

## 5. Kilo modes and permissions

- Use Plan/Architect mode for discovery, architecture, estimates and read-only review.
- Use Code mode only after the plan is understood and approved.
- Use Debug mode to diagnose a specific reproduced failure, not to rewrite the application blindly.
- Keep command/file permissions narrow. Sensitive or irreversible operations need explicit user approval.
- Do not grant unrestricted access just because a prompt says “be safe”.
- Do not let the agent change billing plan, enter payment details, create paid resources, use Stripe live mode, delete deployed resources, rotate production credentials, or push commits without explicit human control.

## 6. Step notes and project state

At the beginning of a step, create or update the step's own `NOTES.md` using the official checklist. `PROJECT_STATE.md` tracks cross-step facts only. Do not turn either into an unstructured chat transcript.

Record actual:

- current step and done criteria;
- architecture/design decisions and alternatives;
- commands and versions;
- test results and failures;
- deployment URL, resource IDs (non-secret), screenshots and tags;
- limitations, manual actions and what was not verified;
- the reflection lines required by the official bootcamp.

Never put passwords, tokens, API keys, connection strings, private user content or `.dev.vars` contents into notes.

## 7. Human understanding protocol

After each non-trivial change, explain:

1. Which files changed and why.
2. One request/data flow from input to output.
3. What authentication and tenant context are used.
4. Which test proves the main property.
5. What may fail and how the error is handled.
6. What the owner should understand for defence.

Do not dump a line-by-line narration. Explain concepts at the level needed to inspect and defend the implementation. When the owner is unclear, explain with a small example and let them ask questions. Do not pretend a generated explanation proves understanding.

## 8. OpenCode compatibility (optional)

The user currently uses Kilo. Do not spend time setting up OpenCode unless asked. If OpenCode is used later, verify its current `AGENTS.md` and `opencode.json` instruction loading behaviour and configure the extra reference documents deliberately. Do not assume that OpenCode automatically reads Kilo's `kilo.jsonc`.
