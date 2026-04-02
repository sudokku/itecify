# Phase 11: Container Pool - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-03-29
**Phase:** 11-container-pool
**Areas discussed:** Waiter Queue, Pool Replenishment, Idle Timer, Module Structure

---

## Waiter Queue

| Option | Description | Selected |
|--------|-------------|----------|
| Hand-rolled queue | ~20 lines: array of Promise resolvers, zero deps, aligns with "no extra tooling" principle | ✓ |
| generic-pool library | npm package with factory pattern, eviction, validation, drain | |

**User's choice:** Hand-rolled queue

---

| Option | Description | Selected |
|--------|-------------|----------|
| Always queue (up to a limit) | Queue all callers up to cap; each waiter gets 10s timeout | ✓ |
| Reject immediately if queue is full | (N+1)th caller gets sandbox:error if N waiters already queued | |

**User's choice:** Always queue (up to a limit)

---

## Pool Replenishment

| Option | Description | Selected |
|--------|-------------|----------|
| Eager — spawn replacement on every acquire | Fire create() in background immediately when container is handed out | ✓ |
| Lazy — only replenish after release/expiry | Don't spawn until acquired container is released | |

**User's choice:** Eager

---

| Option | Description | Selected |
|--------|-------------|----------|
| Log + retry once | Log error, retry create() once; silent degradation if still fails | ✓ |
| Emit sandbox:error event | Propagate failure via EventEmitter status event | |

**User's choice:** Log + retry once

---

## Idle Timer

| Option | Description | Selected |
|--------|-------------|----------|
| On enter pool — from the moment a container is available | Timer starts at warmup or after release; pre-warmed containers time out too | ✓ |
| On release only — only after being acquired and returned | Pre-warmed containers never time out | |

**User's choice:** On enter pool

---

| Option | Description | Selected |
|--------|-------------|----------|
| Destroy + replace immediately | Destroy expired container and spawn fresh replacement; pool size stays constant | ✓ |
| Destroy only — do not replace | Remove expired container; pool shrinks; on-demand warmup on next acquire | |

**User's choice:** Destroy + replace immediately

---

## Module Structure

| Option | Description | Selected |
|--------|-------------|----------|
| Composition — ContainerPool wraps a SandboxManager instance | Holds private SandboxManager, calls create()/destroy() on it | ✓ |
| Single class — SandboxManager gains pool methods | Add acquire(), release(), drain() directly to SandboxManager | |

**User's choice:** Composition

---

| Option | Description | Selected |
|--------|-------------|----------|
| apps/server/src/sandbox/ContainerPool.ts | Consistent with Phase 10 module-per-concern pattern | ✓ |
| apps/server/src/ContainerPool.ts | Top-level server file outside sandbox/ | |

**User's choice:** apps/server/src/sandbox/ContainerPool.ts

---

## Claude's Discretion

- Internal `PoolEntry` type shape
- Max waiter queue cap (suggested 10)
- Whether ContainerPool extends EventEmitter or delegates through wrapped SandboxManager
- How to expose pool state for health checks

## Deferred Ideas

None.
