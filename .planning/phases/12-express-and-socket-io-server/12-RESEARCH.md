# Phase 12: Express and Socket.io Server - Research

**Researched:** 2026-03-29
**Domain:** Express v5, Socket.io v4, dockerode exec TTY bash sessions, Node.js streams
**Confidence:** HIGH

## Summary

Phase 12 wires `apps/server/src/express.ts` into a real Express + Socket.io server on port 3002 and introduces `apps/server/src/sandbox-socket.ts` to handle all sandbox and terminal events. The core integration is between Socket.io room management and the existing `ContainerPool` + `CodeExecutor` classes from Phase 11/10. The ContainerPool API is fully implemented and tested; this phase is entirely about bridging it to Socket.io clients.

The primary complexity is in three areas: (1) broadcasting async-generator output from `CodeExecutor.executeWithTimeout` to a Socket.io room in real time, (2) maintaining a persistent dockerode exec stream per project room for bidirectional `terminal:input`/`terminal:output`, and (3) handling concurrent `sandbox:run` calls for the same project by aborting in-flight execution and releasing the stale container. All three patterns have clear implementations given the existing codebase.

One important bridging detail: `ContainerPool.acquire()` returns a `string` (containerId), while `CodeExecutor.writeFiles()` and `executeWithTimeout()` take a `Docker.Container` object. The bridge is `docker.getContainer(containerId)` which is synchronous and requires a shared `Docker` instance.

**Primary recommendation:** Two-file split (express.ts + sandbox-socket.ts), shared Docker instance, session map typed as `Map<string, SessionEntry>`, version counter for concurrent sandbox:run race protection, `io.to(room).emit()` for collaborative broadcast.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-01:** All room members can send `terminal:input` — any socket connected to `project:${projectId}` can write to the container's bash session. No initiator-only restriction. Server logic: broadcast stdin from any socket in the room to the persistent bash stream.
- **D-02:** Replace — when `sandbox:run` arrives for a `projectId` that already has an active container, release the existing container back to the pool, acquire a fresh one, write the new files, and start execution. Emit `sandbox:status → 'stopped'` for the old session and `sandbox:status → 'creating'` for the new one.
- **D-03:** `sandbox:stop` releases the container back to `ContainerPool` and tears down the bash session. No session state carries over. `sandbox:status → 'stopped'` emitted to room.
- **D-04:** Two-file split: `express.ts` (server init, CORS, Socket.io attachment, pool.sweep() + pool.warmup() startup, delegates to sandbox-socket.ts) and `sandbox-socket.ts` (all sandbox and terminal event handlers, project room management, session state map).

### Claude's Discretion

- In-memory session map type (`Map<string, SessionEntry>` shape — choose ergonomic fields)
- Bash session implementation — dockerode exec with `{ AttachStdin: true, AttachStdout: true, AttachStderr: true, Tty: true }` kept open for the container lifetime; Claude picks the stream wiring pattern
- Disconnect cleanup timer (5s) — `setTimeout` after `socket.on('disconnect')` before releasing; Claude handles the implementation
- Dependencies to add: `express`, `socket.io`, `@types/express` — Claude adds to `apps/server/package.json`
- CORS `origin` value: `process.env.CORS_ORIGIN ?? 'http://localhost:3000'` or hardcoded for dev — Claude picks

### Deferred Ideas (OUT OF SCOPE)

None — discussion stayed within phase scope.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| SRV-02 | Express server runs on port 3002 with Socket.io and REST routes (`/api/*`) | Express v5 + Socket.io v4 TypeScript patterns documented below; CORS, room management, typed server patterns all verified |
</phase_requirements>

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| express | 5.2.1 | HTTP server + REST routes | Already npm-latest; v5 adds native async error forwarding — no try/catch boilerplate |
| socket.io | 4.8.3 | WebSocket server with room support | Project decision (CLAUDE.md); typed server via generics; room broadcast is first-class |
| @types/express | 5.0.6 | TypeScript types for Express v5 | Required for strict mode |

**Version verification:** Confirmed via `npm view` on 2026-03-29.

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| dockerode | ^4.0.10 (already installed) | `getContainer(id)` to bridge ContainerPool string IDs to Docker.Container objects | Required for CodeExecutor calls |
| http (Node built-in) | — | `http.createServer(app)` so Socket.io can attach to the same server as Express | Always — Socket.io requires an http.Server, not an Express app directly |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| express v5 | fastify, koa | Project picked Express; only REST /api/* routes needed; no reason to introduce another framework |
| socket.io | ws, uWebSockets | socket.io provides rooms, namespaces, and reconnection built-in; project contract uses it explicitly |

**Installation:**

```bash
cd apps/server && npm install express socket.io
npm install --save-dev @types/express
```

## Architecture Patterns

### Recommended Project Structure

```
apps/server/src/
├── express.ts          # Server init: Express app, http.Server, Socket.io, pool startup
├── sandbox-socket.ts   # All sandbox:run/stop + terminal:input handlers, session map
├── sandbox/            # Phase 10/11 — ContainerPool, CodeExecutor, SandboxManager
│   ├── index.ts
│   ├── ContainerPool.ts
│   ├── CodeExecutor.ts
│   ├── SandboxManager.ts
│   └── types.ts
└── hocuspocus.ts       # Untouched — port 3001
```

### Pattern 1: Express + Socket.io Typed Server

`express.ts` creates the Express app, wraps it in `http.createServer(app)`, attaches Socket.io with CORS, runs pool startup, then listens.

```typescript
// Source: socket.io/docs/v4/typescript + socket.io/docs/v4/server-initialization
import express from 'express'
import { createServer } from 'http'
import { Server } from 'socket.io'
import {
  ServerToClientEvents,
  ClientToServerEvents,
  PORTS,
} from '@itecify/shared'
import { ContainerPool } from './sandbox'
import { registerSandboxSocket } from './sandbox-socket'

const app = express()
app.use(express.json())

const httpServer = createServer(app)
const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  cors: {
    origin: process.env.CORS_ORIGIN ?? 'http://localhost:3000',
    methods: ['GET', 'POST'],
  },
})

const pool = new ContainerPool()

// REST health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', pool: pool.stats })
})

// Delegate all socket events to sandbox-socket module
registerSandboxSocket(io, pool)

async function start() {
  await pool.sweep()
  await pool.warmup()
  httpServer.listen(PORTS.EXPRESS, () =>
    console.log(`[express] listening on port ${PORTS.EXPRESS}`)
  )
}

start().catch(console.error)
```

### Pattern 2: Session Map + SessionEntry Shape

`sandbox-socket.ts` maintains one `SessionEntry` per `projectId`. The session entry holds everything needed to tear down cleanly on `sandbox:stop` or disconnect.

```typescript
import Docker from 'dockerode'
import { ContainerPool, CodeExecutor } from './sandbox'
import type { SandboxLanguage } from './sandbox'

interface SessionEntry {
  containerId: string
  language: SandboxLanguage
  bashStream: NodeJS.ReadWriteStream | null  // persistent TTY exec stream
  version: number                            // incremented on each sandbox:run
}

const sessions = new Map<string, SessionEntry>()
const executor = new CodeExecutor()
const docker = new Docker()
```

### Pattern 3: sandbox:run Handler with Replace Semantics

When `sandbox:run` fires, tear down any existing session for the `projectId`, acquire a fresh container, write files, and stream output. A `version` counter guards against stale chunks from interrupted generators.

```typescript
socket.on('sandbox:run', async (projectId, files, entrypoint, language) => {
  const room = `project:${projectId}`
  await socket.join(room)

  // Replace semantics: tear down existing session if present
  const existing = sessions.get(projectId)
  if (existing) {
    io.to(room).emit('sandbox:status', projectId, 'stopped')
    pool.release(existing.containerId, existing.language)
    sessions.delete(projectId)
  }

  io.to(room).emit('sandbox:status', projectId, 'creating')

  let containerId: string
  try {
    containerId = await pool.acquire(language)
  } catch (err) {
    io.to(room).emit('sandbox:error', projectId, (err as Error).message)
    return
  }

  const version = Date.now()
  const entry: SessionEntry = { containerId, language, bashStream: null, version }
  sessions.set(projectId, entry)

  const container = docker.getContainer(containerId)

  try {
    await executor.writeFiles(container, files)
    io.to(room).emit('sandbox:status', projectId, 'running')

    const cmd = language === 'node'
      ? ['tsx', entrypoint]
      : ['python3', entrypoint]

    for await (const chunk of executor.executeWithTimeout(container, cmd, 30_000)) {
      // Guard: if session was replaced during execution, discard stale chunks
      const current = sessions.get(projectId)
      if (!current || current.version !== version) break
      io.to(room).emit('terminal:output', chunk.data)
    }

    // Only emit idle if this session is still current
    const current = sessions.get(projectId)
    if (current && current.version === version) {
      io.to(room).emit('sandbox:status', projectId, 'idle')
    }
  } catch (err) {
    io.to(room).emit('sandbox:error', projectId, (err as Error).message)
    io.to(room).emit('sandbox:status', projectId, 'error')
  }
})
```

### Pattern 4: Persistent Bash Session for terminal:input

The persistent bash session uses `exec` with `Tty: true` and `hijack: true`, keeping the stream open for the lifetime of the container session. `terminal:input` writes keystrokes directly to `stream`.

```typescript
// Start bash session after acquiring container
async function startBashSession(
  container: Docker.Container,
  onOutput: (data: string) => void
): Promise<NodeJS.ReadWriteStream> {
  const exec = await container.exec({
    Cmd: ['bash'],
    AttachStdin: true,
    AttachStdout: true,
    AttachStderr: true,
    Tty: true,        // TTY mode for interactive bash — correct for terminal:input
  })
  const stream = await exec.start({ hijack: true, stdin: true })
  stream.on('data', (chunk: Buffer) => onOutput(chunk.toString()))
  stream.on('error', () => {})
  stream.on('end', () => {})
  return stream
}

// In terminal:input handler (D-01: any socket in the room can send)
socket.on('terminal:input', (data: string) => {
  // Find which project room this socket is in
  for (const room of socket.rooms) {
    if (room.startsWith('project:')) {
      const projectId = room.slice('project:'.length)
      const entry = sessions.get(projectId)
      if (entry?.bashStream) {
        entry.bashStream.write(data)
      }
    }
  }
})
```

**Note on Tty: true vs Tty: false:** CodeExecutor uses `Tty: false` with `demuxStream` for non-interactive execution (correctly demuxes stdout/stderr). The bash session for `terminal:input` uses `Tty: true` — in TTY mode, stdout and stderr are merged into a single stream (no multiplexing header), so `demuxStream` is NOT needed. Data arrives as raw bytes directly on the stream.

### Pattern 5: Disconnect Cleanup with 5-Second Timer

```typescript
// Source: socket.io/docs/v4/rooms — "sockets leave all channels automatically on disconnect"
socket.on('disconnect', () => {
  for (const room of [...socket.rooms]) {
    if (!room.startsWith('project:')) continue
    const projectId = room.slice('project:'.length)

    // Only clean up if this socket is the last one in the room
    const room_members = io.sockets.adapter.rooms.get(room)
    if (room_members && room_members.size > 1) continue  // other tabs still connected

    setTimeout(() => {
      const entry = sessions.get(projectId)
      if (!entry) return
      pool.release(entry.containerId, entry.language)
      sessions.delete(projectId)
      // No status emit — room may have no members
    }, 5_000)
  }
})
```

**Note on room membership at disconnect:** `socket.rooms` is still populated during `disconnect` (rooms are cleaned up after the event fires). The `io.sockets.adapter.rooms` map reflects the pre-disconnect state at the time the event fires; the disconnecting socket is still counted. Adjust check to `size > 1` to mean "other peers remain".

### Anti-Patterns to Avoid

- **Attaching Socket.io to the Express app directly:** Socket.io requires `http.Server`, not an Express app. Always `createServer(app)` first, then `new Server(httpServer, opts)`.
- **Tty: true with demuxStream:** TTY mode merges streams; `demuxStream` expects the 8-byte multiplexing header that only exists when `Tty: false`. Using `demuxStream` on a TTY stream produces garbage output.
- **Hardcoding port 3002:** Always use `PORTS.EXPRESS` from `@itecify/shared`.
- **Hardcoding 'http://localhost:3000' for CORS:** Use `process.env.CORS_ORIGIN ?? 'http://localhost:3000'` to allow deployment-time override.
- **Shared Docker instance vs. per-executor instance:** `CodeExecutor` creates its own `Docker` instance by default. If you also need `docker.getContainer(id)` in sandbox-socket.ts, instantiate one `Docker` instance and pass it to both `ContainerPool` and `CodeExecutor` constructors.
- **Not guarding stale chunks after sandbox:run replace:** The async generator continues yielding after the session is replaced. A version counter is the simplest guard — check on each `yield`.
- **Using socket.to(room) instead of io.to(room) for execution output:** `socket.to(room)` excludes the sender. `io.to(room)` includes all room members. For `terminal:output`, use `io.to(room)` so the initiating tab also sees the output.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Room-based broadcast | Custom client list tracking | `io.to('project:X').emit()` | Socket.io rooms are O(1), survive reconnect within session |
| CORS handling | Manual header middleware | Socket.io `cors` option + express `cors` package if needed for REST | CORS pre-flight and credentials require edge-case handling |
| WebSocket upgrade | Manual HTTP upgrade | Socket.io handles Engine.IO framing, ping/pong, fallback to polling | Protocol-level complexity |
| Connection multiplexing | Separate server per feature | Socket.io namespaces or delegated handler modules | Phase 14 AI events add a new module, not a new server |

**Key insight:** Socket.io's room abstraction handles the multi-tab collaborative broadcast requirement (SC-3) with a single `io.to(room).emit()` call — no custom subscriber lists needed.

## Runtime State Inventory

> Not applicable — this is a greenfield implementation phase, not a rename/refactor/migration.

## Common Pitfalls

### Pitfall 1: Socket.io Attached to Express App Instead of HTTP Server

**What goes wrong:** `new Server(app, opts)` — Socket.io silently falls back to polling or errors because it cannot perform the WebSocket HTTP upgrade.
**Why it happens:** Express apps are not `http.Server` instances.
**How to avoid:** Always `const httpServer = createServer(app); const io = new Server(httpServer, opts)`.
**Warning signs:** Clients always polling, never upgrading to WebSocket; browser dev tools shows no 101 Upgrade response.

### Pitfall 2: TTY Mode + demuxStream

**What goes wrong:** Using `Tty: true` in the bash session exec but then calling `docker.modem.demuxStream()` produces corrupted output — each byte has an unexpected prefix from the missing multiplexing header.
**Why it happens:** `demuxStream` expects Docker's 8-byte stream header (present only when `Tty: false`). TTY mode outputs raw bytes.
**How to avoid:** For `terminal:input`/`terminal:output` bash sessions use `Tty: true` and listen on `stream.on('data', ...)` directly. For `sandbox:run` execution (non-interactive), use `Tty: false` with `demuxStream` — exactly as `CodeExecutor.executeWithTimeout` already does.
**Warning signs:** Terminal output starts with null bytes or misaligned characters.

### Pitfall 3: Stale Chunks After sandbox:run Replace

**What goes wrong:** Two rapid `sandbox:run` events on the same project — the first generator is still running and its chunks arrive in the room after the second session started.
**Why it happens:** The async generator from `CodeExecutor.executeWithTimeout` does not know the session was replaced.
**How to avoid:** Store a `version` number in `SessionEntry`. Each `sandbox:run` sets `version = Date.now()`. Inside the `for await` loop, check `sessions.get(projectId)?.version !== version` and `break` if stale.
**Warning signs:** Terminal output from the previous run appears after a new run starts.

### Pitfall 4: docker.getContainer(id) Uses Different Docker Instance

**What goes wrong:** `ContainerPool` and the `sandbox-socket.ts` bridge code create separate `Docker` instances. In rare network configurations this can cause issues; more importantly, if you wrap `Docker` with a custom mock in tests, the two instances won't share state.
**Why it happens:** Both `ContainerPool` and `CodeExecutor` default to `new Docker()` internally.
**How to avoid:** Instantiate one shared `Docker` at module level in `express.ts`, pass it to `new ContainerPool(docker)` and `new CodeExecutor(docker)`. Also pass `docker` to the `registerSandboxSocket` function for `docker.getContainer(id)` calls.

### Pitfall 5: Disconnect Cleanup Fires When Other Tabs Are Still Open

**What goes wrong:** SC-4 says "closing the browser tab... causes the container to be stopped." If two tabs are in the same room, closing one should NOT destroy the container.
**Why it happens:** Each tab has its own socket; `disconnect` fires per-socket, not per-room.
**How to avoid:** Check `io.sockets.adapter.rooms.get(room)?.size` at the time the `setTimeout` callback fires. At that point the disconnected socket has already left, so `size === 0` means the room is empty. Only then release the container.

### Pitfall 6: Express v5 Async Error Propagation

**What goes wrong:** In Express v4, unhandled rejections in route handlers do not call the error handler — they hang the request. In Express v5 they do propagate. This is a benefit, but means any thrown error without a proper error handler results in 500 responses instead of silent hangs.
**Why it happens:** Express v5 changed promise handling in route middleware.
**How to avoid:** Add a global error handler middleware in `express.ts`. Keep it minimal for Phase 12 — `app.use((err, _req, res, _next) => res.status(500).json({ error: err.message }))`.

## Code Examples

Verified patterns from official sources:

### Socket.io Typed Server Creation

```typescript
// Source: https://socket.io/docs/v4/typescript/
import { Server } from 'socket.io'
import { createServer } from 'http'
import express from 'express'
import type { ServerToClientEvents, ClientToServerEvents } from '@itecify/shared'

const app = express()
const httpServer = createServer(app)
const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  cors: { origin: 'http://localhost:3000', methods: ['GET', 'POST'] },
})
```

### Room Join and Broadcast

```typescript
// Source: https://socket.io/docs/v4/rooms/
// Join a room
await socket.join(`project:${projectId}`)

// Broadcast to ALL room members including sender
io.to(`project:${projectId}`).emit('terminal:output', data)

// Broadcast to all EXCEPT sender
socket.to(`project:${projectId}`).emit('terminal:output', data)
```

### Dockerode Exec — Persistent TTY Bash Session (terminal:input)

```typescript
// Source: https://github.com/apocas/dockerode README — hijack exec pattern
// Tty: true merges stdout+stderr into single stream; no demuxStream needed
const exec = await container.exec({
  Cmd: ['bash'],
  AttachStdin: true,
  AttachStdout: true,
  AttachStderr: true,
  Tty: true,
})
const stream = await exec.start({ hijack: true, stdin: true })
stream.on('data', (chunk: Buffer) => {
  io.to(room).emit('terminal:output', chunk.toString())
})
// Write keystrokes:
stream.write(inputData)   // called from terminal:input handler
```

### Bridging ContainerPool → CodeExecutor

```typescript
// ContainerPool.acquire() → string (containerId)
// CodeExecutor methods take Docker.Container
// Bridge: docker.getContainer(containerId) — synchronous, no await
const containerId = await pool.acquire(language)        // string
const container = docker.getContainer(containerId)       // Docker.Container
await executor.writeFiles(container, files)
for await (const chunk of executor.executeWithTimeout(container, cmd, 30_000)) { ... }
```

### 5-Second Disconnect Cleanup

```typescript
// Source: https://socket.io/docs/v4/rooms/ — rooms are cleared after disconnect event
socket.on('disconnect', () => {
  for (const room of [...socket.rooms]) {
    if (!room.startsWith('project:')) continue
    const projectId = room.slice('project:'.length)
    setTimeout(() => {
      // At this point socket has already left; room.size === 0 means no other members
      const members = io.sockets.adapter.rooms.get(room)
      if (members && members.size > 0) return  // other tabs still connected
      const entry = sessions.get(projectId)
      if (!entry) return
      pool.release(entry.containerId, entry.language)
      sessions.delete(projectId)
    }, 5_000)
  }
})
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `app.listen()` then attach Socket.io | `createServer(app)` → `new Server(httpServer)` | Socket.io v2+ | Socket.io cannot hook into Express app's listen |
| Express v4 try/catch in async handlers | Express v5 native promise rejection forwarding | Express v5.0 (2024) | Write cleaner async routes; add global error handler |
| `socket.on('disconnect')` with immediate cleanup | `socket.on('disconnect')` + 5s `setTimeout` | Pattern — not a version change | Handles transient disconnects / page refresh without destroying containers |

**Deprecated/outdated:**

- `app.del()`: removed in Express v5, use `app.delete()`.
- `req.param()`: removed in Express v5, use `req.params`/`req.body`/`req.query`.
- `res.json(obj, status)`: removed in Express v5, use `res.status(status).json(obj)`.

## Open Questions

1. **Ctrl+C handling in the persistent bash session (SC-5)**
   - What we know: The CONTEXT.md says "Ctrl+C terminates a running process without killing the container." In TTY mode, writing `'\x03'` (ETX byte) to the bash stream sends SIGINT to the foreground process.
   - What's unclear: Whether this works correctly when `tsx` or `python3` is running inside bash via the exec approach vs. the persistent bash approach. The persistent bash session handles it naturally via TTY signal forwarding. The `executeWithTimeout` path kills via `kill -9 $PID`, not SIGINT.
   - Recommendation: Implement bash session with `Tty: true`; `terminal:input` with `'\x03'` will send SIGINT naturally. The `sandbox:run` execution flow uses `executeWithTimeout` which handles timeout-kill separately. The two paths (persistent bash session vs. one-shot execution) serve different purposes; both need to be wired.

2. **When does the persistent bash session start — at sandbox:run or at connect?**
   - What we know: CONTEXT.md says the bash session is per-container. ContainerPool containers already have bash running (`CMD: ["bash"]`). The persistent session for `terminal:input` is a second exec call on top.
   - What's unclear: Whether to start the bash session immediately on `sandbox:run` (alongside execution) or lazily on first `terminal:input`.
   - Recommendation: Start the bash session immediately when a container is acquired during `sandbox:run`. This ensures `terminal:input` is always wired once the container is live. Emit its output to the same room as `sandbox:run` output.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | All server code | Yes | v22.2.0 | — |
| Docker | ContainerPool/CodeExecutor | Yes | 29.3.1 | — |
| express (npm) | HTTP server | Not yet installed | — | Install in this phase |
| socket.io (npm) | WebSocket server | Not yet installed | — | Install in this phase |
| @types/express (npm) | TypeScript types | Not yet installed | — | Install in this phase |
| dockerode (npm) | Already in deps | Yes | ^4.0.10 | — |

**Missing dependencies with no fallback:**

- `express@5.2.1` — must be installed (`npm install express` in apps/server)
- `socket.io@4.8.3` — must be installed (`npm install socket.io` in apps/server)
- `@types/express@5.0.6` — must be installed (`npm install --save-dev @types/express` in apps/server)

**Missing dependencies with fallback:** None.

## Sources

### Primary (HIGH confidence)

- https://socket.io/docs/v4/typescript/ — typed server generic parameters, room broadcast
- https://socket.io/docs/v4/server-initialization/ — Express + http.Server attachment, CORS options
- https://socket.io/docs/v4/rooms/ — socket.join(), io.to(), disconnect + room cleanup
- https://socket.io/docs/v4/server-socket-instance/ — socket.rooms, disconnect event lifecycle
- https://github.com/apocas/dockerode/blob/master/README.md — hijack exec, Tty, demuxStream
- https://expressjs.com/en/guide/migrating-5.html — Express v5 breaking changes

### Secondary (MEDIUM confidence)

- `npm view express version` / `npm view socket.io version` — verified latest versions 2026-03-29
- Codebase inspection of `ContainerPool.ts`, `CodeExecutor.ts`, `SandboxManager.ts` — actual API signatures
- Codebase inspection of `packages/shared/src/socket-events.ts` — locked event type signatures

### Tertiary (LOW confidence)

- WebSearch: dockerode exec TTY bash session pattern — cross-verified with README example

## Metadata

**Confidence breakdown:**

- Standard stack: HIGH — versions verified via npm registry on research date
- Architecture: HIGH — based on direct codebase inspection of all upstream APIs
- Socket.io patterns: HIGH — verified against official Socket.io v4 docs
- Dockerode bash session: MEDIUM — pattern verified from README hijack example; TTY+demuxStream interaction cross-checked with existing CodeExecutor comments
- Pitfalls: HIGH — most derived from existing codebase comments (Research finding notes in CodeExecutor) and official docs

**Research date:** 2026-03-29
**Valid until:** 2026-04-28 (stable ecosystem; socket.io and express major versions don't change frequently)
