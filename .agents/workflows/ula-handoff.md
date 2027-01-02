---
description: Publish a reviewed task branch and prepare a GitHub handoff
---

1. Inspect git diff --cached and git diff --cached --check. Confirm only task files are staged. If publishing is authorized, commit and push the task branch normally. Stop on divergence and report both SHAs.
2. Check that git rev-parse HEAD matches git ls-remote origin refs/heads/BRANCH with the actual branch name. Compare against origin/main. If identical, do not open an empty PR.
3. Reuse the existing PR or open one against main using .github/pull_request_template.md. Use draft status for incomplete work. Include test evidence and the Netlify preview when available.
4. Return the PR URL, base and head SHAs, changed areas, checks, skips and risks. Leave merging to the authorized reviewer. Never claim a GitHub approval from the PR author.
