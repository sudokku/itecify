# Phase 11: Container Pool - Context

**Gathered:** 2026-03-29
**Status:** Ready for planning

<domain>
## Phase Boundary

Build `ContainerPool` in `apps/server/src/sandbox/ContainerPool.ts`:

- Pre-warm `SANDBOX_POOL_SIZE` containers per language (default 2) at server startup
- `acquire(language)` — synchronous availability check, no `await` between check and allocation; queues waiters with 10-second timeout on exhaustion
- `release(containerId)` — returns container to pool; 15-min idle clock starts on entry
- `drain()` — stops and removes all pool containers, resolves returned promise
- Startup sweeper — removes zombie containers (label `itecify-sandbox=true`) not tracked in current pool

**Scope anchor:** Phase 11 is backend-only. No Socket.io wiring (Phase 12), no frontend (Phase 13). All deliverables are verifiable with direct TypeScript calls and `docker ps`.

</domain>

<decisions>
## Implementation Decisions

### Waiter Queue
- **D-01:** Hand-rolled queue — ~20 lines: an array of `{resolve, reject, timer}` entries. When `acquire()` finds the pool empty, push a Promise resolver with a 10-second `setTimeout` that rejects with a `sandbox:error`-compatible message. The next `release()` pops the oldest waiter and resolves it with the returned container.
- **D-02:** Always queue up to a configurable cap (suggest 10). Callers at cap+1 are rejected immediately with `sandbox:error`. No silent infinite queuing.
- **Rationale:** Zero dependencies. Fits the "no extra tooling" principle established in Phase 1. 2-language, fixed-size pool doesn't need `generic-pool`'s factory/validation model.

### Pool Replenishment
- **D-03:** Eager replenishment — `acquire()` hands out a container and immediately fires `sandboxManager.create(language)` in the background (no `await` at the acquire call site). Pool stays at or near `SANDBOX_POOL_SIZE` between calls.
- **D-04:** Background replacement failures: log + retry once. If the retry also fails, pool runs short until the next acquire() or server restart. No event emitted for background failure (no active caller to notify).

### Idle Timer
- **D-05:** The 15-min idle clock (`SANDBOX.IDLE_TIMEOUT_MS`) starts the moment a container **enters the pool** — either at warmup or when returned via `release()`. Applies to pre-warmed containers too, preventing stale containers on idle servers.
- **D-06:** On timer fire: `SandboxManager.destroy(containerId)` + spawn a fresh replacement immediately. Pool size stays constant. This satisfies SBOX-03 (15-min idle timeout) and SBOX-06 (zombie cleanup path for idle expiry).

### Module Structure
- **D-07:** `ContainerPool` is a standalone class in `apps/server/src/sandbox/ContainerPool.ts` — **composition**, not inheritance. It holds a private `SandboxManager` instance and calls `create()`/`destroy()` on it. `ContainerPool` does not extend `SandboxManager`.
- **D-08:** Exported from `apps/server/src/sandbox/index.ts`. Phase 12 imports `{ ContainerPool }` from `'./sandbox'` and `{ CodeExecutor }` separately — same pattern as Phase 10.

### Sweeper
- **D-09:** On server startup, before pool warmup: `docker.listContainers({ all: true, filters: { label: ['itecify-sandbox=true'] } })` — stop and remove any container not in the current pool's tracked set. Since the pool hasn't been populated yet at startup, all labeled containers are zombies and get destroyed.

### Claude's Discretion
- Internal `PoolEntry` type shape (`{ containerId, language, idleTimer }`) — choose whatever is ergonomic
- Max waiter queue cap (suggest 10) — Claude picks a reasonable number
- Whether `ContainerPool` extends `EventEmitter` or delegates status events through the wrapped `SandboxManager` — follow existing pattern
- How to surface pool-level state for health checks (internal map vs getter method)

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Requirements (must satisfy exactly)
- `.planning/REQUIREMENTS.md` §SBOX-06 — zombie container cleanup on server startup
- `.planning/REQUIREMENTS.md` §SBOX-07 — pool pre-warm, synchronous acquire, waiter queue, drain

### Phase Success Criteria (from ROADMAP.md §Phase 11)
1. Server startup pre-warms `SANDBOX_POOL_SIZE` containers per language; `pool.acquire('node')` returns without a Docker create call
2. Last-container race: second `acquire()` queues and resolves ≤10s, or rejects with `sandbox:error` — never deadlocks
3. Released container destroyed and replaced after 15 min of idle time — verifiable via `docker ps`
4. `pool.drain()` stops and removes all pool containers; resolves returned promise; no containers remain
5. Zombie containers (label `itecify-sandbox=true`, not in pool) cleaned up on startup

### Existing Shared Contracts
- `packages/shared/src/constants.ts` — `SANDBOX.IDLE_TIMEOUT_MS` (15 min), `SANDBOX.PID_LIMIT`, etc. — import, never hardcode
- `packages/shared/src/socket-events.ts` — `SandboxStatus` type for any status emissions

### Prior Phase Context
- `.planning/phases/10-sandboxmanager-and-codeexecutor/10-CONTEXT.md` — SandboxManager API, container labeling, EventEmitter status pattern
- `apps/server/src/sandbox/SandboxManager.ts` — `create(language)`, `destroy(containerId)`, label application
- `apps/server/src/sandbox/types.ts` — `SandboxLanguage`, `TimeoutError`

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `SandboxManager.create(language)` — returns `Promise<string>` (containerId); already applies `itecify-sandbox=true` label
- `SandboxManager.destroy(containerId)` — stops + removes container; emits status events
- `SANDBOX.IDLE_TIMEOUT_MS` — `15 * 60 * 1000` in `packages/shared/src/constants.ts`
- `SandboxLanguage` type (`'node' | 'python'`) in `apps/server/src/sandbox/types.ts`

### Established Patterns
- One concern per file in `apps/server/src/sandbox/` (SandboxManager.ts, CodeExecutor.ts, types.ts)
- `SandboxManager extends EventEmitter` — status event pattern for lifecycle changes
- All limit values from `@itecify/shared` constants — never hardcoded
- TypeScript strict mode throughout

### Integration Points
- Phase 12 imports `ContainerPool` from `'./sandbox'` — replaces direct `SandboxManager.create()` calls in the socket handler
- `apps/server/src/express.ts` is currently a stub — Phase 12 touches it; Phase 11 does not
- Pool warmup should run after server process starts but before accepting connections (i.e., in the server init sequence, not at module load time)

</code_context>

<specifics>
## Specific Ideas

- The hand-rolled queue was chosen for its simplicity and alignment with the "no extra tooling" principle — future phases should not introduce `generic-pool` as a replacement unless the queue grows significantly more complex
- Eager replenishment (spawn on acquire) means the pool can briefly exceed `SANDBOX_POOL_SIZE` if multiple acquisitions happen in rapid succession before replacements complete — this is acceptable

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 11-container-pool*
*Context gathered: 2026-03-29*
