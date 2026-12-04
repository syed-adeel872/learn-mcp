# FDE Hackathon AI Engineering Kit

**Purpose:** A reusable, Kilo-first instruction and quality system for working on Panaversity's `learn-mcp` bootcamp without replacing its official rules.

## What this kit is — and is not

This kit adds project context, engineering rules, specialized skills, and a visual QA process. It does **not** contain a replacement implementation of the 21 bootcamp steps, does not provide solution code, and does not replace the official step prompts or checklists.

The official `AGENTS.md`, `CLAUDE.md`, `README.md`, `SUBMITTING.md`, step `README.md` files, and `.claude/skills/` remain authoritative and must not be overwritten.

## Important: keep the file you already downloaded

Do **not** delete `AI_CODE_READABILITY_AND_HUMAN_REVIEW.md` now. This kit includes the canonical copy under `PROJECT_DOCS/`. During installation, move your existing copy into `PROJECT_DOCS/` or replace it with the packaged copy after comparing them. Keep one canonical copy to avoid conflicting duplicates.

## Package contents

- `CONTEXT.md` — short project-wide context. Kilo discovers this file at the repository root.
- `PROJECT_STATE.md` — a factual, updateable record of current progress and unknowns. It deliberately does not claim any step is complete.
- `kilo.jsonc.example` — Kilo project configuration example that loads the human-review standard, always-on rules and skills path. Merge it; do not overwrite an existing config.
- `FIRST_KILO_VALIDATION_PROMPT.md` — one-time, read-only prompt to verify instruction/skill discovery before implementation.
- `MANIFEST.md` — exact archive file list.
- `PROJECT_DOCS/` — detailed reference standards for code readability, frontend/UI, visual verification, architecture, security, testing, workflow, and submission.
- `.kilo/rules/` — compact rules intended to load on every Kilo task through `kilo.jsonc`.
- `.agents/skills/` — task-specific Agent Skills. Kilo discovers this standard directory; full skill instructions should be loaded only when relevant.

## Installation into your `learn-mcp` fork

1. **Make a backup first.** Close Kilo tasks that are editing the repository. Confirm your Git working tree is clean or save your current work separately.
2. Extract this kit into a temporary folder. Inspect its file list.
3. Copy these paths into the root of your local `learn-mcp` fork, preserving folders:
   - `CONTEXT.md`
   - `PROJECT_STATE.md`
   - `PROJECT_DOCS/`
   - `.kilo/`
   - `.agents/`
4. Do not replace the official root `AGENTS.md`, `CLAUDE.md`, `README.md`, `SUBMITTING.md`, any step `README.md`, or `.claude/skills/`.
5. Compare the existing `AI_CODE_READABILITY_AND_HUMAN_REVIEW.md` you downloaded with `PROJECT_DOCS/AI_CODE_READABILITY_AND_HUMAN_REVIEW.md`. Keep the packaged canonical copy under `PROJECT_DOCS/`; remove the duplicate only after verifying the copy is present.
6. Check whether `kilo.jsonc` already exists:
   - If it does **not** exist, copy `kilo.jsonc.example` to `kilo.jsonc`.
   - If it **does** exist, merge the `instructions` entries and `.agents/skills` path into it. Preserve every existing setting. Do not overwrite it wholesale.
7. Restart/reload Kilo or start a genuinely new task/session so project instructions are discovered again.
8. Run `FIRST_KILO_VALIDATION_PROMPT.md` in a new Kilo task. It is read-only and must not start implementation.
9. Verify the installation using the checks in `PROJECT_DOCS/DEVELOPMENT_WORKFLOW.md`, section **Kilo configuration verification**.
10. Review the Git diff yourself. These are instruction files, not a reason to auto-commit or push. Follow the bootcamp's human-in-the-loop Git process.

## Kilo configuration included

`kilo.jsonc.example` lists the rules in a fixed order. It does not grant shell, database, deployment, or Git permissions. You must still use Kilo's permission controls. A Markdown instruction such as “never push” is not a technical permission boundary.

Kilo's current documentation says it discovers `AGENTS.md`, `CLAUDE.md`, and `CONTEXT.md`; additional rule files can be loaded from the `instructions` array in `kilo.jsonc`. Skills are discovered by metadata and loaded in full when the model decides a skill clearly applies. See the official links in `PROJECT_DOCS/DEVELOPMENT_WORKFLOW.md`.

## Kilo is the primary agent; one compliance caveat

The hackathon announcement says participants write the code with Claude as coding partner, while the zero-cost guide also describes OpenCode/Codex routes. This kit is Kilo-first because that is the tool you use. **Do not assume Panaversity has explicitly approved Kilo as an equivalent workflow.** Ask the organizer if the named Claude workflow is a strict eligibility requirement. Do not misrepresent which agent/model produced the work. Whatever tool is used, preserve the official requirements, your own understanding, your review, and the evidence.

## Before implementation starts

Complete Step 00 readiness checks, inspect the current fork and confirm the Kilo setup. The agent must not start a bootcamp step just because this kit has been installed. The current step, available time, accounts, free-plan limits, and unresolved decisions must be written into `PROJECT_STATE.md` from verified information.

## Frontend scope

The bootcamp does not build a conventional standalone frontend from Step 01 onward. The main UI work appears in the React-based MCP Apps widgets (especially Steps 09 and 19) and the Step 21 capstone. These views render inside compatible AI hosts, commonly in sandboxed iframes. They must be designed for host-provided theme and container context, not only for a developer's local browser tab.

The frontend standards in `PROJECT_DOCS/FRONTEND_UI_UX_STANDARD.md` and `PROJECT_DOCS/VISUAL_QA_AND_BROWSER_TESTING.md` are therefore deliberately MCP-App-aware.
