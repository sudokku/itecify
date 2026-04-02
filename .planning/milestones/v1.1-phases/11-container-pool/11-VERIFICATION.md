---
phase: 11-container-pool
verified: 2026-03-29T00:00:00Z
status: passed
score: 8/8 must-haves verified
re_verification: false
---

# Phase 11: Container Pool Verification Report

**Phase Goal:** The server pre-warms containers at startup and allocates them to projects within sub-500ms, with idle containers returned automatically and all containers drained cleanly on shutdown
**Verified:** 2026-03-29
**Status:** passed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Pool pre-warms SANDBOX_POOL_SIZE containers per language on warmup() call | VERIFIED | `warmup()` calls `Promise.all` over `['node', 'python']`, each creating `this.poolSize` containers via `this.manager.create(language)` (ContainerPool.ts:83-102) |
| 2 | acquire() returns a container ID without awaiting a Docker create call when pool has available containers | VERIFIED | `acquire()` calls `findIndex` then `splice` + `Promise.resolve(entry.containerId)` synchronously with no async/await on the hot path (ContainerPool.ts:110-122) |
| 3 | acquire() queues callers with a 10-second timeout when pool is exhausted | VERIFIED | `new Promise<string>` pushes a `Waiter` with `setTimeout(WAITER_TIMEOUT_MS)` = 10_000 (ContainerPool.ts:132-146) |
| 4 | Waiter queue rejects immediately when queue reaches max capacity (10) | VERIFIED | `MAX_WAITERS = 10`; `if (waitersForLanguage >= this.MAX_WAITERS)` returns rejected promise immediately (ContainerPool.ts:40, 126-129) |
| 5 | release() destroys the returned container and spawns a fresh replacement | VERIFIED | `release()` calls `this.manager.destroy(containerId)` in background then either hands fresh container to a waiter via `this.manager.create(language)` or calls `this.replenish(language)` (ContainerPool.ts:154-176) |
| 6 | Idle containers are destroyed and replaced after 15 minutes | VERIFIED | `startIdleTimer()` fires `setTimeout` with `SANDBOX.IDLE_TIMEOUT_MS` (900000 ms), destroys container, and calls `this.replenish(language)` (ContainerPool.ts:259-271) |
| 7 | drain() stops and removes all pool containers and resolves the returned promise | VERIFIED | `drain()` sets `this.draining = true`, rejects all waiters, clears idle timers, then `await Promise.all(this.containers.map(e => this.manager.destroy(e.containerId).catch(() => {})))` (ContainerPool.ts:182-204) |
| 8 | Startup sweeper removes zombie containers with itecify-sandbox label not tracked in current pool | VERIFIED | `sweep()` calls `docker.listContainers({ filters: { label: ['itecify-sandbox=true'] } })`, compares against `new Set(this.containers.map(e => e.containerId))`, stops and removes untracked ones (ContainerPool.ts:59-77) |

**Score:** 8/8 truths verified

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `apps/server/src/sandbox/ContainerPool.ts` | Container pool with acquire/release/drain/warmup/sweep; exports ContainerPool; min 120 lines | VERIFIED | 272 lines; `export class ContainerPool`; all 5 public methods + `stats` getter + `replenish` + `startIdleTimer` present |
| `apps/server/src/sandbox/index.ts` | Barrel export including ContainerPool | VERIFIED | Line 3: `export { ContainerPool } from './ContainerPool'` |
| `apps/server/src/sandbox/__tests__/container-pool.integration.ts` | Integration test covering all 5 roadmap success criteria; min 80 lines | VERIFIED | 112 lines; SC-1 through SC-5 covered with assert statements |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `ContainerPool.ts` | `SandboxManager.ts` | composition — private SandboxManager instance; `this.manager.create` / `this.manager.destroy` | WIRED | Line 49: `this.manager = new SandboxManager(this.docker)`; `this.manager.create` called at lines 89, 168, 242, 246; `this.manager.destroy` called at lines 156, 166, 173, 199, 267 |
| `ContainerPool.ts` | `packages/shared/src/constants.ts` | import SANDBOX for IDLE_TIMEOUT_MS | WIRED | Line 2: `import { SANDBOX } from '@itecify/shared'`; `SANDBOX.IDLE_TIMEOUT_MS` used at line 270 — not hardcoded |
| `container-pool.integration.ts` | `ContainerPool.ts` | import and direct method calls | WIRED | Line 6: `import { ContainerPool } from '../ContainerPool'`; calls `pool.warmup()`, `pool.acquire()`, `pool.release()`, `pool.drain()`, `pool2.sweep()` |

### Data-Flow Trace (Level 4)

Not applicable — ContainerPool is a server-side pool manager with no rendering layer. The `stats` getter returns live runtime state. The integration test (SC-2) directly inspects Docker container state via `docker.getContainer(containerId).inspect()` to confirm real containers are running.

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| TypeScript compilation | `npx tsc --noEmit --project apps/server/tsconfig.json` | No output (exit 0) | PASS |
| ContainerPool barrel export | `grep 'ContainerPool' apps/server/src/sandbox/index.ts` | `export { ContainerPool } from './ContainerPool'` | PASS |
| env var documented | `grep 'SANDBOX_POOL_SIZE' .env.example` | Lines 29-30: comment + `SANDBOX_POOL_SIZE=2` | PASS |
| IDLE_TIMEOUT_MS not hardcoded | `grep 'SANDBOX.IDLE_TIMEOUT_MS' ContainerPool.ts` | Found at line 270 | PASS |
| Commits exist | `git log --oneline b91dbd3 ef93080 b3dbc56` | All 3 commits present and attributed | PASS |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|----------|
| SBOX-06 | 11-01-PLAN.md, 11-02-PLAN.md | Zombie containers cleaned up automatically (sweeper runs on server startup and idle timeout) | SATISFIED | `sweep()` implemented (ContainerPool.ts:59-77); SC-5 in integration test validates zombie removal via 404 on inspect |
| SBOX-07 | 11-01-PLAN.md, 11-02-PLAN.md | Container pool pre-warms SANDBOX_POOL_SIZE containers per language; acquire() is synchronous; waiter queue with 10-second timeout; drain() gracefully shuts down | SATISFIED | `warmup()`, `acquire()`, waiter queue, `drain()` all implemented; SC-1 through SC-4 validate each behavior |

No orphaned requirements — REQUIREMENTS.md traceability table marks both SBOX-06 and SBOX-07 as Phase 11, Complete.

### Anti-Patterns Found

None. No TODO/FIXME/PLACEHOLDER comments, no empty return stubs, no hardcoded empty arrays/objects in rendering paths found in any phase 11 file.

### Human Verification Required

#### 1. Idle Timeout Replacement (15-minute timer)

**Test:** Run the server with `SANDBOX_POOL_SIZE=1` and wait 15 minutes (or temporarily lower `IDLE_TIMEOUT_MS` in a test build). Verify via `docker ps` that the original pre-warmed container disappears and a replacement appears.
**Expected:** The container ID in `pool.stats` changes; `docker ps` shows a new container with `itecify-sandbox=true` label.
**Why human:** Cannot verify a 15-minute timer firing in automated verification without modifying source constants or running a long-lived process.

#### 2. Sub-500ms acquire latency under load

**Test:** With pool pre-warmed, call `pool.acquire('node')` in a tight loop 10 times while logging timestamps.
**Expected:** Each acquire from a populated pool completes in < 500ms (likely < 1ms).
**Why human:** Requires a running server environment; timing assertions in integration tests are inherently fragile.

### Gaps Summary

No gaps. All 8 observable truths are verified, all 3 artifacts pass all applicable levels (exists, substantive, wired), all key links confirmed, both requirements SBOX-06 and SBOX-07 satisfied, TypeScript compiles cleanly, no anti-patterns detected.

The ContainerPool is not yet wired into the Express server (no import in `apps/server/src/express.ts`), but this is intentional — Phase 12 performs that wiring. The phase goal was to build the pool class and validate it in isolation, which is fully achieved.

---

_Verified: 2026-03-29_
_Verifier: Claude (gsd-verifier)_
