# Technology Stack

**Project:** iTECify — Docker Sandbox Execution Engine (Milestone v1.1)
**Researched:** 2026-03-28
**Confidence:** HIGH (all versions verified against npm registry; architecture cross-checked against existing socket-events.ts and constants.ts contracts)

---

## Critical Version Compatibility Warning

The Y.js ecosystem is in active flux. Two packages (`y-websocket`, `@hocuspocus/server`) have release candidates that require `@y/y` (the future rebranded yjs package) rather than `yjs@13`. The stable production approach is to **pin yjs@13.6.x** and use only the stable (non-RC) releases of all Y.js adjacent packages.

**New for Milestone v1.1:** tar-stream v3 uses `streamx` instead of Node.js native `readable-stream`. This makes it **incompatible** with dockerode's `putArchive`, which expects a standard Node.js Readable stream. Use `tar-stream@^2.2.0` or use the `tar-fs` package that dockerode already bundles as a transitive dependency. See the tar section below.

---

## Recommended Stack

### Core Framework

| Technology | Pinned Version | Purpose | Why |
|------------|---------------|---------|-----|
| Next.js | `16.2.1` | Frontend framework | Already installed; App Router, RSC |
| TypeScript | `^5.x` (web), `^6.0.2` (server) | Type safety | Server uses TS 6 (already installed) |
| React | `19.2.4` | UI runtime | Already installed at this version |
| Express | `^5.2.1` | HTTP layer for port 3002 | Express 5 is now stable (released Dec 2024); existing stub uses bare `http.createServer`, replace entirely |
| socket.io | `^4.8.3` | Real-time event bus (port 3002) | Latest stable; ships own TS types; needed for terminal streaming and sandbox events |

### Sandbox Execution — Server (`apps/server`)

| Library | Version | Purpose | Why |
|---------|---------|---------|-----|
| `dockerode` | `^4.0.10` | Docker API client | Manages container lifecycle (create/start/exec/destroy); wraps Docker Remote API; used exclusively on port 3002 server |
| `@types/dockerode` | `^4.0.1` | TypeScript types for dockerode | Latest stable; must match major version with dockerode; 4.0.1 is current |
| `tar-stream` | `^2.2.0` | Build tar archives in-memory | Used to call `container.putArchive()` — syncs editor files into running container; **must use v2, not v3** (v3 uses streamx, incompatible with dockerode's expected Node.js Readable) |
| `@types/tar-stream` | `^2.x` | TypeScript types for tar-stream | Note: the npm `@types/tar-stream@3.1.4` is published but still covers the v2 API surface adequately; pin `2.x` for type alignment |
| `cors` | `^2.8.5` | CORS middleware for Express | Allow web frontend (port 3000) to reach Express (port 3002) during dev |
| `@types/cors` | `^2.8.19` | Types for cors | — |

> **tar-stream v2 vs v3 rationale:** dockerode's `container.putArchive(stream, opts)` calls Node.js stream internals. tar-stream v3 switched to the `streamx` library (from `readable-stream`), which implements a compatible but distinct stream interface. Community issue trackers confirm unexpected EOF errors when piping streamx streams into dockerode. tar-stream v2.x uses `readable-stream@^3` which is Node.js Streams2 compatible and works reliably with `putArchive`. dockerode 4.x also bundles `tar-fs@^2.1.4` as a transitive dep — you can use that for directory-to-container sync if preferred (see pattern section).

### Terminal UI — Frontend (`apps/web`)

| Library | Version | Purpose | Why |
|---------|---------|---------|-----|
| `@xterm/xterm` | `^6.0.0` | Terminal emulator in browser | Official scoped package; v6 is current stable (v5 has beta tag `6.1.0-beta`); use `^6.0.0` for stable |
| `@xterm/addon-fit` | `^0.11.0` | Resize terminal to container div | Required companion; must match xterm major; `^0.11.0` is latest stable |
| `@xterm/addon-web-links` | `^0.12.0` | Clickable URLs in terminal output | `^0.12.0` is latest stable; expected in any coding tool terminal |

> **xterm v6 breaking changes:** Canvas addon removed (use DOM renderer or WebGL). The viewport/scrollbar internals changed significantly. The old unscoped `xterm` npm package is deprecated — `@xterm/xterm` is the official successor. Import as `@xterm/xterm`, never `xterm`. The `Terminal` constructor API is unchanged so migration from v5 is low-friction.

### Socket.io Server Integration

| Library | Version | Purpose | Why |
|---------|---------|---------|-----|
| `socket.io` | `^4.8.3` | Server-side Socket.io | Ships built-in TypeScript event generics — use `ServerToClientEvents` / `ClientToServerEvents` from `packages/shared/src/socket-events.ts` directly |
| `socket.io-client` | `^4.8.3` | Client-side Socket.io (in `apps/web`) | Must match server major version; use typed `io<ServerToClientEvents, ClientToServerEvents>()` constructor |

> **No `@types/socket.io` needed.** Socket.io v3+ ships its own declarations. Installing the old `@types/socket.io` package will cause type conflicts.

### Supporting Libraries

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `tsx` | `^4.21.0` | ESM TypeScript runner for dev | Already in server dev workflow; used for `tsx watch src/express.ts` |
| `@types/node` | `^25.5.0` | Node.js built-in types | Already installed; needed for `AbortController`, streams, `process` |
| `concurrently` | `^9.x` | Run multiple dev processes | Root dev script to fan out hocuspocus + express simultaneously |

---

## What NOT to Add

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| `tar-stream@^3.x` | Uses `streamx`, not Node.js native streams; dockerode `putArchive` will produce unexpected EOF errors | `tar-stream@^2.2.0` |
| `archiver` | Overkill; adds compression complexity not needed for in-memory file sync | `tar-stream@^2.2.0` with `pack.entry()` |
| `node-tar` | v1.0.0 is a stub package; the real one is `tar` but adds unnecessary filesystem coupling | `tar-stream@^2.2.0` (in-memory) or `tar-fs` (filesystem) |
| `dockerode-socket-proxy` | Dev-only tool; introduces proxy complexity for no gain in dev sandbox context | Mount `/var/run/docker.sock` directly in dev; use TLS for prod |
| `@types/socket.io` | Deprecated; socket.io v3+ ships own declarations; causes type conflicts | Remove if present |
| `express@^4.x` (downgrade) | The existing stub has no dependencies on v4 behavior; Express 5.2.1 is stable — no reason to add technical debt | Keep or upgrade to `^5.2.1` |
| `socket.io-redis` / `socket.io-adapter` | Single-process dev server; no clustering needed | Not needed until horizontal scaling |
| `dockerode@^3.x` | v3 is unmaintained; v4 adds gRPC support and fixes critical stream issues | `dockerode@^4.0.10` |
| `xterm` (unscoped) | Deprecated, no updates since 2023 | `@xterm/xterm@^6.0.0` |
| `ws` directly | Socket.io already wraps ws; adding ws as a dep duplicates primitives | Socket.io handles WebSocket upgrade |

---

## Installation Commands

### `apps/server` — Add sandbox execution stack

```bash
# Runtime deps
npm install express@^5.2.1 socket.io@^4.8.3 dockerode@^4.0.10 tar-stream@^2.2.0 cors@^2.8.5

# Types (devDeps)
npm install -D @types/express@^5.0.6 @types/dockerode@^4.0.1 @types/tar-stream@^3.1.4 @types/cors@^2.8.19
```

> Note: `@types/tar-stream@^3.1.4` is the latest published types package despite the version number suggesting v3 — it covers the tar-stream v2 pack/extract API and works with `tar-stream@^2.2.0`.

### `apps/web` — Add terminal UI

```bash
npm install @xterm/xterm@^6.0.0 @xterm/addon-fit@^0.11.0 @xterm/addon-web-links@^0.12.0 socket.io-client@^4.8.3
```

### No changes needed

- `packages/shared` — `socket-events.ts` and `constants.ts` already define the full event surface; no new packages needed
- `packages/sandbox-images` — Dockerfile changes only (no npm packages)
- Root `package.json` — No changes (workspaces already configured)

---

## Integration Points with Existing Stub

### Replacing the Express stub (`apps/server/src/express.ts`)

The current stub is a bare `http.createServer()` with no middleware. Replace entirely with:

```typescript
import express from 'express'
import { createServer } from 'http'
import { Server } from 'socket.io'
import cors from 'cors'
import type { ServerToClientEvents, ClientToServerEvents } from '@itecify/shared'

const app = express()
const httpServer = createServer(app)
const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  cors: { origin: `http://localhost:3000` }
})

app.use(cors({ origin: 'http://localhost:3000' }))
app.use(express.json())
```

The typed `Server<ClientToServerEvents, ServerToClientEvents>` generic wires directly to the existing `socket-events.ts` contracts — no new types needed.

### Container resource constants from `constants.ts`

The existing `SANDBOX` constants map directly to dockerode's `HostConfig`:

```typescript
import { SANDBOX } from '@itecify/shared'

const hostConfig = {
  Memory: 256 * 1024 * 1024,        // 256MB — matches SANDBOX.MEMORY_LIMIT
  NanoCpus: 500_000_000,             // 0.5 CPU — matches SANDBOX.CPU_LIMIT (NanoCpus = cpus × 1e9)
  PidsLimit: SANDBOX.PID_LIMIT,      // 100
  NetworkMode: 'none',               // no outbound network in sandbox
  AutoRemove: false,                  // pool manages lifecycle
}
```

`SANDBOX.MEMORY_LIMIT` is `'256m'` (string for Docker CLI). dockerode expects bytes as a number: `256 * 1024 * 1024`. Do not pass the string directly.

### putArchive file sync pattern

```typescript
import tar from 'tar-stream'  // v2 API

async function writeFiles(container: Docker.Container, files: Map<string, string>) {
  const pack = tar.pack()
  for (const [name, content] of files) {
    const buf = Buffer.from(content, 'utf-8')
    pack.entry({ name, size: buf.length }, buf)
  }
  pack.finalize()
  await container.putArchive(pack, { path: '/app' })
}
```

`pack.entry()` must receive `size` in the header when passing a Buffer — omitting it causes the unexpected EOF error seen in dockerode issue #535. Always compute `buf.length` before calling `entry()`.

### AbortController exec timeout

Node.js 22 has `AbortController` built-in (no polyfill). Use with `setTimeout`:

```typescript
const ac = new AbortController()
const timer = setTimeout(() => ac.abort(), SANDBOX.EXEC_TIMEOUT_MS)  // 30_000ms

try {
  const exec = await container.exec({ ... })
  const stream = await exec.start({ ... })
  // pipe stream, await drain
} finally {
  clearTimeout(timer)
}

if (ac.signal.aborted) {
  await container.kill()
}
```

There is no native `AbortSignal`-to-dockerode-stream binding. The pattern is: abort signal → kill container → stream closes. This is intentional since dockerode streams do not accept AbortSignal directly.

---

## Docker Socket Security

### Risk profile for this project

dockerode connects to Docker via `/var/run/docker.sock` by default. The socket is owned by root and grants full Docker API access — equivalent to root on the host. This is the standard dev sandbox pattern and acceptable for dev/self-hosted environments. It is **not acceptable** for multi-tenant cloud deployments.

### Mitigations for this milestone (dev/single-host)

1. The Express server (port 3002) is the only process that touches dockerode. Never expose the Docker socket to the frontend or to sandbox containers themselves.
2. Sandbox containers are created with `NetworkMode: 'none'` — no outbound network access from inside the sandbox.
3. Non-root users inside containers (`USER node` / `USER appuser`) are already configured in both Dockerfiles.
4. `PidsLimit: 100` prevents fork bombs.
5. `Memory: 256MB` + `NanoCpus: 500_000_000` prevents resource exhaustion.

### For future multi-tenant deployment

Use [docker-socket-proxy](https://github.com/Tecnativa/docker-socket-proxy) to restrict the API surface to only the endpoints the server needs (containers, exec — not images, networks, volumes). Do not expose the Docker socket to the internet under any circumstances.

---

## Sandbox Image Updates Required

Both existing Dockerfiles are minimal. The milestone requires dev tools to be installed:

### `packages/sandbox-images/node/Dockerfile`

Add globally: `typescript`, `tsx`, `nodemon`

```dockerfile
FROM node:22-slim
WORKDIR /app
RUN npm install -g typescript tsx nodemon
RUN chown -R node:node /app
USER node
CMD ["bash"]  # persistent bash for terminal session
```

### `packages/sandbox-images/python/Dockerfile`

Add via pip: `ipython`, `black`, `ruff`, `numpy`, `requests`

```dockerfile
FROM python:3.12-slim
WORKDIR /app
RUN pip install --no-cache-dir ipython black ruff numpy requests
RUN useradd -m -u 1000 appuser && chown -R appuser:appuser /app
USER appuser
CMD ["bash"]  # persistent bash for terminal session
```

**CMD change rationale:** Both images currently CMD to run a specific file (`node index.js` / `python3 -u main.py`). For container pooling with a persistent terminal, the container must run `bash` and accept exec commands dynamically. The run-button execution model uses `container.exec()` to run code, not the container CMD.

---

## Version Compatibility Matrix

| Package | Works With | Incompatible With | Notes |
|---------|------------|-------------------|-------|
| `dockerode@4.0.10` | Docker Engine 20.10+, Node.js 18+ | dockerode v3.x (unmaintained) | v4 adds gRPC; required for NanoCpus in HostConfig |
| `tar-stream@2.2.0` | `dockerode@4.x` putArchive | `tar-stream@3.x` (streamx) | v2 uses readable-stream, compatible with Node Streams2 |
| `@xterm/xterm@6.0.0` | React 19, Next.js App Router with SSR disabled | `xterm` (unscoped, deprecated) | Must disable SSR; see pattern below |
| `socket.io@4.8.3` | `express@5.2.1`, `socket.io-client@4.8.3` | `@types/socket.io` (conflict) | Ships own TS types via `socket.io` package |
| `express@5.2.1` | `socket.io@4.8.3`, `cors@2.8.5` | express v4 patterns with `req.param()` (removed) | Express 5 removes `req.param()`, `res.send(status)` numeric-only |

---

## Configuration Details

### xterm.js in Next.js (SSR Disabled)

xterm.js uses `document` and `window` directly. In Next.js App Router it must be loaded client-side only:

```tsx
// app/components/terminal.tsx
'use client'
import dynamic from 'next/dynamic'

const Terminal = dynamic(() => import('./terminal-inner'), { ssr: false })
export default Terminal
```

```tsx
// app/components/terminal-inner.tsx
'use client'
import { Terminal as XTerm } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import { WebLinksAddon } from '@xterm/addon-web-links'
import '@xterm/xterm/css/xterm.css'
```

The CSS import (`@xterm/xterm/css/xterm.css`) is required — without it the terminal renders as an unstyled block. In Next.js App Router this import works from a `'use client'` component.

### Socket.io typed client (web)

Match the shared contracts exactly:

```typescript
import { io } from 'socket.io-client'
import type { ServerToClientEvents, ClientToServerEvents } from '@itecify/shared'
import { PORTS } from '@itecify/shared'

const socket = io<ServerToClientEvents, ClientToServerEvents>(
  `http://localhost:${PORTS.EXPRESS}`
)
```

### Socket.io project rooms (server)

The `sandbox:status` event in `socket-events.ts` takes `projectId` as a parameter. Broadcast to project rooms so only members of a project receive sandbox updates:

```typescript
socket.on('terminal:input', (data) => {
  // write to container bash stdin
})

// broadcast sandbox status to all sockets in the project room
io.to(`project:${projectId}`).emit('sandbox:status', projectId, 'running')
```

---

## Alternatives Considered

| Category | Recommended | Alternative | Why Not |
|----------|-------------|-------------|---------|
| File sync | `tar-stream@^2.2.0` | `tar-stream@^3.x` | v3 uses streamx; breaks dockerode putArchive |
| File sync | `tar-stream@^2.2.0` | `archiver` | archiver adds gzip/zip complexity not needed here |
| File sync | `tar-stream@^2.2.0` | `tar-fs` (dockerode's bundled dep) | tar-fs works but is filesystem-first; in-memory strings from Y.js don't map naturally to filesystem paths; tar-stream pack API is cleaner |
| Terminal | `@xterm/xterm@^6.0.0` | `@xterm/xterm@^5.5.0` | v5 is superseded; v6 is the current stable release |
| HTTP server | `express@^5.2.1` | `express@^4.21.x` | Express 5 is now stable (not just RC); existing stub has zero Express-specific code; no migration cost |
| Container streams | Native `AbortController` + `container.kill()` | Timeout via `setTimeout` + `exec.inspect()` polling | kill is immediate; polling adds round-trips with no benefit |
| Docker access | `/var/run/docker.sock` (dev) | TCP socket with TLS | TLS required only for remote Docker daemon; local dev sock is standard and simpler |

---

## Sources

- [dockerode npm registry — v4.0.10 latest](https://www.npmjs.com/package/dockerode) (HIGH confidence — verified via `npm view`)
- [dockerode GitHub — README and issues](https://github.com/apocas/dockerode) — putArchive API, exec demuxStream (HIGH confidence)
- [dockerode issue #535 — putArchive unexpected EOF](https://github.com/apocas/dockerode/issues/535) — size header required in tar entry (HIGH confidence)
- [@xterm/xterm npm — v6.0.0 latest](https://www.npmjs.com/package/@xterm/xterm) (HIGH confidence — verified via `npm view`)
- [xterm.js v6 migration — xtermjs/xterm.js releases](https://github.com/xtermjs/xterm.js/releases) — canvas addon removed, viewport changes (MEDIUM confidence)
- [tar-stream npm — v3.1.8 latest, v2.2.0 stable](https://www.npmjs.com/package/tar-stream) — v3 deps: streamx; v2 deps: readable-stream (HIGH confidence — verified via `npm view`)
- [socket.io TypeScript docs](https://socket.io/docs/v4/typescript/) — typed generics for ServerToClientEvents/ClientToServerEvents (HIGH confidence)
- [Socket.io rooms docs](https://socket.io/docs/v4/rooms/) — `io.to(room).emit()` pattern (HIGH confidence)
- [Docker resource constraints docs](https://docs.docker.com/engine/containers/resource_constraints/) — NanoCpus = cpu_float × 1e9 (HIGH confidence)
- [OWASP Docker Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Docker_Security_Cheat_Sheet.html) — docker.sock risks and mitigations (HIGH confidence)
- [npm view commands — all versions verified 2026-03-28]: dockerode 4.0.10, @types/dockerode 4.0.1, @xterm/xterm 6.0.0, @xterm/addon-fit 0.11.0, @xterm/addon-web-links 0.12.0, tar-stream 3.1.8 (v2 stable: 2.2.0), socket.io 4.8.3, express 5.2.1, cors 2.8.5 (HIGH confidence)

---

## Prior Milestone Stack (Preserved — v1.0 Scaffold)

The following stack was validated in Phase 01 (monorepo scaffold) and is unchanged for this milestone:

| Technology | Pinned Version | Status |
|------------|---------------|--------|
| yjs | `^13.6.15` | Validated — pin across all workspaces |
| @hocuspocus/server | `^3.4.4` | Validated — do NOT use 4.0.0-rc.0 |
| @hocuspocus/extension-sqlite | `^3.4.4` | Validated |
| y-websocket | `^1.5.x` (client) | Validated — do NOT use 4.0.0-rc.1 |
| y-monaco | `^0.1.6` | Validated |
| @monaco-editor/react | `^4.6.0` | Validated — React 18 only |
| next-auth | `beta` (v5) | Validated — AUTH_* env prefix |
| @auth/prisma-adapter | `^1.x` | Validated — NOT @next-auth/prisma-adapter |
| prisma | `^6.x` | Validated |
| tailwindcss | `^3.4` | Validated — shadcn/ui requires v3 |

See prior STACK.md research for full rationale on these decisions.

---
*Stack research for: iTECify Docker sandbox execution engine (Milestone v1.1)*
*Researched: 2026-03-28*
