---
phase: 11-container-pool
plan: "02"
subsystem: sandbox
tags: [container-pool, docker, sandbox, testing, integration-test]
dependency_graph:
  requires:
    - apps/server/src/sandbox/ContainerPool.ts
    - apps/server/src/sandbox/__tests__/sandbox-manager.integration.ts (pattern reference)
  provides:
    - apps/server/src/sandbox/__tests__/container-pool.integration.ts
  affects: []
tech_stack:
  added: []
  patterns:
    - Integration test with assert + async main + process.exit pattern
    - Best-effort cleanup in catch block
    - SANDBOX_POOL_SIZE=1 env override at file top for resource efficiency
key_files:
  created:
    - apps/server/src/sandbox/__tests__/container-pool.integration.ts
  modified: []
decisions:
  - "SANDBOX_POOL_SIZE=1 set at top of test file (before imports) to control pool size during test"
  - "Separate pool2 instance used for SC-5 sweep test to avoid cross-contamination with SC-1 to SC-4 pool state"
metrics:
  duration: "3m"
  completed_date: "2026-03-29"
  tasks_completed: 1
  files_changed: 1
---

# Phase 11 Plan 02: ContainerPool Integration Test Summary

Integration test validating all 5 Phase 11 success criteria against real Docker — warmup, acquire, waiter queue, drain, and sweep — using SANDBOX_POOL_SIZE=1 to minimize resource usage.

## What Was Built

`apps/server/src/sandbox/__tests__/container-pool.integration.ts` — a runnable integration test (via `npx tsx`) that exercises all `ContainerPool` lifecycle operations against real Docker containers.

**Test structure (112 lines):**

- **SC-1 (SBOX-07):** Calls `pool.warmup()` and asserts `stats.available.node === 1` and `stats.available.python === 1`
- **SC-2 (SBOX-07):** Calls `pool.acquire('node')`, inspects the container via Docker API, verifies `State.Running === true` and `itecify-language === 'node'` label
- **SC-3 (SBOX-07):** Queues a second `pool.acquire('node')` (pool exhausted), asserts `waiters === 1`, calls `pool.release()`, verifies waiter resolves and `waiters === 0`
- **SC-4 (SBOX-07):** Calls `pool.drain()`, asserts both language pools are empty, verifies via `docker.listContainers` that zero `itecify-sandbox` containers remain
- **SC-5 (SBOX-06):** Manually creates a zombie container with raw Docker API, creates a fresh `pool2` instance, calls `pool2.sweep()`, verifies zombie returns 404 on inspect

**Cleanup:** Best-effort `docker.listContainers` + `remove({ force: true })` in the `.catch()` handler to clean up on any test failure.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Write ContainerPool integration test | b3dbc56 | apps/server/src/sandbox/__tests__/container-pool.integration.ts |

## Deviations from Plan

None — plan executed exactly as written.

Note: The worktree required merging `feat-sandbox` branch before task execution because Plan 01 results (ContainerPool.ts and dependencies) were not yet present in this worktree's branch. The merge was a fast-forward with no conflicts.

## Known Stubs

None — integration test exercises real Docker containers end-to-end. All assertions validate live container state.

## Self-Check: PASSED

- FOUND: apps/server/src/sandbox/__tests__/container-pool.integration.ts
- FOUND: commit b3dbc56
- File contains 112 lines (requirement: > 80 lines)
- File contains `import { ContainerPool } from '../ContainerPool'`
- File contains `process.env.SANDBOX_POOL_SIZE = '1'`
- File contains SC-1 through SC-5 PASS log messages
- File contains `pool.warmup()`, `pool.acquire('node')`, `pool.release(`, `pool.drain()`, `pool2.sweep()` calls
- File contains zombie container creation with `itecify-sandbox` label
- File contains cleanup in catch block with `remove({ force: true })`
- Test run exited 0 with all 5 SC-N PASS messages
- Docker verified: zero itecify-sandbox containers remain after test
