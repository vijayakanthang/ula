# Ula tasks

## ULA-001 · Ready · Recover and verify the folder refactor

Repository vijayakanthang/ula. Branch refactor/folder-structure. At setup the remote branch matched main at c9cc6cd. Recheck live state before acting.

1. Inspect local changes, branches, worktrees, recent commits and stash names without applying or discarding anything. Look for src/app and public/assets/images in the working tree and branch trees. Fetch the remote refs and compare local and remote commits. If another clone holds the work, report what you found and ask for its location. Do not recreate missing work.
2. If found, preserve the original changes and isolate only the refactor on its task branch. Stop if ownership of mixed changes is unclear. Compare with docs/ARCHITECTURE.md. One writer fixes move-related defects. QA and performance reviewers may inspect in parallel.
3. Verify all existing routes, API endpoints, CSS modules, scripts, workflow paths and images. Test old stored image references and fresh uploads. Check that no root app shadows src/app. Follow docs/TESTING.md including mobile and desktop tests.
4. After checks pass, publish only the task branch and open or update its PR. Verify the remote head matches local HEAD and report the PR URL, SHA and preview evidence. Leave the PR open for independent review.

## ULA-002 · Proposed · Measure bundle and image delivery

Depends on ULA-001. Compare Home, Explore and Chat cold loads with matching viewport, data and network settings. Record transferred bytes and identify the largest avoidable request before changing code.
