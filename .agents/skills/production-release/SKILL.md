---
name: production-release
description: Use when configuring or deploying a bootcamp Worker, staging/production environment, Wrangler bindings/secrets, CI/CD, rollback, domain, queue/workflow production resources, or release readiness. Treats deployment as high risk and requires a plan, explicit human approval and live verification.
compatibility: Kilo Code / Agent Skills compatible agents
---

# Production Release and Deployment

## Read first

- Official root `AGENTS.md` and active step README/prompts/checklist.
- `SUBMITTING.md` and the relevant section of `docs/costs-and-cleanup.md`.
- `PROJECT_DOCS/ARCHITECTURE_GUARDRAILS.md`, `SECURITY_AND_TENANT_ISOLATION.md`, and `TESTING_EVALUATION_AND_EVIDENCE.md`.
- Current Wrangler/Cloudflare docs for the exact feature and installed version.
- Existing Wrangler config, environment bindings, migrations, scripts, CI workflow, deployment history and `NOTES.md`.

## Before deployment

1. Classify the deployment as high risk.
2. State which step/environment/Worker is being deployed and why.
3. List every changed binding, secret name, D1 DB, Neon branch, DO binding, Queue, Workflow, route and domain.
4. Confirm no secrets are in source control or terminal output.
5. Confirm account, plan, expected cost and free limits. Never create/upgrade a paid resource without the user's explicit approval.
6. Confirm the correct step-specific resource names and that earlier graded/pending servers remain unaffected.
7. Run all required local build/typecheck/tests and relevant security/tenant tests.
8. Plan a rollback and describe what data/schema changes may not be reversible.
9. Ask the user to approve any externally visible, irreversible, production-affecting or paid operation.

## Deploy and verify

- Use the exact official command/script for the active step.
- Verify the deployment actually completed; a successful local build is not a deployed server.
- Call the deployed `/mcp` endpoint and exercise meaningful tools against safe test data.
- Verify auth, tenant context, background handlers and real bindings as applicable.
- For Step 18, confirm genuinely separate development/staging/production environments and CI gates; do not accept scripts that merely rename a Worker as environments.
- Confirm rollback path and record the deployed version/commit.
- Record live URL at the top of the step's `NOTES.md` and keep earlier step URLs/resources until grading allows retirement.

## Hard prohibitions

- Never push to the upstream Panaversity repository.
- Never use Stripe live mode or live customer payments in this bootcamp.
- Never commit secrets or provide secrets to reviewers.
- Never delete a Worker, D1 database, Neon branch or other resource before the official cleanup conditions are met and the user has explicitly approved the action.
- Never claim deployed/healthy without calling the real endpoint.

## Output

Give the user a release report with plan, exact commands, resources affected, actual deployment result, live endpoint test, test evidence, rollback, outstanding gaps and status. Git commits/tags/pushes remain under the user's GitHub Desktop workflow.
