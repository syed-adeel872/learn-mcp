# Hackathon Execution and Submission Standard

## 1. Dates and scope

The supplied official announcement states:

- Start: Friday 27 November 2026.
- Official submission deadline: Sunday 13 December 2026, 11:59 PM PKT.

The user set a personal target of 11 December 2026. That is an internal target, not the official deadline. Verify the live submission form before submitting.

The challenge covers the 21 build steps (Steps 01–21). Step 00 is readiness and is not graded. Steps 22–24 are optional exam-preparation steps and are not included in hackathon judging.

## 2. Planning estimates

The official repository's README has approximate workload estimates; check the current version before scheduling. Earlier checked values were approximately:

| Scope | Official estimate |
|---|---:|
| Steps 01–04 | 18–22 hours |
| Steps 01–10 | 56–70 hours |
| Steps 01–21 | 125–164 hours |

Do not promise 21 complete steps merely because the deadline is fixed. Calculate feasible work from the verified readiness gaps, actual remaining hours, account access, AI usage limits and required manual tests. Quality is explicitly more important than quantity.

## 3. Grading rules to protect

According to `SUBMITTING.md`:

- Each ordinary step is graded out of 10 and passes at 7.
- Works in Claude: 2 points.
- Works in ChatGPT: 2 points.
- Builds what the step asks: 2 points.
- Design/code quality: 1 point.
- Security and tenant isolation: 2 points.
- `NOTES.md`: 1 point.
- Steps 04, 08, 10, 15, 18 and 21 require a recorded project defence. A step that needs a defence does not pass without it.
- Step 21 capstone is out of 20, passes at 14/20 and must score at least 7/10 on its base criteria.
- Automatic failures include cross-tenant data access, an unrotated committed secret, unreachable submitted server or copied code. Billing-related cross-tenant plan/usage/charge flaws are also automatic-fail territory.

The grader may inspect source at the pushed tag, call live servers, inspect screenshots and run tests. A README claim or an AI self-report is not proof.

## 4. Required evidence for each finished step

Follow the active step README and official `SUBMITTING.md`. For each graded step, expect to provide:

- committed and pushed step code;
- the correct immutable `step-NN-done` tag (use a version suffix for a correction after a tag, as the official rules state);
- step-specific `NOTES.md` with live `/mcp` URL at the top;
- screenshots for Claude and ChatGPT showing that step's own server and feature;
- a milestone defence link for Steps 04, 08, 10, 15, 18 and 21;
- any extra docs explicitly required by that step.

Never reuse old screenshots as if they prove a newer step. Keep every earlier server/resource needed for judging until its grade is returned, unless the official cleanup guidance allows retirement after grading.

## 5. Milestone defence

The official instructions require a recorded defence (normally up to five minutes, up to ten for the capstone). Speak in your own words and be able to show:

1. The step running in Claude or ChatGPT.
2. One tool call from input schema through authentication and tenant context to data access and response.
3. One security/tenant-isolation decision and the test proving it.
4. One change you made to, rejected from or corrected in the AI's proposal, and why.

Do not read an AI-generated script and pretend it demonstrates understanding. Practice explaining the code yourself. The AI can help teach and quiz you, but your explanation must be yours.

## 6. Free-plan and resource planning

Before creating Cloudflare, Neon or Stripe resources:

- Check current official free-plan limits and billing terms.
- Plan one Worker/resource set per step as the bootcamp requires.
- Account for Neon branch count and Cloudflare D1 database count; use the official `costs-and-cleanup.md` strategy and never delete a resource before it is graded.
- Keep Stripe in test mode only.
- Do not allow the agent to upgrade a plan or create a paid resource. The user performs that action after seeing the cost and approving it.

## 7. Tooling compliance note

The announcement uses the wording “Claude as your coding partner”; the official README also describes Claude projects/Claude Code as the standard workflow. The zero-cost guide documents other agent routes such as OpenCode/Codex. The user prefers Kilo. This kit does not claim that Kilo has been officially approved by Panaversity. Ask the organizer whether use of Kilo is acceptable if strict compliance is uncertain. Do not conceal or misstate the tools used.

## 8. Submit honestly

- Submit the URL of the user's own fork through the official form.
- Do not open pull requests to `panaversity/learn-mcp`.
- Submit once when the fork is ready; the official instructions say the response can be edited until the deadline. Recheck the live form and deadline before relying on this.
- Do not inflate years of experience, functionality, test coverage, deployment status, client compatibility, or business value in project documentation.
