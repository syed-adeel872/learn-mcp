---
name: task-preflight
description: Use before any task that may change code, architecture, configuration, schemas, tests, documentation, deployment, or Git state in the Panaversity learn-mcp bootcamp. Also use when the active step, requirements, current behaviour, or project status is unclear. It forces source inspection, requirement extraction, risk classification, and an implementation plan before edits.
compatibility: Kilo Code / Agent Skills compatible agents
---

# Task Preflight and Engineering Plan

## Objective

Prevent the agent from acting on stale assumptions, skipping official instructions, overwriting user work, or starting implementation before it understands the task.

## Mandatory reading sequence

1. Root `AGENTS.md` (official Panaversity instructions).
2. Root `CONTEXT.md` and `PROJECT_STATE.md`.
3. `PROJECT_DOCS/AI_CODE_READABILITY_AND_HUMAN_REVIEW.md`.
4. Identify the active step from the user request and `PROJECT_STATE.md`; read that step's complete `README.md`, including `What you will build`, every relevant build prompt, prerequisites and full `Submission checklist`.
5. Read that step's `NOTES.md` if present. Read prerequisite step notes and actual source code wherever the active step inherits behaviour.
6. Read `SUBMITTING.md` and `docs/panaversity-ai-method.md` when the task concerns grading, evidence, milestones, Git, or a step completion.
7. Load only relevant detailed references, such as architecture, security, testing, frontend and visual-QA standards.
8. Load specialized skills that clearly apply. For MCP server/app work, the official vendored `build-mcp-server` / `build-mcp-app` skills may be relevant; inspect their instructions and obey official step prompts where they differ.
9. For version-sensitive APIs, verify the current official vendor/protocol docs. Do not use stale code snippets or assume the skill is current.

If a required source cannot be read, say exactly which file is unavailable and stop the affected work. Do not claim a source was read if only its path or excerpt was seen.

## Inspect before planning

- Check `git status` and the existing diff. Identify untracked files and possible user work.
- Inspect relevant directory structure, package scripts, dependency versions, Wrangler config, environment bindings, routes, handlers, services, schemas, migrations and tests.
- Trace the relevant request or data flow from entry point through auth/tenant validation, domain logic, storage, side effects and result.
- Identify generated artifacts and the commands that create them.
- Do not reset, delete, overwrite, regenerate or broadly reformat any existing file without understanding its purpose and getting human approval where risk warrants it.

## Classify risk

- **Routine:** wording, small refactor with no behaviour/security change.
- **Standard engineering:** new/changed feature, schema, API, UI, test or build pipeline.
- **High risk:** auth, authorization, tenant isolation, RLS, secrets, cryptography, destructive actions, payments, concurrency/background jobs, production deployment or public exposure.

For high-risk work, read `PROJECT_DOCS/SECURITY_AND_TENANT_ISOLATION.md`, produce a threat/risk analysis, define negative tests, and request explicit human approval before execution/deployment.

## Required preflight response (before edits)

Present this concise report:

1. **Task and outcome:** what changes and why.
2. **Sources actually read:** exact paths and versions/URLs where relevant.
3. **Existing behaviour:** what the current code does, with file/function paths.
4. **Official requirements:** acceptance criteria extracted from the active step.
5. **Scope:** files likely to change; explicitly list what will not be changed.
6. **Architecture/data flow:** key components and invariants.
7. **Risk classification:** trust boundaries, data/security risks, migrations, compatibility and rollback.
8. **Plan:** small ordered steps.
9. **Verification:** exact checks, test cases, host/browser tests and expected evidence.
10. **Unknowns/manual actions:** account access, human decisions, missing specs, unavailable client features.

Do not implement until the plan is coherent and human approval is given for high-risk or irreversible operations.

## While implementing

- Re-read a newly discovered relevant source before changing direction.
- Work in small increments and update `NOTES.md` as decisions and tests occur.
- If implementation reveals a conflict, stop and report it instead of silently changing the plan.
- Keep the owner informed in Roman Urdu. Use English for technical file/code changes.

## Completion

Use `PASS`, `PARTIAL`, `BLOCKED` or `NOT VERIFIED` based on evidence. Report exact files changed, why, checks actually run, output, screenshots, limitations and next manual actions. Never commit, tag or push. The owner controls GitHub Desktop actions.
