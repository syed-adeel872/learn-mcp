# Project State — Update With Verified Facts Only

> This file is a working memory record, not a place for guesses. The agent must update it after material decisions and verified milestones. Never mark a step complete without evidence.

## Snapshot

- Last updated: `NOT RECORDED`
- Repository fork URL: `NOT CONFIRMED`
- Local repository path: `NOT CONFIRMED`
- Primary coding agent: `Kilo (user preference; installed version must be checked)`
- Kilo version: `NOT VERIFIED`
- Node.js version: `NOT VERIFIED`
- npm version: `NOT VERIFIED`
- Git version: `NOT VERIFIED`
- Wrangler version: `NOT VERIFIED`
- Personal target date: `11 December 2026 (user-stated; reconfirm if schedule changes)`
- Official deadline: `13 December 2026, 11:59 PM PKT (verify against live form before submission)`

## Current phase

`PREPARATION / NOT VERIFIED`

## Step status

| Step | Status | Evidence / URL / tag | Open issues |
|---|---|---|---|
| 00 Readiness | NOT VERIFIED | | |
| 01–21 | NOT STARTED / NOT VERIFIED | | |

Use only: `NOT STARTED`, `IN PROGRESS`, `PASS`, `PARTIAL`, `BLOCKED`, `NOT VERIFIED`.

## Accounts and services

| Service | Account/project | Plan | Free-plan limit checked on | Secrets configured? | Notes |
|---|---|---|---|---|---|
| GitHub | NOT CONFIRMED | | | N/A | |
| Cloudflare | NOT CONFIRMED | | | NOT VERIFIED | |
| Neon | NOT CONFIRMED | | | NOT VERIFIED | |
| Anthropic/Claude | NOT CONFIRMED | | | NOT VERIFIED | |
| ChatGPT | NOT CONFIRMED | | | NOT VERIFIED | |
| Stripe | NOT CONFIRMED | Test mode only when needed | | NOT VERIFIED | |

## Decisions

| ID | Date | Decision | Reason/source | Revisit condition |
|---|---|---|---|---|
| D-001 | 2026-12-04 | Kilo is the user's preferred primary coding agent; keep official bootcamp requirements authoritative | User preference + official repo workflow | Ask organizer whether “Claude as coding partner” wording is strict |
| D-002 | 2026-12-04 | Keep official AGENTS.md, CLAUDE.md and `.claude/skills/` untouched | Official SUBMITTING.md and AGENTS.md | Only with explicit maintainer instruction |
| D-003 | 2026-12-04 | Require visual QA separately from code/test checks | MCP Apps run inside host iframe; test output alone cannot prove appearance | Reassess when a specific step has different UI surface |

## Known risks / blockers

- The bootcamp's official workflow is written around Claude projects/Claude Code. The hackathon announcement says Claude is the coding partner. Kilo use is the user's preference, but explicit organizer approval is not recorded.
- The user must complete/verify Step 00 before starting Step 01.
- Time estimates and free service quotas can change. Verify current limits and costs before creating resources.
- Each step has separate resources and must remain live until graded; Neon branch and Cloudflare D1 account limits require a cleanup plan.
- MCP Tasks and Events support varies by client; keep prescribed fallbacks.

## Open questions

- Has the user forked and cloned the official repository?
- Which Kilo build/version is installed, and does it support the project `kilo.jsonc` config described in the current docs?
- Has the organizer confirmed Kilo is acceptable for the hackathon workflow?
- Which of the seven Step 00 readiness checks pass?
- What actual hours per day are available without compromising health or existing commitments?

## Update protocol

After each verified milestone, update only facts supported by command output, screenshots, live URLs, Git tags, or official replies. Include dates and links. Do not store API keys, tokens, passwords, personal data, or `.dev.vars` content here.
