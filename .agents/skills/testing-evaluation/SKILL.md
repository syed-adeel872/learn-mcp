---
name: testing-evaluation
description: Use when creating or reviewing tests, integration tests, RLS/data-matrix tests, MCP Inspector checks, tool/widget-selection evals, CI, observability, regression suites, or any request to verify a bootcamp step. Separates code correctness, real database security, protocol behaviour, client behaviour and visual proof.
compatibility: Kilo Code / Agent Skills compatible agents
---

# Testing, Evaluation and Evidence

## Read first

- `PROJECT_DOCS/TESTING_EVALUATION_AND_EVIDENCE.md`
- `PROJECT_DOCS/AI_CODE_READABILITY_AND_HUMAN_REVIEW.md`
- `PROJECT_DOCS/VISUAL_QA_AND_BROWSER_TESTING.md` when UI is affected.
- Active step README, package scripts, current test files and submission checklist.

## Plan the proof before implementation

Create a requirement → test → expected evidence table. Every important requirement must map to a test or an explicit manual evidence item. Include positive and negative scenarios.

## Test layers

Run applicable layers separately and report them separately:

1. Static/typecheck/lint/build.
2. Unit tests.
3. Worker/runtime integration tests with actual bindings where required.
4. Real PostgreSQL/migration/transaction/RLS tests where required.
5. MCP protocol tests using MCP Inspector or actual protocol calls.
6. Actual Claude and ChatGPT integration tests.
7. Visual/browser QA for UI changes.
8. Model tool/widget selection evals.
9. CI/reproducibility checks.

One green layer is not proof for the others.

## Eval quality

- Do not implement an eval as keyword matching in a script and present it as model evaluation.
- Use realistic user prompts, expected tools/widgets, actual client/model runs and per-client result records.
- Follow exact official counts/format for the step (for example Step 17's 30 prompts, manual client pass and CI/observability requirements).
- If an API is unavailable or paid and the step allows manual substitution, state this honestly and record the manual method. Do not claim automated API evals occurred.
- Record exact date/client/model or version where known, expected selection, actual selection, result, error and fix.
- Never fabricate eval score, screenshot or pass rate.

## Database and security tests

- Use test databases/runtimes that prove the actual SQL and RLS behaviour when the step requires it.
- Preserve two-tenant data matrices and test every new route and asynchronous path.
- Exercise retry/idempotency, concurrency and failure injection where relevant.
- Do not mock away the exact security boundary the test is supposed to prove.

## Failure-handling rules

- Capture the exact failing output and reproduce it.
- Do not delete, skip, weaken or rewrite a failing test merely to get green.
- Determine whether implementation, test, environment, generated artifact or external service is the root cause.
- Make the smallest correction and rerun affected checks plus regression tests.

## Report

Use `PASS`, `PARTIAL`, `BLOCKED` or `NOT VERIFIED`, with exact command, test names/count, exit status, important output and limitations. Do not report a test as passed if it did not run.
