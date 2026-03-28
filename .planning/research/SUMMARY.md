# Project Research Summary

**Project:** iTECify — Sandbox Execution Engine (Milestone v1.1)
**Domain:** Docker container lifecycle + real-time terminal streaming + collaborative code execution
**Researched:** 2026-03-28
**Confidence:** HIGH

> This document supersedes the v1.0 platform-wide summary and focuses on Milestone v1.1: the sandbox execution engine. Platform-level findings (Y.js, Monaco, auth) are summarised briefly in "Prior Milestone Context" and are not repeated in full.

---

## Executive Summary

The iTECify sandbox execution engine is a server-side Docker pipeline that takes code from a Y.js collaborative document and runs it in an isolated container, streaming output back to a browser terminal in real time. Experts building this class of system (Replit, CodeSandbox) all converge on the same architecture: a pre-warmed container pool per language, one persistent bash session per project for the interactive terminal, and a separate one-shot exec per "Run" button click. The recommended approach is to build these as strictly layered components — `SandboxManager` → `ContainerPool` → `CodeExecutor` → `socket/server.ts` — in dependency order, with Docker images and shared socket contracts updated first to unblock all downstream work.

The key technical risks are deterministic and preventable: (1) `tar-stream@^3` uses the `streamx` library which is binary-incompatible with dockerode's `putArchive` — use `tar-stream@^2.2.0` only; (2) the TTY/non-TTY exec mode split must be chosen correctly at creation time — wrong choice produces garbled or hanging output with no obvious error; (3) container lifecycle leaks exhaust Docker resources when browser tabs close without clean teardown. All three are documented in the issue tracker with known fixes and must be handled in the initial implementation, not retrofitted.

The milestone is well-scoped. The existing monorepo already provides all shared contracts (`socket-events.ts`, `constants.ts`, `SANDBOX` limits) that this work must honour. The only prerequisites are: add 4 missing socket event types to `packages/shared`, update both sandbox Dockerfiles with dev tooling, and replace the bare `express.ts` stub with the full Socket.io server. Everything else is additive to port 3002.

---

## Key Findings

### Recommended Stack

Five runtime packages are added to `apps/server` and four to `apps/web`. No changes to `packages/shared` npm dependencies are required — only TypeScript type additions to existing files. The most critical version constraint is `tar-stream@^2.2.0`: v3 switched to the `streamx` library, which is binary-incompatible with dockerode's `putArchive` and produces unexpected EOF errors. All other packages are at current stable.

**Core technologies (new for v1.1):**

- `dockerode@^4.0.10`: Docker API client via Unix socket; manages full container lifecycle; v4 required for `NanoCpus` in `HostConfig`
- `tar-stream@^2.2.0`: builds in-memory tar archives from Y.Doc file content for `container.putArchive()` — **must be v2, not v3**
- `@xterm/xterm@^6.0.0` + `@xterm/addon-fit@^0.11.0` + `@xterm/addon-web-links@^0.12.0`: browser terminal emulator; replaces deprecated unscoped `xterm`; must load client-only via `next/dynamic({ ssr: false })`
- `socket.io@^4.8.3` (server) + `socket.io-client@^4.8.3` (web): real-time event bus on port 3002; ships its own TypeScript types — do not install `@types/socket.io`
- `express@^5.2.1`: HTTP layer replacing the bare `http.createServer()` stub; Express 5 is stable as of Dec 2024

**Critical constraints to enforce:**
- Pin `tar-stream@^2.2.0` via `overrides` in root `package.json` to block transitive upgrade to v3
- xterm major versions must match across `@xterm/xterm` and both addons
- All Y.js packages remain at v1.0 phase-01 validated pins (yjs@^13.6.15, hocuspocus@^3.4.4); do not upgrade during this milestone

### Expected Features

**Must have (table stakes) — users assume the product is broken without these:**

- Visible loading state when sandbox allocates (`sandbox:status` transitions: `creating` → `running`; terminal shows `Allocating sandbox...`)
- Streaming stdout/stderr to terminal as chunks arrive, not buffered to end
- Stderr visually distinct from stdout (ANSI red prefix: `\x1b[31m` on stderr chunks)
- Exit code signal on completion (`Process exited with code N`)
- 30-second execution timeout with user-visible message, not a silent hang
- Bidirectional stdin: user can type into the persistent bash session; Ctrl+C works
- Terminal resize: `exec.resize({ h, w })` called when fit addon fires
- Error state shown in terminal panel on container failure, never a blank box

**Should have (differentiators for v1.1):**

- Container pool with pre-warming (2 per language on startup) — reduces cold start from 1–3s to sub-500ms
- Persistent bash session per container (not fresh exec per command) — preserves working directory and shell state
- Language detection on Run button (`.ts`/`.js`/`.mjs` → `tsx`/`node`, `.py` → `python3`) — zero user configuration
- File sync via `putArchive` from Y.Doc content (not bind mount) — only project files reach container; clean isolation
- Idle timeout (15 min) with pool return and workspace cleanup — prevents resource leak; amortises startup cost
- Hard resource limits visible to users (256MB / 0.5 CPU / 100 PIDs / 30s exec) — more transparent than competitors
- Standalone `/sandbox-test` page — full pipeline test without Monaco/Auth coupling

**Defer to v2+:**

- Per-project `npm install` on demand (requires writable package cache layer per container)
- Network access / port forwarding inside sandbox (SSRF risk, security review required)
- Multiple simultaneous executions per session (output interleave complexity)
- Container state snapshots / restore (disk management not in scope)

**Missing socket events — must add to `packages/shared/src/socket-events.ts` before any code is written:**

| Event | Direction | Add to |
|-------|-----------|--------|
| `sandbox:run(projectId, files, entrypoint, language)` | Client → Server | `ClientToServerEvents` |
| `sandbox:stop(projectId)` | Client → Server | `ClientToServerEvents` |
| `terminal:resize(cols, rows)` | Client → Server | `ClientToServerEvents` |
| `sandbox:error(projectId, message)` | Server → Client | `ServerToClientEvents` |

### Architecture Approach

The sandbox pipeline maps to a strict 6-level dependency graph (from ARCHITECTURE.md). Docker images must exist before pool initialization can succeed. Shared contracts must be updated before either server or frontend TypeScript compiles. Server components are built inside-out: `manager.ts` (container lifecycle) → `executor.ts` (file sync + exec) → `pool.ts` (pre-warm + idle) → `socket/server.ts` (event bridge). Frontend components are last and depend on a running socket server.

The central architectural invariant: **one container lease per `projectId`**. A Socket.io room (`project:${projectId}`) maps to exactly one leased container. Multiple collaborating users share one terminal output stream via `io.to(room).emit()`. This prevents redundant allocation and ensures collaborative pairs see the same execution output.

**Major components:**

1. `sandbox/manager.ts` — dockerode create/start/stop/destroy; enforces `HostConfig` resource limits; `NetworkMode: 'none'` and `CapDrop: ['ALL']` on every container
2. `sandbox/executor.ts` — `writeFiles()` via `tar-stream@^2.2.0` + `putArchive`; `executeWithTimeout()` via non-TTY exec + `modem.demuxStream()`; uses Linux `timeout 30s` prefix inside container for process kill that does not destroy the container
3. `sandbox/pool.ts` — synchronous `acquire()` (no `await` between check and shift); acquisition waiter queue; 15-min idle timer started on release; `drain()` for graceful shutdown
4. `socket/server.ts` — replaces `express.ts` stub entirely; wires Socket.io events to pool + executor; owns room → container lease mapping; cleanup registry keyed by `socket.id`
5. `terminal/Terminal.tsx` — `dynamic(() => import(...), { ssr: false })`; xterm.js instantiated inside `useEffect`; `ResizeObserver` → `fitAddon.fit()` → `socket.emit('terminal:resize')`; container `div` requires explicit CSS height
6. `terminal/RunButton.tsx` — language detection from active file extension; triggers `sandbox:run`; disabled while execution is in progress

**Build order (non-negotiable):**

```
Level 0: sandbox images (node + python Dockerfiles)
    ↓
Level 1: shared socket-events.ts additions
    ↓
Level 2: sandbox/manager.ts  +  sandbox/executor.ts  (parallel)
    ↓
Level 3: sandbox/pool.ts
    ↓
Level 4: socket/server.ts
    ↓
Level 5: terminal/Terminal.tsx  +  terminal/RunButton.tsx  (parallel)
    ↓
Level 6: /sandbox-test page (end-to-end validation)
```

### Critical Pitfalls

**Sandbox-specific (address in this milestone):**

1. **TTY/non-TTY stream mismatch** — one-shot code execution uses `Tty: false` + `modem.demuxStream()`; interactive bash uses `Tty: true` without demux. Mixing them produces garbled binary frame headers in output or output that never ends. The `end` event on demuxed streams never fires — listen for `end` on the original muxed `execStream`.

2. **`putArchive` tar rejection** — always set `size: buffer.length` in the tar entry header; omitting it causes unexpected EOF. Set `uid: 1000, gid: 1000` — Docker's Go tar parser rejects `gid: 0`. Use synchronous `pack.entry(header, buffer)` form, not the streaming form.

3. **Container lifecycle leaks (zombie containers)** — when a Socket.io connection drops, stop and release the container. Implement a cleanup registry (`socket.id` → cleanup fns) in the connection handler. Add a 60-second background sweeper via `docker.listContainers()`. Use `autoRemove: true` in `createContainer` to prevent stopped-container disk accumulation.

4. **Pool race condition on concurrent acquire** — `acquire()` must use synchronous `Array.shift()` with no `await` between availability check and removal. Add a `Promise`-based waiter queue for pool exhaustion; timeout waiters at 10 seconds and emit `sandbox:status → 'error'` on expiry.

5. **xterm.js breaks Next.js SSR** — `'use client'` is not sufficient; Next.js still executes module-level code server-side during prerendering. Wrap Terminal with `next/dynamic({ ssr: false })`. Import xterm and all addons inside `useEffect` only, never at module scope. Container `div` must have explicit CSS `height` or `fitAddon.fit()` returns `0x0`.

6. **Exec timeout does not kill the container process** — `AbortController` cancels the dockerode HTTP stream but the container process continues running. Use `['timeout', '30s', 'node', 'main.js']` in the exec `Cmd` array — the Linux `timeout` binary sends `SIGTERM` + `SIGKILL` inside the container without killing the container itself.

7. **PTY resize not propagated** — on every `fitAddon.fit()` event, emit `terminal:resize` via Socket.io and call `container.resize({ h: rows, w: cols })` server-side. Call `resize()` once immediately on terminal open (default Docker PTY is 80x24). Only applicable to `Tty: true` execs.

8. **Ghost Socket.io connections + EPIPE on attach stream** — when a socket disconnects, destroy the container attach stream before releasing back to pool. Catch `EPIPE` on container streams. Map `socket.id` → `container.id` so reconnects can optionally resume the same container.

**Carry-forward from v1.0 (still active):**

9. **Socket.io CORS on port 3002** — the `Server` constructor must include `cors: { origin: 'http://localhost:3000', credentials: true }`. Without it, the initial polling handshake is blocked by the browser.

10. **npm workspaces TypeScript resolution** — `packages/shared/package.json` `exports` map must declare every subpath. `"moduleResolution": "node"` silently ignores the `exports` field; use `"bundler"` for Next.js and `"node16"` for the server.

---

## Implications for Roadmap

The 6-level dependency graph mandates strict bottom-up ordering. The suggested phase structure below maps each level to a deliverable, identifies parallelism opportunities, and flags which phases are safe to skip phase-research on.

### Phase 1: Sandbox Images + Shared Contracts

**Rationale:** Unblocks all downstream work. Docker images are a hard prerequisite for pool initialization. The 4 missing socket event type additions are a hard prerequisite for TypeScript compilation on both server and frontend. Both can be done in parallel by two developers.

**Delivers:** Buildable `itecify/node-sandbox` and `itecify/python-sandbox` images with dev tooling (tsx, typescript, nodemon, ipython, black, ruff, numpy, requests); updated `socket-events.ts` with `sandbox:run`, `sandbox:stop`, `sandbox:error`, `terminal:resize`; CMD changed from file-run to `bash` in both Dockerfiles.

**Avoids:** Pool startup failure from missing images (Sandbox Pitfall 3); TypeScript compile errors from missing event types in both server and frontend.

**Research flag:** Standard patterns. No additional research needed — Dockerfile patterns and socket type additions are mechanical.

### Phase 2: SandboxManager + CodeExecutor (can be developed in parallel)

**Rationale:** Both are independently testable against a live Docker daemon with no Socket.io dependency. Building these as isolated modules before the pool enables unit-level verification of the most complex logic: resource limits, tar archive construction, exec streaming, timeout handling.

**Delivers:** `sandbox/manager.ts` with full `HostConfig` isolation flags (`NetworkMode: 'none'`, `CapDrop: ['ALL']`, `PidsLimit: 100`, `Memory: 256MB`, `NanoCpus: 0.5e9`); `sandbox/executor.ts` with `writeFiles()` (tar-stream@2 + correct uid/gid/size headers) and `executeWithTimeout()` (non-TTY exec + `modem.demuxStream` + `timeout 30s` prefix in Cmd).

**Avoids:** TTY/non-TTY mismatch (Sandbox Pitfall 1); putArchive tar rejection (Sandbox Pitfall 2); exec timeout process leak (Sandbox Pitfall 6).

**Research flag:** Standard patterns. STACK.md and ARCHITECTURE.md provide working code patterns for all of this. No research phase needed.

### Phase 3: ContainerPool

**Rationale:** Wraps SandboxManager; depends on Phase 2 API being stable. Pool is the most failure-prone component under concurrent load and requires stress testing before being wired into the socket server.

**Delivers:** `sandbox/pool.ts` with synchronous `acquire()`, waiter queue with 10-second timeout, per-container idle timer (15 min), graceful `drain()` for server shutdown, `SANDBOX_POOL_SIZE` env var.

**Avoids:** Pool race condition on concurrent acquire (Sandbox Pitfall 3 — synchronous `shift()`, no await between check and take); pool exhaustion deadlock (waiter queue with timeout and `sandbox:status → 'error'`).

**Research flag:** The waiter queue pattern is described but not prescribed in detail. If a hand-rolled 20-line queue proves fragile during stress testing, evaluate `generic-pool` as a library alternative during implementation.

### Phase 4: Socket.io Server (replaces express.ts stub)

**Rationale:** Integration point. Depends on Phase 1 (shared contracts), Phase 3 (ContainerPool). This is where all cleanup registry, CORS, and room→container mapping are wired. Replaces the bare stub entirely.

**Delivers:** `socket/server.ts` with full Express + Socket.io server; cleanup registry keyed by `socket.id`; project room → container lease mapping; all event handlers (`sandbox:run`, `sandbox:stop`, `terminal:input`, `terminal:resize`, `disconnect`); CORS configured for port 3000.

**Avoids:** Container lifecycle leaks (Sandbox Pitfall 5 — cleanup registry + EPIPE handling); Socket.io CORS (Pitfall 9); zombie containers (Critical Pitfall 5 from platform research).

**Research flag:** Standard patterns. No additional research needed.

### Phase 5: Frontend Terminal Components (can be developed in parallel)

**Rationale:** Depends on Phase 1 (shared event types) and a running Phase 4 server. `Terminal.tsx` and `RunButton.tsx` are independent of each other.

**Delivers:** `Terminal.tsx` with `next/dynamic({ ssr: false })`, xterm.js VS Dark theme, fit addon, web-links addon, `ResizeObserver` → `fitAddon.fit()` → `socket.emit('terminal:resize')`; `RunButton.tsx` with language detection and execution state management; `lib/socket-client.ts` singleton; status bar with sandbox state dot.

**Avoids:** xterm.js SSR crash (Sandbox Pitfall 4 — `dynamic` wrapper first line); resize not propagated to PTY (Sandbox Pitfall 7 — `ResizeObserver` + `container.resize()` in same PR).

**Research flag:** Standard patterns. xterm.js Next.js integration is fully documented with verified code in STACK.md.

### Phase 6: Standalone Test Page + End-to-End Validation

**Rationale:** End-to-end smoke test that validates the full pipeline without auth, Monaco, or Hocuspocus coupling. Required for isolated iteration without depending on Dev 1's editor work.

**Delivers:** `/sandbox-test` route with minimal xterm.js instance, file input textarea, Run button, status indicator. No auth gate. Exercises the full path: pool acquire → putArchive → exec → streaming output → idle timeout → pool return.

**Research flag:** Standard patterns. No research needed.

### Phase Ordering Rationale

- Phase 1 and the two parts of Phase 2 contain no intra-phase dependencies — image build and socket type additions can happen in parallel; `manager.ts` and `executor.ts` can be written in parallel.
- Phase 3 (pool) must follow Phase 2 (manager) because the pool wraps the manager.
- Phase 4 (socket server) must follow both Phase 1 and Phase 3.
- Phases 5 and 6 require a running Phase 4 server; no frontend can be meaningfully tested against the bare stub.
- This ordering is the 6-level graph from ARCHITECTURE.md expressed as development phases.

### Research Flags

**Needs research or spike during planning:**
- **Phase 3 (ContainerPool):** Waiter queue implementation for pool exhaustion is described but not prescribed. Evaluate `generic-pool` vs hand-rolled queue during Phase 3 kickoff.

**Standard patterns — skip research-phase:**
- **Phase 1:** Mechanical changes. Dockerfile dev-tooling additions and socket type stubs need no research.
- **Phase 2:** `manager.ts` and `executor.ts` patterns are fully prescribed in STACK.md and ARCHITECTURE.md with working code.
- **Phase 4:** CORS and cleanup registry patterns are fully documented in PITFALLS.md.
- **Phase 5:** xterm.js Next.js patterns are verified with code in STACK.md.
- **Phase 6:** Smoke test page is trivial once Phases 1–5 are stable.

---

## Prior Milestone Context (v1.0 — Preserved)

The following platform-wide decisions were validated in Milestone v1.0 and remain unchanged:

| Area | Decision | Status |
|------|----------|--------|
| Y.js version | `yjs@^13.6.15` pinned via npm overrides | Validated — do not upgrade |
| Hocuspocus | `@hocuspocus/server@^3.4.4` (stable, not 4.0.0-rc.0) | Validated |
| Two-port split | Port 3001 = Hocuspocus only; Port 3002 = Express + Socket.io only | Hard constraint — protocols are binary-incompatible |
| Monaco SSR | All Monaco components use `dynamic(() => import(...), { ssr: false })` | Validated in Phase 01 |
| NextAuth v5 | `AUTH_SECRET` env var; `@auth/prisma-adapter`; split-config pattern for edge | Validated in Phase 01 |
| TypeScript resolution | `"moduleResolution": "bundler"` (Next.js), `"node16"` (server); explicit `exports` map in `packages/shared` | Validated in Phase 01 |

Sandbox work lives entirely on port 3002 and is additive. `hocuspocus.ts` (port 3001) is untouched. `packages/ai-peer` connects to port 3001, not 3002, and is unaffected.

---

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | All versions verified via `npm view` on 2026-03-28; tar-stream v2/v3 incompatibility confirmed via GitHub issue tracker and npm dep tree inspection |
| Features | HIGH | Table stakes verified across Replit, CodeSandbox, Gitpod (March 2026); pool sub-500ms latency claim from Dec 2025 pre-warm blog (MEDIUM for exact ms numbers) |
| Architecture | HIGH | Dependency graph and component boundaries derived from existing codebase contracts; build order is deterministic from dependency analysis |
| Pitfalls | HIGH | All sandbox pitfalls verified against official dockerode issue tracker (#240, #422, #534, #535); TTY/non-TTY behavior verified against Docker Remote API docs |

**Overall confidence:** HIGH

### Gaps to Address

- **Pool waiter queue implementation:** The research describes the pattern but leaves implementation detail open. Decide during Phase 3 planning whether to use `generic-pool` or a hand-rolled 20-line queue. Document the decision before writing code.
- **`tar-stream` version enforcement:** Root `package.json` should add an `overrides` entry (`"tar-stream": "^2.2.0"`) before Phase 2 to prevent transitive upgrade. Verify this works correctly with npm workspaces v10.
- **Multi-user stdin ownership:** The architecture establishes that multiple collaborators share one container's terminal output, but the UX for "who can write to stdin" is unspecified. Determine before Phase 4 whether all room members can emit `terminal:input` or only the session initiator.
- **Socket.io client singleton and hot reload:** `lib/socket-client.ts` singleton must handle Next.js App Router hot reload in dev without accumulating connections. Verify the `global.__socket` pattern against Next.js 16 fast refresh before Phase 5.

---

## Sources

### Primary (HIGH confidence)

- dockerode npm/GitHub — `putArchive`, exec demuxStream, NanoCpus HostConfig (issues #240, #422, #534, #535)
- tar-stream npm registry — v2 vs v3 dep diff (readable-stream vs streamx); verified via `npm view tar-stream@3.1.8 dependencies`
- @xterm/xterm npm — v6 package scope change; addon version requirements
- socket.io TypeScript docs — typed event generics for `ServerToClientEvents`/`ClientToServerEvents`
- Docker Remote API docs — TTY/non-TTY stream format, NanoCpus formula, `container.resize()`, `timeout` binary in containers
- Docker resource constraints docs — NanoCpus = cpu_float × 1e9
- OWASP Docker Security Cheat Sheet — docker.sock risk model and socket proxy mitigation
- xterm.js + Next.js App Router dynamic import — vercel/next.js discussions #56241

### Secondary (MEDIUM confidence)

- Agent Sandbox Pre-Warming Pool blog (Dec 2025) — pool achieves sub-500ms latency claim
- xterm.js + dockerode + Socket.io reference implementation (mkjiau/xtermjs-dockerode-expressjs-socket)
- node-docker-pool — idle timer pattern reference
- Noxterm (Medium, 2025) — production terminal architecture patterns

### Tertiary

- WebContainers tutorial — bidirectional terminal UX reference only (WebContainers are out of scope for this project)

---
*Research completed: 2026-03-28*
*Ready for roadmap: yes*
