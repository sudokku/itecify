---
name: itecify repository context
description: Core facts about the itecify repo structure, remote, branching strategy, and commit conventions
type: project
---

Remote origin is https://github.com/sudokku/itecify.git. The default branch is `main`.

As of 2026-03-28, `main` was pushed to remote for the first time — the remote had no branches before this session.

The project follows a GSD (Get Stuff Done) phased workflow. Phase 01 (monorepo scaffold and integration contracts) is complete. All phase work is committed directly to `main` — no feature branches have been used so far (trunk-based development pattern).

Commit message convention is conventional commits: `type(scope): description`. Common types observed: `feat`, `docs`, `chore`. Scopes follow phase identifiers (e.g., `01-04`, `01-05`, `phase-01`).

Planning artifacts live under `.planning/phases/`. Each phase has a SUMMARY.md that is updated as the phase completes. Agent definitions live under `.claude/agents/`.

**Why:** This context was gathered during the first git-repo-manager session for this repo.
**How to apply:** Use to orient quickly on repo state, remote URL, and commit style without re-running discovery commands.
