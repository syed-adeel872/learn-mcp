# Project Agent Skills

These skills are project-specific, on-demand playbooks. Kilo discovers their metadata; it should load the full `SKILL.md` only when the task clearly matches the description.

- `task-preflight`: mandatory before each meaningful project task.
- `frontend-mcp-app-design`: design and implement MCP App widgets.
- `visual-qa-browser-testing`: verify actual UI appearance, interactions, iframe/host rendering and blank-screen failures.
- `security-tenant-isolation-review`: review identity, tenant boundaries, RLS, secrets, background jobs and billing.
- `testing-evaluation`: build and assess tests, model evals, CI and evidence.
- `code-review-teachback`: review the full diff and explain it to the owner in Roman Urdu.
- `production-release`: plan and verify deployments as high-risk operations.

Do not copy these into the official `.claude/skills/` directory. Keep Panaversity's vendored official MCP skills unchanged.
