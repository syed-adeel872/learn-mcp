# Project Context — Panaversity FDE Hackathon

This repository is the user's own fork of Panaversity's `learn-mcp`, the CCDV-F Bootcamp Part I. The hackathon challenge is the 21 build steps (01–21). Step 00 is a readiness check, not one of the 21 graded build steps. Steps 22–24 are optional exam-preparation steps and are not part of hackathon judging.

## User and workflow context

- Primary coding agent: **Kilo**. OpenCode is optional, not the default.
- The user is AI-assisted and wants to understand, inspect, test, and defend the code; do not equate successful generation with successful engineering.
- Explain meaningful changes in **Roman Urdu**. Keep source code, identifiers, commit messages, and repository documentation in clear technical English unless asked otherwise.
- The user wants direct, evidence-based advice. State uncertainty, blockers, and failed checks plainly.
- The agent must never commit, tag, push, create paid resources, change account plans, enter payment details, or use live payment credentials on the user's behalf. The user controls GitHub Desktop actions and account/payment actions, following the official bootcamp workflow.

## Authority and precedence

1. Direct maintainer/hackathon instructions and current official Panaversity requirements.
2. Root `AGENTS.md` and `CLAUDE.md` from Panaversity (do not overwrite them).
3. The active step's official `README.md`, its build prompts, prerequisite steps, and submission checklist.
4. `SUBMITTING.md` and the official Panaversity AI Method.
5. Current official vendor/protocol documentation for version-sensitive APIs.
6. This kit's `PROJECT_DOCS/`, `.kilo/rules/`, and `.agents/skills/`.

If two sources conflict, stop, report the exact conflict and source paths, and do not silently choose the convenient instruction. The official step prompt wins over a generic third-party skill when the bootcamp says so. Never edit official bootcamp instructions or vendored `.claude/skills/` without a maintainer request.

## Project north star

Build a real, secure, multi-tenant remote MCP product using the exact stack and step sequence prescribed by the bootcamp. The product must work through standard MCP/MCP Apps interfaces in Claude and ChatGPT. The user must be able to explain the important architecture, data flow, security boundaries, and evidence.

## Mandatory preflight for every task

Before any code/config/schema/test/deployment/documentation change, use the `task-preflight` skill and:

1. Identify the task and current step.
2. Read official root `AGENTS.md`, this `CONTEXT.md`, `PROJECT_STATE.md`, the active step README (including all relevant prompts and the complete submission checklist), current `NOTES.md`, prerequisite step notes/code, and any relevant official docs.
3. Read `PROJECT_DOCS/AI_CODE_READABILITY_AND_HUMAN_REVIEW.md` and applicable always-on rules.
4. Load only the specialized skills relevant to the requested task; do not claim to have read a skill unless its full content was actually loaded.
5. Inspect Git status, current diff, relevant files, actual scripts, environment bindings, and versions before editing.
6. Report sources read, existing behavior, requirements, risks, proposed changes, verification plan, and unknowns before implementation.
7. For high-risk changes, require explicit human approval before execution.

If a required file or context is unavailable, report it and stop the affected work. Do not invent project state.

## Required engineering behavior

- Plan first. Make the smallest complete change that satisfies the step.
- Follow the official TypeScript, Zod, Cloudflare Workers, MCP SDK v2, Better Auth, D1, Neon, Hyperdrive, pgvector, React, Durable Objects, Queues, Workflows, Vitest, Stripe-test-mode stack exactly as mapped by `AGENTS.md` and each step README. Do not introduce another framework, database, auth provider, host, or language without an explicit project need and approval.
- Preserve a stateless MCP handler using the official `createMcpHandler` approach; do not reintroduce deprecated `McpAgent` patterns.
- Treat tenant isolation, server-side authorization, secret management, and untrusted tool/UI content as security boundaries—not prompt instructions.
- Tests, type checks, live MCP calls, client checks, and screenshots are separate kinds of evidence. Green unit tests do not prove UI quality or host compatibility.
- Frontend work must obey `PROJECT_DOCS/FRONTEND_UI_UX_STANDARD.md` and `PROJECT_DOCS/VISUAL_QA_AND_BROWSER_TESTING.md`.
- A task is `PASS` only with evidence. Otherwise label it `PARTIAL`, `BLOCKED`, or `NOT VERIFIED`.
- The human reads the diff, understands the relevant flow, and approves Git actions.

## Hackathon timing snapshot (must be re-verified)

The user previously set a personal target of 11 December 2026. The official announcement states 13 December 2026, 11:59 PM PKT. These are different dates. Check the current date/time and the active submission form before making scheduling decisions. Do not imply that the personal target changes the official deadline.

## Current state

`PROJECT_STATE.md` is the source of truth for current progress. Do not assume any step, account setup, tool version, deployment, or judge clarification has happened unless it is recorded there with evidence.
