---
phase: 11-container-pool
plan: "01"
subsystem: sandbox
tags: [container-pool, docker, sandbox, performance]
dependency_graph:
  requires:
    - apps/server/src/sandbox/SandboxManager.ts
    - packages/shared/src/constants.ts (SANDBOX.IDLE_TIMEOUT_MS)
  provides:
    - apps/server/src/sandbox/ContainerPool.ts
  affects:
    - apps/server/src/sandbox/index.ts (barrel export)
tech_stack:
  added: []
  patterns:
    - Composition (ContainerPool holds private SandboxManager instance)
    - Fire-and-forget replenishment with single retry
    - Waiter queue pattern for pool exhaustion
key_files:
  created:
    - apps/server/src/sandbox/ContainerPool.ts
  modified:
    - apps/server/src/sandbox/index.ts
    - .env.example
    - apps/server/tsconfig.json
decisions:
  - "ContainerPool uses composition over inheritance — private SandboxManager instance (D-07)"
  - "release() accepts language as second param — avoids async inspect() call per D-05"
  - "Eager replenishment fires on acquire (no await) — sub-500ms allocation maintained"
metrics:
  duration: "2m 41s"
  completed_date: "2026-03-29"
  tasks_completed: 2
  files_changed: 4
---

# Phase 11 Plan 01: ContainerPool Implementation Summary

ContainerPool class pre-warming Docker containers per language with acquire/release/drain/warmup/sweep lifecycle using composition over SandboxManager.

## What Was Built

`ContainerPool` eliminates Docker cold-start latency by maintaining a pool of ready containers per language (`node`, `python`). Key behaviors:

- **warmup()**: Creates `SANDBOX_POOL_SIZE` containers per language in parallel on startup
- **acquire()**: Returns a container ID immediately from pool; queues callers with 10s timeout when exhausted; rejects when waiter queue reaches MAX_WAITERS (10)
- **release()**: Destroys the returned container and hands a fresh one to a waiting caller, or replenishes the pool
- **drain()**: Rejects all waiters and destroys all containers; sets draining flag
- **sweep()**: Removes zombie containers (itecify-sandbox label, not tracked in pool) at startup
- **stats getter**: Returns per-language available counts, waiter count, drain state for Phase 12 health checks

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Create ContainerPool class | b91dbd3 | apps/server/src/sandbox/ContainerPool.ts, apps/server/tsconfig.json |
| 2 | Update barrel export and document env var | ef93080 | apps/server/src/sandbox/index.ts, .env.example |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing Critical Config] Added `"types": ["node"]` to server tsconfig**
- **Found during:** Task 1 verification
- **Issue:** `apps/server/tsconfig.json` was missing `"types": ["node"]` — caused 74 pre-existing TypeScript errors across all server files (console, process, setTimeout, clearTimeout all unresolved)
- **Fix:** Added `"types": ["node"]` to `apps/server/tsconfig.json` compilerOptions
- **Files modified:** `apps/server/tsconfig.json`
- **Commit:** b91dbd3

**2. [Rule 3 - Blocking Issue] Installed missing @types/dockerode and @types/tar-stream**
- **Found during:** Task 1 verification
- **Issue:** `@types/dockerode` and `@types/tar-stream` were declared in devDependencies but not installed — prevented `dockerode` module from being recognized
- **Fix:** Ran `npm install --workspace=apps/server` to install declared dependencies
- **Files modified:** `package-lock.json` (lockfile update)
- **Commit:** b91dbd3

## Known Stubs

None — ContainerPool is fully functional. All methods are implemented, not stubbed.

## Self-Check: PASSED

- FOUND: apps/server/src/sandbox/ContainerPool.ts
- FOUND: apps/server/src/sandbox/index.ts
- FOUND: .env.example
- FOUND: commit b91dbd3 (Task 1)
- FOUND: commit ef93080 (Task 2)
