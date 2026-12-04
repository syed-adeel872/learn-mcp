# Human-Readable Code — Always On

- Optimize for correct, simple, understandable and maintainable code—not code volume or cleverness.
- Inspect and trace existing behaviour before editing. Avoid broad rewrites and speculative abstractions.
- Use clear domain names, cohesive modules, explicit inputs/outputs, typed contracts and visible side effects.
- Follow the official TypeScript strict mode, Zod version, MCP SDK v2, Cloudflare/Neon/Better Auth stack. Do not introduce a competing framework/library without a concrete need and approval.
- Do not use `any`, unsafe assertions or non-null assumptions without a documented reason and validation at the boundary.
- Explain non-obvious code choices, errors, data flow and security invariants. Avoid comments that merely restate the code.
- After each meaningful change, explain changed files, why this design was chosen, one end-to-end flow, failure paths, verification evidence and what the owner must understand for defence.
- Communicate explanations in Roman Urdu; keep repo documentation and code in clear technical English.
- Never claim the owner understands code just because an explanation was generated. Use teach-back for milestone/high-risk work.
