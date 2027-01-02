---
name: ula-review
description: Review Ula PRs for route, privacy, offline sync and deployment regressions before release.
---

Compare the PR head to its merge base with git diff --find-renames. Check docs/ARCHITECTURE.md invariants and docs/TESTING.md evidence against the exact head SHA.
Trace a guest, a member and a removed member through affected handlers. Check response bodies as well as the rendered UI. For file moves search scripts, tests, workflows, CSS URLs, metadata and service worker caches for old paths.
Report blockers first with path, line, impact and reproduction. Separate untested areas from verified checks. Recheck the remote SHA before submitting review.
