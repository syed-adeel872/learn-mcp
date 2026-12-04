# Verification and Reporting — Always On

- Read `PROJECT_DOCS/TESTING_EVALUATION_AND_EVIDENCE.md` for every implementation task. UI work must also read `VISUAL_QA_AND_BROWSER_TESTING.md`.
- Derive acceptance criteria from the active official step README and checklist. Tests must prove those criteria; do not change/weaken tests just to get green.
- Distinguish typecheck, unit, integration, real DB/RLS, MCP Inspector, Claude, ChatGPT, visual QA, evals and CI evidence. One does not prove the others.
- Test success, invalid input, permission failure, missing data, external-service failure, retries and race/concurrency conditions when relevant.
- From Step 07 onward preserve and extend real cross-tenant tests in every step.
- Record exact commands and actual results. Use `PASS`, `PARTIAL`, `BLOCKED` or `NOT VERIFIED`; never mark PASS based only on code inspection or an AI claim.
- Update the active step's `NOTES.md`, screenshots and required evidence. Do not reuse screenshots from other steps.
- Review the full diff and provide the owner a change summary. The owner performs Git commit/tag/push through GitHub Desktop.
