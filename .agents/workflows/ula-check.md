---
description: Verify Ula changes locally and record evidence
---

1. Read docs/TESTING.md. Review the diff against the merge base and inspect untracked files. Identify affected routes and privacy boundaries.
2. Reproduce a bug before fixing it. Run the relevant regression, then the full checks for the task. Record commands, exit status, counts and skipped cases.
3. For route or asset moves compare the old and new route lists, load the manifest and service worker, and verify images by HTTP status and MIME type. Check both a cold visit and a reload.
4. Fix in-scope failures and rerun affected tests. Report unresolved failures explicitly. Do not mark a blocked run as passed.
