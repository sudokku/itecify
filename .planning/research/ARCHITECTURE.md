# Architecture Patterns

**Domain:** Real-time collaborative AI-powered coding sandbox
**Researched:** 2026-03-28
**Confidence:** HIGH

---

## Sandbox Execution Engine — Integration Architecture

This document focuses on the integration question for Milestone v1.1: how the new sandbox components fit into the existing two-port server, the data flow from "Run" click to terminal output, how the container pool maps to Socket.io rooms, and the safe build order.

---

## System Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                          Browser (Port 3000)                         │
│                                                                     │
│  ┌──────────────┐  ┌─────────────────┐  ┌──────────────────────┐   │
│  │ Monaco Editor│  │  xterm.js Panel │  │    AI Panel          │   │
│  │ + y-monaco   │  │  (terminal UI)  │  │  (ai-suggestions)    │   │
│  └──────┬───────┘  └────────┬────────┘  └──────────┬───────────┘   │
│         │ Y.js CRDT updates │ keystroke/resize      │ reads Y.Map  │
└─────────┼───────────────────┼───────────────────────┼──────────────┘
          │                   │                       │
          │ WS (binary)       │ WS (Socket.io)        │ (in-process)
          ▼                   ▼                       │
┌─────────────────┐  ┌────────────────────────────────┼─────────────┐
│  Port 3001      │  │  Port 3002                     │             │
│  Hocuspocus     │  │  Express + Socket.io            │             │
│  (Y.js CRDT     │  │                                 │             │
│   WebSocket     │  │  ┌─────────────────────────┐   │             │
│   + awareness)  │  │  │  socket/server.ts       │   │             │
│                 │  │  │  (event router)         │   │             │
│  ┌───────────┐  │  │  └────┬────────┬───────────┘   │             │
│  │ SQLite    │  │  │       │        │               │             │
│  │ Y.Doc     │  │  │  ┌────▼──┐  ┌──▼────────────┐  │             │
│  │ persister │  │  │  │ pool  │  │  executor.ts  │  │             │
│  └───────────┘  │  │  │ .ts   │  │  (exec+files) │  │             │
│                 │  │  └────┬──┘  └───────────────┘  │             │
└────────┬────────┘  │       │                         │             │
         │           │  ┌────▼──────────────────────┐  │             │
         │           │  │  manager.ts               │  │             │
         │           │  │  (dockerode lifecycle)    │  │             │
         │           │  └────────────┬──────────────┘  │             │
         │           └───────────────┼─────────────────┘             │
         │                           │ Unix socket                    │
         │                           ▼                                │
         │               ┌──────────────────────┐                    │
         │               │  Docker Daemon        │                    │
         │               │  (host socket)        │                    │
         │               │  /var/run/docker.sock │                    │
         │               └──────────────────────┘                    │
         │                                                            │
         │ openDirectConnection()                                      │
         └────────────────────────────────────────────────────────────┘
                      ▲
                      │ writes Y.Map("ai-suggestions")
              ┌───────┴───────────┐
              │  packages/ai-peer │
              │  (AI as Y.js peer)│
              └───────────────────┘
```

---

## Component Boundaries

### New Components (Milestone v1.1)

| Component | File | Responsibility | Depends On |
|-----------|------|---------------|------------|
| SandboxManager | `apps/server/src/sandbox/manager.ts` | Container create/start/stop/destroy via dockerode. Enforces resource limits at creation time. | dockerode, constants.ts |
| CodeExecutor | `apps/server/src/sandbox/executor.ts` | `writeFiles()` via putArchive+tar-stream. `executeWithTimeout()` via container.exec with 30s AbortController. Streams stdout/stderr back as async iterator. | SandboxManager, tar-stream |
| ContainerPool | `apps/server/src/sandbox/pool.ts` | Pre-warm N containers per language image. Lease/release containers. Idle timer per container (15 min). Refill pool after release. | SandboxManager |
| Socket Server | `apps/server/src/socket/server.ts` | Full Express + Socket.io server replacing the stub. Owns all socket event handlers. Bridges pool+executor to socket rooms. | ContainerPool, CodeExecutor, socket-events.ts |
| Terminal Component | `apps/web/src/components/terminal/Terminal.tsx` | xterm.js (client-only, dynamic import). Handles `terminal:output` events. Emits `terminal:input`. Manages fit+resize. | @xterm/xterm, Socket.io client |
| Run Button | `apps/web/src/components/terminal/RunButton.tsx` | Language detection from active file path. Triggers sandbox:run with files payload. Displays sandbox:status. | socket-events.ts, Terminal |

### Modified Components (Milestone v1.1)

| Component | File | Change |
|-----------|------|--------|
| Express stub | `apps/server/src/express.ts` | Replaced entirely by `socket/server.ts`. The stub `createServer().listen(3002)` is deleted; socket/server.ts owns port 3002. |
| Sandbox Node Dockerfile | `packages/sandbox-images/node/Dockerfile` | Add global installs: `typescript`, `tsx`, `nodemon`. Add non-root `node` user (already present in skeleton). |
| Sandbox Python Dockerfile | `packages/sandbox-images/python/Dockerfile` | Add pip installs: `ipython`, `black`, `ruff`, `numpy`, `requests`. Confirm `appuser` non-root setup (already present). |
| Root package.json | `/package.json` | Add `build:sandbox-images` script that runs `docker build` for both images. |

### Unchanged Components

| Component | Why Untouched |
|-----------|--------------|
| `apps/server/src/hocuspocus.ts` | Port 3001 is exclusively Hocuspocus. This milestone only builds port 3002. |
| `packages/shared/src/` | Contracts already define `ServerToClientEvents`, `ClientToServerEvents`, `SANDBOX` limits. Minor additions possible (see below). |
| `packages/ai-peer/` | AI peer connects to Hocuspocus (3001), not Socket.io (3002). Unaffected by sandbox work. |

---

## Socket Event Gap Analysis

The existing `socket-events.ts` defines a minimal set. The full sandbox pipeline requires additional events. These must be added to `packages/shared/src/socket-events.ts` before implementation:

| Event | Direction | Payload | Currently Defined |
|-------|-----------|---------|------------------|
| `terminal:output` | Server→Client | `string` | Yes |
| `terminal:input` | Client→Server | `string` | Yes |
| `sandbox:status` | Server→Client | `(projectId: string, status: SandboxStatus)` | Yes (SandboxStatus type exists) |
| `ai:status` | Server→Client | `'thinking' \| 'streaming' \| 'done' \| 'error'` | Yes |
| `ai:suggest` | Client→Server | `(projectId: string, context: string)` | Yes |
| `sandbox:run` | Client→Server | `{ projectId: string, files: Record<string, string>, entrypoint: string, language: 'node' \| 'python' }` | **Missing — add to shared** |
| `sandbox:stop` | Client→Server | `{ projectId: string }` | **Missing — add to shared** |
| `sandbox:error` | Server→Client | `{ projectId: string, message: string }` | **Missing — add to shared** |
| `terminal:resize` | Client→Server | `{ cols: number, rows: number }` | **Missing — add to shared** |

The three missing server→client events (`sandbox:run`, `sandbox:stop`, `terminal:resize`) must be added to `ClientToServerEvents` and `sandbox:error` to `ServerToClientEvents` before socket/server.ts is implemented.

---

## Data Flow: "User Clicks Run" to "Output in xterm.js"

```
1. User clicks RunButton
   RunButton reads active filename from Monaco/Y.Doc file tree
   Language detection: .js/.ts/.mjs → 'node' | .py → 'python'
   Reads file contents from Y.Map("files") Y.Text values
       ↓
2. socket.emit('sandbox:run', { projectId, files, entrypoint, language })
   (Socket.io client, port 3002)
       ↓
3. socket/server.ts receives 'sandbox:run'
   socket.join(`project:${projectId}`)  ← puts socket in project room
   Emits 'sandbox:status' → 'creating' to project room
       ↓
4. ContainerPool.acquire(language)
   If pool has idle container: return it immediately (pre-warmed, ~0ms)
   If pool is empty: SandboxManager.create(language) → dockerode.createContainer()
     HostConfig: { Memory: 256MB, NanoCpus: 0.5e9, PidsLimit: 100,
                   NetworkMode: 'none' }  ← no network for sandbox containers
   ContainerPool marks container as 'leased' with projectId
   Emits 'sandbox:status' → 'running'
       ↓
5. CodeExecutor.writeFiles(container, files)
   For each file in files map:
     tar-stream pack.entry({ name: filepath }, content)
   pack.finalize() → Buffer.concat(chunks)
   container.putArchive(buffer, { path: '/app' })
       ↓
6. CodeExecutor.executeWithTimeout(container, entrypoint, language)
   AbortController with setTimeout(30_000) → calls controller.abort()
   container.exec({
     Cmd: ['node', entrypoint],      // or ['python3', entrypoint]
     AttachStdout: true, AttachStderr: true,
     Tty: false                       // non-PTY for run output
   })
   exec.start({ hijack: true })
   docker.modem.demuxStream(stream, stdoutPassThrough, stderrPassThrough)
       ↓
7. Stream listeners:
   stdoutPassThrough.on('data', chunk => {
     io.to(`project:${projectId}`).emit('terminal:output', chunk.toString())
   })
   stderrPassThrough.on('data', chunk => {
     io.to(`project:${projectId}`).emit('terminal:output', chunk.toString())
   })
   AbortSignal fires at 30s: exec stream destroyed, emit 'sandbox:error'
       ↓
8. Socket.io server emits 'terminal:output' (chunk) to project room
   All sockets in room project:${projectId} receive the event
       ↓
9. Terminal.tsx receives 'terminal:output'
   terminal.write(data)   ← xterm.js renders output
       ↓
10. Execution ends (process exit or timeout)
    CodeExecutor resolves/rejects
    ContainerPool.release(container)  ← resets idle timer, returns to pool
    Emits 'sandbox:status' → 'idle'
```

### Bidirectional Terminal (Persistent Bash Session)

The Run flow above handles one-shot code execution. For a persistent interactive bash session (the "terminal" mode), the flow differs at step 6:

```
6b. container.exec({ Cmd: ['/bin/bash'], AttachStdin: true,
                     AttachStdout: true, AttachStderr: true, Tty: true })
    exec.start({ hijack: true, stdin: true })
    Store stream reference: sessionStreams.set(projectId, stream)

    Client 'terminal:input' event:
      stream.write(data)   ← keystroke into bash stdin

    stream.on('data', chunk =>
      io.to(`project:${projectId}`).emit('terminal:output', chunk.toString())

    Client 'terminal:resize' event:
      exec.resize({ h: rows, w: cols })
```

The key difference: TTY mode (`Tty: true`) is used for interactive sessions; non-TTY mode (`Tty: false` + `modem.demuxStream`) is used for one-shot code execution where clean stdout/stderr separation matters.

---

## Container Pool ↔ Socket.io Room Mapping

### The Mapping Rule

**One container lease per `projectId`.** A project room in Socket.io (`project:${projectId}`) maps to exactly one leased container. Multiple sockets (multiple collaborating users) can be in the same project room and share the same terminal output — they are watching the same container's stdout.

```
Socket.io Room: "project:abc123"      Container Lease: containerPool.get("abc123")
  ├── socket-user-1                   └── Container ID: "c7f3a..."
  ├── socket-user-2                       Image: itecify/node-sandbox
  └── socket-user-3                       Status: 'leased'
      All receive terminal:output         IdleTimer: cleared (active)
```

### Pool State Machine

```
Container Lifecycle in Pool:

[AVAILABLE] ──acquire(projectId)──> [LEASED]
     ↑                                  │
     │                                  │ release(projectId) or
     │                                  │ socket disconnect (all users left room)
     └──────────── return to pool ──────┘
                   reset idle timer

[AVAILABLE] ──idleTimeout (15min)──> [DESTROYING]
[DESTROYING] ──manager.destroy()──> [REMOVED]
     ↑
     └── pool.refill() spawns replacement container
```

### Pool Implementation Contract

```typescript
// apps/server/src/sandbox/pool.ts

interface PooledContainer {
  id: string              // dockerode container id
  language: 'node' | 'python'
  status: 'available' | 'leased'
  projectId: string | null
  idleTimer: NodeJS.Timeout | null
}

class ContainerPool {
  async acquire(language: string, projectId: string): Promise<PooledContainer>
  async release(projectId: string): Promise<void>
  async initialize(): Promise<void>     // pre-warm on server start
  async drain(): Promise<void>          // graceful shutdown
}
```

### Idle Timeout Trigger

The idle timer starts when a container is released back to the pool (not when execution finishes — a released container is still "available" and should serve future runs). The 15-minute timer resets each time the container is re-leased. When the timer fires, the container is destroyed and the pool refills to minimum size.

```typescript
// On release:
container.idleTimer = setTimeout(() => {
  pool.destroyAndRefill(container)
}, SANDBOX.IDLE_TIMEOUT_MS)  // 15 * 60 * 1000

// On re-acquire:
if (container.idleTimer) clearTimeout(container.idleTimer)
```

---

## Docker Socket Security

### How Node.js Accesses the Docker Daemon

dockerode connects to Docker via the Unix socket `/var/run/docker.sock`. During development, the Express server runs natively on the host (not in a container), so the socket is accessible at its default path with no extra configuration:

```typescript
// apps/server/src/sandbox/manager.ts
import Docker from 'dockerode'
const docker = new Docker({ socketPath: '/var/run/docker.sock' })
```

### Critical Security Boundary

**The Docker socket must NEVER be mounted into sandbox containers.** The socket grants Docker daemon control — a container with socket access can escape its own isolation and manage the host. The correct setup:

```
apps/server process (host) → /var/run/docker.sock → Docker daemon
    ↓ creates
sandbox container (no socket mount, no network, non-root user)
```

In docker-compose (dev), the server service mounts the socket so the server process can talk to Docker:

```yaml
# docker-compose.yml addition when server is containerized
services:
  server:
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock
    # Only the server process gets the socket — not sandbox containers
```

During development (server runs natively via `tsx watch`), no mount is needed — the socket is natively accessible.

### Sandbox Container Isolation Flags

Apply these when creating sandbox containers in `manager.ts`:

```typescript
const container = await docker.createContainer({
  Image: `itecify/${language}-sandbox`,
  WorkingDir: '/app',
  HostConfig: {
    Memory: 256 * 1024 * 1024,    // 256MB
    NanoCpus: 0.5 * 1e9,          // 0.5 CPU
    PidsLimit: 100,
    NetworkMode: 'none',          // no network — critical for isolation
    ReadonlyRootfs: false,        // /app must be writable for putArchive
    SecurityOpt: ['no-new-privileges'],
    CapDrop: ['ALL'],             // drop all Linux capabilities
  },
  User: 'node',                   // non-root (uid 1000, built into node image)
})
```

`NetworkMode: 'none'` is the most important isolation flag — sandbox containers have no outbound network access. This prevents code from exfiltrating data or contacting external services.

---

## Build Order

The dependency graph mandates this implementation sequence:

### Level 0 — Images (no application dependencies)

```
packages/sandbox-images/node/Dockerfile     ← add tsx + typescript + nodemon
packages/sandbox-images/python/Dockerfile   ← add ipython + black + ruff + numpy
```

Build: `docker build -t itecify/node-sandbox packages/sandbox-images/node/`
Build: `docker build -t itecify/python-sandbox packages/sandbox-images/python/`

**Must complete before any ContainerPool initialization runs.** If images are missing, pool.initialize() fails on startup.

### Level 1 — Shared Contract Updates (before server code)

```
packages/shared/src/socket-events.ts  ← add sandbox:run, sandbox:stop,
                                         sandbox:error, terminal:resize to types
```

This is a contract change that both server and frontend consume. Update it before writing either side.

### Level 2 — Server: Core Sandbox (each independent within this level)

```
apps/server/src/sandbox/manager.ts    ← dockerode create/start/stop/destroy
apps/server/src/sandbox/executor.ts   ← writeFiles + executeWithTimeout
```

These two are mutually independent at implementation time. `executor.ts` calls `manager.ts` types but not its runtime — both can be written in parallel. Unit-testable in isolation with a running Docker daemon.

### Level 3 — Server: Container Pool (depends on Level 2)

```
apps/server/src/sandbox/pool.ts       ← pre-warm, acquire, release, idle timer
```

Pool wraps SandboxManager. Cannot be written until manager.ts API is stable.

### Level 4 — Server: Socket Server (depends on Level 3 + Level 1)

```
apps/server/src/socket/server.ts      ← replaces express.ts stub
                                         wires Socket.io events to pool+executor
```

This is the integration point. It imports ContainerPool, CodeExecutor, and all socket event names from shared. Write last among server components.

### Level 5 — Frontend: Terminal Components (depends on Level 1 + Level 4 running)

```
apps/web/src/components/terminal/Terminal.tsx    ← xterm.js client
apps/web/src/components/terminal/RunButton.tsx   ← language detect + trigger
```

Both require the socket event types from shared (Level 1) and can be developed against a running socket server (Level 4). Terminal.tsx and RunButton.tsx are independent of each other within this level.

### Level 6 — Standalone Test Page (depends on Level 5)

```
apps/web/src/app/sandbox-test/page.tsx    ← end-to-end validation without auth
```

### Dependency Graph Summary

```
Level 0: sandbox-images (node + python)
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
Level 6: sandbox-test page
```

---

## Component Integration Points

### SandboxManager ↔ CodeExecutor

```
manager.ts exports:
  create(language: 'node' | 'python'): Promise<Container>
  start(container: Container): Promise<void>
  destroy(container: Container): Promise<void>

executor.ts imports Container from dockerode, receives container from pool
executor.ts calls:
  container.putArchive(tarBuffer, { path: '/app' })
  container.exec({ ... })
  exec.start({ ... })
  docker.modem.demuxStream(stream, stdout, stderr)
```

### ContainerPool ↔ socket/server.ts

```
pool.ts exports:
  acquire(language, projectId): Promise<PooledContainer>
  release(projectId): Promise<void>
  initialize(): Promise<void>   ← called once at server startup

socket/server.ts:
  on 'sandbox:run': pool.acquire → executor.writeFiles → executor.execute
  on 'sandbox:stop': pool.release → emit sandbox:status 'stopped'
  on 'disconnect': if (isLastSocketInRoom) pool.release(projectId)
```

### Socket Room ↔ Container Lease

The room name and the pool key are the same string: `projectId`. This is the central invariant.

```typescript
// socket/server.ts — canonical pattern

socket.on('sandbox:run', async ({ projectId, files, entrypoint, language }) => {
  socket.join(`project:${projectId}`)
  const container = await pool.acquire(language, projectId)
  io.to(`project:${projectId}`).emit('sandbox:status', projectId, 'creating')
  await executor.writeFiles(container, files)
  const stream = await executor.executeWithTimeout(container, entrypoint)
  stream.stdout.on('data', (chunk: Buffer) => {
    io.to(`project:${projectId}`).emit('terminal:output', chunk.toString())
  })
  stream.stderr.on('data', (chunk: Buffer) => {
    io.to(`project:${projectId}`).emit('terminal:output', chunk.toString())
  })
  stream.on('end', async () => {
    await pool.release(projectId)
    io.to(`project:${projectId}`).emit('sandbox:status', projectId, 'idle')
  })
})
```

### Terminal.tsx ↔ Socket.io

```typescript
// apps/web/src/components/terminal/Terminal.tsx
// Must be 'use client' + dynamically imported with ssr: false

useEffect(() => {
  const term = new Terminal({ theme: VS_DARK_THEME })
  const fitAddon = new FitAddon()
  term.loadAddon(fitAddon)
  term.open(containerRef.current)
  fitAddon.fit()

  socket.on('terminal:output', (data: string) => term.write(data))
  term.onData((data) => socket.emit('terminal:input', data))

  const observer = new ResizeObserver(() => {
    fitAddon.fit()
    socket.emit('terminal:resize', { cols: term.cols, rows: term.rows })
  })
  observer.observe(containerRef.current)

  return () => { term.dispose(); observer.disconnect() }
}, [])
```

The Terminal instance must survive show/hide cycles. Accomplish this by keeping the parent element in the DOM and toggling CSS visibility rather than unmounting the component. Unmounting calls `term.dispose()` which destroys the xterm.js state.

---

## Recommended Project Structure (Updated for v1.1)

```
apps/server/src/
├── express.ts          ← DELETE this stub
├── hocuspocus.ts       ← UNTOUCHED
├── socket/
│   └── server.ts       ← NEW: full Express + Socket.io (replaces express.ts)
└── sandbox/
    ├── manager.ts      ← NEW: dockerode container lifecycle
    ├── executor.ts     ← NEW: writeFiles + executeWithTimeout
    └── pool.ts         ← NEW: pre-warm + acquire/release + idle timer

apps/web/src/
├── app/
│   └── sandbox-test/
│       └── page.tsx    ← NEW: standalone test page
├── components/
│   └── terminal/
│       ├── Terminal.tsx  ← NEW: xterm.js (client-only)
│       └── RunButton.tsx ← NEW: language detect + sandbox:run trigger
└── lib/
    └── socket-client.ts  ← NEW: singleton Socket.io client for port 3002

packages/sandbox-images/
├── node/Dockerfile      ← MODIFIED: add tsx + typescript + nodemon
└── python/Dockerfile    ← MODIFIED: add ipython + black + ruff + numpy

packages/shared/src/
└── socket-events.ts     ← MODIFIED: add 4 missing event types
```

---

## Architectural Patterns

### Pattern 1: Two-Port WebSocket Separation (UNCHANGED — Critical Constraint)

Port 3001 is exclusively Hocuspocus. Port 3002 is Express + Socket.io. The sandbox work lives entirely on port 3002. The Hocuspocus stub (`hocuspocus.ts`) must not be modified.

**Why they cannot share a port:** Socket.io intercepts the HTTP upgrade event with Engine.IO framing. A y-websocket client connecting to a Socket.io server fails handshake because the client sends raw binary Y.js protocol bytes, not Engine.IO handshake text. There is no production-safe mux layer for this.

### Pattern 2: Non-PTY for One-Shot Execution, PTY for Interactive Shell

For `sandbox:run` (code execution), use `Tty: false` with `modem.demuxStream()` to separate stdout and stderr. For interactive bash (`terminal:input`/`terminal:output` loops), use `Tty: true` without demux. Mixing these causes garbled output.

```typescript
// One-shot: Tty false, demux stdout/stderr separately
container.exec({ Cmd, AttachStdout: true, AttachStderr: true, Tty: false })
exec.start({ hijack: true })
docker.modem.demuxStream(stream, stdoutStream, stderrStream)

// Interactive: Tty true, single stream, no demux
container.exec({ Cmd: ['/bin/bash'], AttachStdin: true,
                 AttachStdout: true, AttachStderr: true, Tty: true })
exec.start({ hijack: true, stdin: true })
stream.on('data', chunk => emit('terminal:output', chunk.toString()))
socket.on('terminal:input', data => stream.write(data))
```

### Pattern 3: Shared TypeScript Contracts as Coordination Mechanism

All cross-boundary values (event names, payload types, sandbox limits) live in `packages/shared/src/`. The socket server and the Terminal/RunButton components both import from `@itecify/shared`. An event name mismatch is a compile error, not a silent runtime failure.

### Pattern 4: PTY-Attached Docker Container per Project Session

One leased container per `projectId`. Multiple collaborating users share the same container output via Socket.io room broadcast. A user joining a project room with an active container immediately starts receiving output.

### Pattern 5: xterm.js as Client-Only Component

xterm.js accesses `window` and `document` during initialization. It cannot render server-side. Use the two-level dynamic import pattern:

```typescript
// Level 1: parent (can be a Server Component or Client Component)
const Terminal = dynamic(
  async () => (await import('@/components/terminal/Terminal')).Terminal,
  { ssr: false }
)

// Level 2: Terminal.tsx itself is 'use client' and initializes xterm in useEffect
```

The `Terminal` instance must be kept alive across show/hide cycles (toggle CSS `display:none`, never unmount). Disposal destroys the internal buffer and active socket listeners.

---

## Anti-Patterns

### Anti-Pattern 1: Mixing Socket.io and Hocuspocus on the Same Port

Never mount Hocuspocus's `handleConnection()` inside the Socket.io Express server. Socket.io intercepts all WebSocket upgrades. The y-websocket client will fail handshake. The two-port split is the only correct solution for this stack.

### Anti-Pattern 2: Mounting Docker Socket into Sandbox Containers

Mounting `/var/run/docker.sock` into a user code container grants full Docker daemon control, enabling container escape to the host. The socket is mounted only into the server process container (if server runs containerized), never into sandbox execution containers.

### Anti-Pattern 3: Using PTY for One-Shot Code Execution

When `Tty: true` is set for a non-interactive exec, Docker mixes stdout and stderr into a single stream and adds terminal control sequences. This makes the output unparseable for error detection. Use `Tty: false` + `modem.demuxStream()` for `sandbox:run`.

### Anti-Pattern 4: Constructing xterm.js Outside useEffect

xterm.js `new Terminal()` calls `document.createElement`. Calling it at module scope or during render (outside `useEffect`) throws in Next.js even with `'use client'`, because the component may be invoked during hydration before `document` is available. Always construct inside `useEffect`.

### Anti-Pattern 5: One Container per Socket Connection

Creating a container per socket (not per project) means multiple collaborators spawn redundant containers for the same project, output is not shared, and pool exhaustion happens faster. The correct unit is `projectId`, not `socketId`.

### Anti-Pattern 6: Importing apps/server Directly from apps/web

Never import from `apps/server` in Next.js components or API routes. apps/server has Node.js-only dependencies (dockerode, ws) incompatible with Next.js edge runtime and browser bundlers. Cross-app communication goes exclusively over HTTP/WebSocket.

---

## Scalability Considerations

| Concern | Dev (1-10 sessions) | Staging (10-100 sessions) |
|---------|--------------------|-----------------------|
| Container cold start | Pre-warm 2/language on startup | Increase `SANDBOX_POOL_SIZE`, pre-pull images |
| Pool exhaustion | Queue requests (simple) | Horizontal scaling + Redis adapter |
| Idle containers | 15-min timer, pool minimum = 2 | Tune `SANDBOX_POOL_SIZE` down to match usage |
| Terminal output backpressure | Socket.io handles buffering | Add stream highWaterMark + backpressure signal |
| Docker socket access | Native host socket | Socket proxy (docker-socket-proxy) for ACL |

---

## Integration Points

### External Services

| Service | Integration Pattern | Notes |
|---------|---------------------|-------|
| Docker daemon | dockerode via Unix socket `/var/run/docker.sock` | Mount socket into server container in docker-compose; never expose externally; never mount into sandbox containers |
| tar-stream | In-process buffer construction | Used by executor.writeFiles to build tar archives for putArchive |

### Internal Boundaries (Updated)

| Boundary | Communication | Notes |
|----------|---------------|-------|
| apps/web ↔ Port 3001 | y-websocket binary WebSocket | Unchanged; y-monaco binding manages lifecycle |
| apps/web ↔ Port 3002 | Socket.io (WebSocket + Engine.IO) | terminal:input/output, sandbox:run/stop/status/error |
| socket/server.ts ↔ ContainerPool | In-process function call | Synchronous acquire/release within same Node process |
| ContainerPool ↔ SandboxManager | In-process function call | Pool calls manager.create/destroy |
| SandboxManager ↔ Docker daemon | dockerode → Unix socket | Binary protocol; no network hop in dev |
| CodeExecutor ↔ Container | dockerode exec + putArchive | Streaming: exec output piped through PassThrough to socket emitter |
| apps/server ↔ ai-peer | In-process (openDirectConnection) | Unchanged; ai-peer touches port 3001, not 3002 |

---

## Sources

- [dockerode README — exec, attach, demuxStream patterns](https://github.com/apocas/dockerode/blob/master/README.md) — HIGH confidence
- [dockerode GitHub — write to container stdin issue](https://github.com/apocas/dockerode/issues/319) — HIGH confidence
- [tar-stream npm — packing files for putArchive](https://www.npmjs.com/package/tar-stream) — HIGH confidence
- [xterm.js + dockerode + Socket.io reference implementation](https://github.com/mkjiau/xtermjs-dockerode-expressjs-socket) — MEDIUM confidence
- [xterm.js in Next.js App Router — working dynamic import pattern](https://github.com/vercel/next.js/discussions/56241) — HIGH confidence
- [node-docker-pool — idleTimeoutMillis pattern](https://github.com/activeprospect/node-docker-pool) — MEDIUM confidence (pool design reference)
- [Socket.IO rooms documentation](https://socket.io/docs/v4/rooms/) — HIGH confidence
- [Docker socket security — never mount into user containers](https://dev.to/piyushbagani15/understanding-varrundockersock-the-key-to-dockers-inner-workings-nm7) — HIGH confidence
- [Docker socket proxy for ACL](https://github.com/sjawhar/docker-socket-proxy) — MEDIUM confidence (scaling reference)
- [Efficient PTY + Socket.io for multiple users](https://medium.com/@deysouvik700/efficient-and-scalable-usage-of-node-js-pty-with-socket-io-for-multiple-users-402851075c4a) — MEDIUM confidence

---
*Architecture research for: iTECify sandbox execution engine — Milestone v1.1*
*Researched: 2026-03-28*
