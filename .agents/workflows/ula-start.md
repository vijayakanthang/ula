---
description: Locate Ula work, assign file ownership and plan one task
---

1. Read AGENTS.md, docs/TASKS.md and docs/ARCHITECTURE.md. Use the requested task ID. If none is given, propose the first ready task.
2. Run git status -sb, git branch -vv and git log -5 --oneline. Confirm the intended GitHub repository without printing credentials. Fetch origin main and the task branch if present. Check for an existing PR.
3. For ULA-001 follow its recovery steps before changing branches. For new work use a clean task branch from origin/main. Preserve unrelated edits.
4. Record the base SHA, intended result, acceptance checks and file ownership in the IDE plan. Follow docs/DEVELOPMENT_RULES.md for parallel work. Execute only the assigned task.
5. Follow .agents/workflows/ula-check.md and then ula-handoff.md.
