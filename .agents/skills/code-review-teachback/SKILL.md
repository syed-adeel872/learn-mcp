---
name: code-review-teachback
description: Use after non-trivial implementation, before a step is accepted/tagged, for milestone defence preparation, or when the owner says they cannot understand AI-generated code. Reviews the complete diff for correctness/readability and then teaches the owner the important data flow and decisions in plain Roman Urdu.
compatibility: Kilo Code / Agent Skills compatible agents
---

# Code Review and Owner Teach-Back

## Read first

- `PROJECT_DOCS/AI_CODE_READABILITY_AND_HUMAN_REVIEW.md`
- `PROJECT_DOCS/TESTING_EVALUATION_AND_EVIDENCE.md`
- `PROJECT_DOCS/SECURITY_AND_TENANT_ISOLATION.md` when security/data paths are touched.
- Active step README, official checklist, step `NOTES.md`, current diff and tests.

## Review process

1. Inspect the entire changed-file list and diff. Do not rely only on the implementation agent's summary.
2. Check correctness against official requirements, design simplicity, names, types, schemas, error handling, side effects, security, tenant boundaries, tests, reproducibility and documentation.
3. Identify unnecessary abstractions, duplicated logic, hidden coupling, broad catch blocks, unsafe assertions, dead code and untested behaviours.
4. Verify claims against actual code and command/test evidence.
5. Where official Panaversity method requires a second AI, prepare a safe review bundle without `.dev.vars`, secrets, personal data or the first agent's self-grade. Do not let the reviewer modify files unless explicitly asked.
6. Evaluate second-AI findings independently. Accept only findings supported by code/requirements/tests.
7. Report blocking and non-blocking findings separately. Do not assign a high score to work with a failed mandatory test.

## Teach-back to owner

Explain in Roman Urdu, without a giant line-by-line dump:

1. What changed and why (file/function map).
2. One representative request/data flow end to end.
3. Where the authenticated user/company comes from and how authorization is enforced.
4. What happens on invalid input, missing records and service failure.
5. Which test proves the important behaviour/security invariant.
6. What the owner needs to understand for the upcoming milestone defence.

Use small analogies/examples when helpful. Ask one short teach-back question at a time for milestone/high-risk work, for example:

- “Is request mein company ID kis source se aati hai?”
- “Agar request fail ho jaye to database transaction ka kya hota hai?”
- “Kaunsa test prove karta hai ke doosri company ka data nahi mil sakta?”

If the owner answers incorrectly, correct the exact misconception and explain again. Do not shame the user and do not pretend comprehension because the agent wrote a summary.

## Output

- Change summary.
- Findings by severity with file/function references.
- Tests/evidence checked.
- Open gaps and actual status.
- Owner explanation and defence topics.
- Explicit statement that Git commit/tag/push remains the owner's action.
