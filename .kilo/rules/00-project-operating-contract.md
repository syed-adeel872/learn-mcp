# Project Operating Contract — Always On

- Before every code/config/schema/test/deployment change, run the `task-preflight` skill and inspect official root `AGENTS.md`, `CONTEXT.md`, `PROJECT_STATE.md`, the active step README (including all prompts and complete submission checklist), current step `NOTES.md`, prerequisite code/notes, and applicable reference docs.
- Read `PROJECT_DOCS/AI_CODE_READABILITY_AND_HUMAN_REVIEW.md` before every meaningful implementation or code review. Load only the additional skills relevant to the task.
- The official Panaversity files and active step requirements outrank this kit. Never overwrite official `AGENTS.md`, `CLAUDE.md`, `README.md`, `SUBMITTING.md`, step READMEs or `.claude/skills/`.
- Inspect actual code, Git state, scripts, package versions, bindings and tests before proposing edits. Do not guess.
- Plan before implementation. Report task, sources read, existing behaviour, acceptance criteria, risks, files to change, verification and unknowns. Do not modify files before the plan is coherent; high-risk changes need explicit approval.
- Kilo is the user's primary agent. Do not assume Panaversity has approved Kilo in place of the official Claude workflow; raise the uncertainty honestly.
- No agent commits, tags, pushes, creates paid resources, changes billing plans, enters payment details, deletes remote resources or uses Stripe live mode. Human review and permission controls are mandatory.
- If any required source is unavailable or contradictory, stop the affected work and report the exact blocker.
