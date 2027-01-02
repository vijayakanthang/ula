# Coordinating Ula work

The task owner maintains the plan and integrates changes. Use parallel agents when available and useful. Otherwise run the same steps sequentially.

| Role | Ownership | Deliverable |
| --- | --- | --- |
| Coordinator | Shared contracts, configuration, task branch | Scope, dependencies and final diff |
| Frontend | Assigned routes and feature components | Working flows and states |
| Backend | Assigned handlers and storage adapters | Authorization and contract tests |
| Design | Assigned CSS and tokens | Mobile, desktop and theme evidence |
| QA | Tests and fixtures | Reproduction and regression results |
| Performance | Measurements and benchmark scripts | Comparable before and after results |

Assign each file to one writer. Agree on shared contracts first. Use separate worktrees for independent changes or make reviewers read-only. For a mass rename use one writer to move files and rewrite imports atomically. Integrate before the final build. Do not run concurrent builds in one checkout.

Use GitHub PRs for current status. Include the task ID in the title. Record follow-ups separately from failures that block this task. Keep product changes out of structural refactors.
