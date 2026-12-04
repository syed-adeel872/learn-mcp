# First Kilo Validation Prompt (Read-Only)

Use this once after installing the kit and starting a new Kilo task/session. Do not use it as a substitute for checking Kilo's actual permission settings.

```text
This is a READ-ONLY setup verification. Do not edit, create, delete, format, install, deploy, commit, tag, push, or run any command that changes project or account state.

1. Identify the repository root and list the project instruction sources that are available to you. Distinguish files that are actually in your current instruction context from files you merely found by listing/searching.
2. Confirm whether the root AGENTS.md and CONTEXT.md are present, and explain their precedence alongside the project's Kilo instructions.
3. Confirm whether PROJECT_DOCS/AI_CODE_READABILITY_AND_HUMAN_REVIEW.md is in your current instruction context. Summarize its mandatory preflight, human-understanding and verification requirements. If it is not in context, say so and stop; do not claim it loaded.
4. Discover the project skills and report their exact names and descriptions. Do not claim a full SKILL.md was loaded unless you actually loaded it. Load task-preflight only, then summarize its required source-reading order and required preflight report.
5. Confirm that the current step/status is not assumed. Read PROJECT_STATE.md and identify all fields that remain unverified.
6. Report any conflict between the official Panaversity files and this kit. Do not resolve a conflict by silently overriding the official requirements.
7. State which operations must remain under human control (Git commit/tag/push, paid resources, billing/payment settings, destructive remote actions, live secrets).
8. Give a setup verdict: PASS, PARTIAL, or BLOCKED, with the exact reason and no unsupported claims.

Do not start Step 00 or any implementation. Wait for the owner to review this report.
```
