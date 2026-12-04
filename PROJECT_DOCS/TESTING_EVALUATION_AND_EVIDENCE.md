# Testing, Evaluation and Evidence Standard

## 1. Quality is more than a green test suite

Use separate evidence for separate risks:

| Evidence | What it proves | What it does not prove |
|---|---|---|
| TypeScript typecheck | Static types are internally consistent | Runtime behaviour, CSS, RLS or host compatibility |
| Unit tests | Small functions and branches behave as tested | Real DB policies or MCP client behaviour unless actually exercised |
| Integration tests | Connected components work together under the tested runtime | Untested clients, themes, data shapes or race cases |
| Real DB/RLS tests | SQL, migrations, transactions and isolation against real PostgreSQL | Model tool selection or visual layout |
| MCP Inspector | Protocol tools/resources and returned data can be inspected | Full Claude/ChatGPT rendering/behaviour |
| Claude/ChatGPT manual tests | Target client sees and uses the deployed MCP server | Production load, future client versions or every prompt variant |
| Visual browser/host QA | Appearance, layout, interaction and responsive behaviour under inspected conditions | All accessibility needs or all possible device sizes |
| Eval set | Model chooses intended tool/widget for the tested prompts and clients | Every possible natural-language request |
| CI/CD | Checks run reproducibly on configured events | A check that is not included in the workflow |

Never collapse these into a single “all green” claim.

## 2. Per-step verification loop

For every step:

1. Derive explicit acceptance criteria from the official step README and full submission checklist.
2. Record the “Done when” statement in that step's `NOTES.md`.
3. Add tests while implementing, not only at the end.
4. Run exact package scripts from the step folder and record actual exit code/output.
5. Test realistic success, malformed input, missing records, authorization failures, recoverable service errors and relevant concurrency/retry cases.
6. Test with MCP Inspector where appropriate.
7. Deploy to the correct step-specific Worker/resources and call the real `/mcp` endpoint.
8. Connect to Claude and ChatGPT as required and manually test actual interactions.
9. For UI steps, run the separate visual matrix in `VISUAL_QA_AND_BROWSER_TESTING.md`.
10. Complete the official checklist and record evidence/limitations.
11. For milestone/high-risk steps, obtain independent review and resolve valid findings.
12. Human reviews the entire Git diff, then commits/tags/pushes through GitHub Desktop according to official instructions.

## 3. Test data and tenant matrix

Use at least two distinct companies and users with deliberately different data/permissions. For each new route or data path, check:

- tenant A can access its own allowed records;
- tenant B can access its own allowed records;
- tenant A cannot read/write tenant B's data, and vice versa;
- member/admin permissions differ exactly as specified;
- no stale tenant value remains in pooled DB connections, caches, Durable Objects, queue messages or Workflow runs;
- list, detail, search, pagination, status, retry and delete routes enforce the same boundary.

Do not rely only on mocking the database where official requirements demand actual RLS/runtime tests.

## 4. AI tool-selection and UI evaluation

At Step 17 the official requirements call for 30 realistic prompts with expected tools/widgets, an automated run through the Claude API connector (where available/paid), manual runs in both Claude and ChatGPT, results by client, CI workflow, architecture check and `OBSERVABILITY.md`.

At Step 19, follow that step's own additional evaluation requirements. Avoid reducing evaluation to keyword matching in a script. Measure which tools/widgets the actual client/model chose and whether the result is correct.

When an API or client capability is unavailable:

- perform the official manual fallback if the step permits it;
- record the exact limitation, date, client and version;
- do not claim an automated eval happened if it was manual;
- do not invent pass rates.

For every prompt, record: prompt ID, prompt text, expected tool/widget, actual tool/widget, success/failure, error or explanation, client, model/client version if known, date and follow-up fix.

## 5. Observability and diagnostics

- Use structured logs and tracing as required by the step.
- Include request/trace identifiers where useful.
- Do not log access tokens, secrets, raw sensitive user content or full private records.
- Follow a representative request across MCP handler, auth, tenant context, domain service, DB/queue/workflow and response.
- Document where to find logs, traces, metrics and common failure patterns in `OBSERVABILITY.md`.
- A “successful deploy” does not prove that the app can serve requests. Call the live endpoint and execute real tool flows.

## 6. Reproducibility

Before tagging a step:

- verify dependencies can be installed from the committed lockfile;
- run the official typecheck/build/test scripts;
- confirm generated UI bundles exist and are the files the server imports/serves;
- clone/check out the tag in a clean location or otherwise reproduce from a fresh clone where practical;
- ensure no untracked file is secretly required to pass;
- verify `.dev.vars` and local credentials are not in Git;
- ensure each step has its own config/resources and its own deployed Worker as specified.

A fresh clone failing typecheck because generated modules were not produced is a reproducibility defect, not a minor documentation issue.

## 7. Completion states

Use only:

- `PASS`: every applicable requirement is implemented and verified with evidence.
- `PARTIAL`: some requirements work, but known requirements or tests remain open.
- `BLOCKED`: a missing permission, dependency, account, human decision or external service prevents completion.
- `NOT VERIFIED`: the agent did not run/access the required verification.

Never declare a step complete from code inspection alone. Never change/delete/weaken a failing test merely to make CI green. Fix the root cause or prove the test is invalid while preserving the requirement it was meant to test.

## 8. Evidence to save

For each graded step, keep in the step folder:

- `NOTES.md` with live `/mcp` URL at top, what was built, decisions, commands and actual outcomes, limitations and three reflection lines required by the official checklist;
- screenshots required by `SUBMITTING.md`, including `claude.png` and `chatgpt.png` with that step's own functionality;
- milestone defence link where required;
- any extra docs explicitly required by that step, such as `SECURITY.md`, `ARCHITECTURE.md`, `OBSERVABILITY.md`, `CLIENT.md`, `DISTRIBUTION.md`;
- versioned Git tag created only after required files are committed and reviewed.

Screenshots must be genuine evidence of that step's server and functionality. Reusing a screenshot from an earlier step is not acceptable evidence.

## 9. Final review report template

```text
Task/step:
Acceptance criteria:
Typecheck/build:
Unit tests:
Integration/runtime tests:
Real DB/RLS tests:
MCP Inspector:
Claude test:
ChatGPT test:
Visual QA (if UI):
Evals (if applicable):
Security review:
Independent review:
Screenshots/evidence:
Git diff reviewed by owner:
Outstanding gaps:
Final status: PASS / PARTIAL / BLOCKED / NOT VERIFIED
```
