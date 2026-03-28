# Architecture Research

**Domain:** Real-time collaborative AI-powered coding sandbox
**Researched:** 2026-03-28
**Confidence:** HIGH

## Standard Architecture

### System Overview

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
│   WebSocket     │  │  ┌─────────────┐               │             │
│   + awareness)  │  │  │  Terminal   │               │             │
│                 │  │  │  Handler    │               │             │
│  ┌───────────┐  │  │  └──────┬──────┘               │             │
│  │ SQLite    │  │  │         │                       │             │
│  │ Y.Doc     │  │  │  ┌──────▼──────┐               │             │
│  │ persister │  │  │  │  dockerode  │               │             │
│  └───────────┘  │  │  └──────┬──────┘               │             │
│                 │  │         │ Unix socket            │             │
└────────┬────────┘  └─────────┼───────────────────────┘             │
         │                     ▼                                       │
         │           ┌──────────────────┐                             │
         │           │  Docker Daemon   │                             │
         │           │  (containers)    │                             │
         │           └──────────────────┘                             │
         │                                                            │
         │ openDirectConnection()                                      │
         └────────────────────────────────────────────────────────────┘
                      ▲
                      │ writes Y.Map("ai-suggestions")
              ┌───────┴───────────┐
              │  packages/ai-peer │
              │  (AI as Y.js peer)│
              │  Anthropic/Ollama │
              └───────────────────┘
                      │
                      │ REST/events
                      ▼
              Port 3002 (Socket.io)
              ai:suggestion event → frontend
```

```
┌──────────────────────────────────────────────────────────────────┐
│                     Persistence Layer                            │
│                                                                  │
│  ┌──────────────────────┐    ┌────────────────────────────────┐  │
│  │  SQLite (Hocuspocus) │    │  PostgreSQL (Port 5432)        │  │
│  │  Y.Doc binary state  │    │  Users, Projects, Sessions     │  │
│  │  per document        │    │  (Prisma ORM)                  │  │
│  └──────────────────────┘    └────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────────┘
```

### Component Responsibilities

| Component | Responsibility | Communicates With |
|-----------|---------------|-------------------|
| apps/web (Next.js 15) | UI shell, editor, terminal, AI panel, auth session | Port 3001 (WS), Port 3002 (WS + REST) |
| Monaco Editor + y-monaco | Code editing surface; binds Y.Text to Monaco model | Y.js (in-browser), Port 3001 |
| xterm.js | Terminal emulation in browser; streams keystrokes/output | Port 3002 (Socket.io) |
| AI Panel | Displays ai-suggestions from Y.Map; chat UI | Y.Doc (local, synced from 3001) |
| Port 3001 - Hocuspocus | Y.js CRDT WebSocket server + awareness; SQLite persistence | Browser y-websocket, ai-peer (direct) |
| Port 3002 - Express + Socket.io | Terminal I/O relay, Docker orchestration, AI event bus, REST API | xterm.js, dockerode, ai-peer, Postgres |
| dockerode | Docker container lifecycle; PTY attach for terminal | Docker daemon (Unix socket) |
| packages/ai-peer | AI-as-Y.js-peer; writes suggestions directly to Y.Doc | Hocuspocus (openDirectConnection), Port 3002 (event bus) |
| packages/shared | TypeScript integration contracts (types, events, Y.Doc schema) | Imported by all packages |
| packages/sandbox-images | Dockerfiles for execution environments | Built separately, referenced by dockerode |
| PostgreSQL + Prisma | User accounts, project records, session data | Port 3002 REST handlers, NextAuth |
| SQLite (Hocuspocus extension) | Y.Doc binary state persistence between server restarts | Hocuspocus only |

## Recommended Project Structure

```
itecify/
├── apps/
│   ├── web/                        # Next.js 15 (App Router)
│   │   ├── app/
│   │   │   ├── layout.tsx
│   │   │   ├── page.tsx
│   │   │   └── api/auth/[...nextauth]/
│   │   ├── components/
│   │   │   ├── editor/             # Monaco + y-monaco integration
│   │   │   ├── terminal/           # xterm.js panel
│   │   │   └── ai-panel/           # AI suggestions + chat
│   │   ├── lib/
│   │   │   ├── yjs-client.ts       # Y.Doc + provider setup
│   │   │   └── socket-client.ts    # Socket.io client setup
│   │   └── package.json
│   │
│   └── server/                     # Express + Hocuspocus + Socket.io
│       ├── src/
│       │   ├── index.ts            # Entry: starts port 3001 + port 3002
│       │   ├── collaboration/      # Hocuspocus server (port 3001)
│       │   │   └── hocuspocus.ts
│       │   ├── terminal/           # Socket.io terminal handlers (port 3002)
│       │   │   └── terminal.handler.ts
│       │   ├── sandbox/            # dockerode container management
│       │   │   └── sandbox.service.ts
│       │   ├── ai/                 # AI event relay (port 3002)
│       │   │   └── ai.handler.ts
│       │   └── api/                # REST routes (port 3002)
│       │       ├── projects.ts
│       │       └── users.ts
│       └── package.json
│
├── packages/
│   ├── shared/                     # Integration contracts (TypeScript)
│   │   └── src/
│   │       ├── yjs-schema.ts       # Y.Doc key names, types, YDOC_KEYS
│   │       ├── socket-events.ts    # Socket.io event names + payloads
│   │       ├── ai-types.ts         # AISuggestion, AIMessage types
│   │       └── constants.ts        # Ports, limits, timeouts
│   │
│   ├── ai-peer/                    # AI as Y.js collaborative peer
│   │   └── src/
│   │       ├── index.ts            # Peer entry, connects to Hocuspocus
│   │       ├── anthropic.ts        # Claude API integration
│   │       ├── ollama.ts           # Local Ollama fallback
│   │       └── peer.ts             # openDirectConnection + Y.Map writes
│   │
│   └── sandbox-images/             # Docker execution environments
│       ├── node/Dockerfile
│       ├── python/Dockerfile
│       └── go/Dockerfile
│
├── prisma/
│   └── schema.prisma               # User, Project, Session models
│
├── docker-compose.yml              # postgres + all services for dev
├── package.json                    # npm workspaces root
└── tsconfig.base.json              # Shared TS config
```

### Structure Rationale

- **apps/web vs apps/server:** Clear app boundary — web is a Next.js process (port 3000), server is Node.js (ports 3001 + 3002). They never import each other directly; contracts flow through packages/shared.
- **packages/shared/src/:** All TypeScript integration contracts live here. This is the coordination mechanism for three developers working in parallel — changes here are the single source of truth for event names, Y.Doc keys, and type shapes.
- **packages/ai-peer as separate package:** The AI peer is not a route handler; it is a long-running peer process that connects to Hocuspocus via `openDirectConnection()`. Keeping it isolated prevents AI dependencies (Anthropic SDK, Ollama client) from bleeding into the Express server package.
- **packages/sandbox-images:** Dockerfiles separated from app code. Image builds are independent of application deployments. Dev 2 owns this.
- **prisma/ at root:** Schema is shared across the monorepo. Prisma client is generated once and referenced from apps/server.

## Architectural Patterns

### Pattern 1: Two-Port WebSocket Separation

**What:** Hocuspocus runs exclusively on port 3001 with the raw `ws` protocol. Express + Socket.io runs on port 3002 with the Socket.io protocol (which wraps WebSocket with Engine.IO framing). Neither port can serve the other's clients.

**When to use:** Always — this is a hard constraint for iTECify. The two protocols are binary-incompatible at the application layer.

**Trade-offs:** Requires two server processes or a single Node process that listens on two ports. The clean boundary is worth it — debugging Y.js sync issues is already complex without mixing Socket.io traffic.

**Why they cannot share a port:**
The y-websocket/Hocuspocus protocol uses raw binary WebSocket frames with y-protocols message types (sync protocol type `0`, awareness type `1`), sent as `Uint8Array` buffers with varint-encoded length-prefixed payloads. Socket.io uses the Engine.IO protocol: it upgrades HTTP to WebSocket but prepends text-mode packet type characters (`4` for message, `2` for ping) and wraps all data in its own framing layer. A Socket.io client connecting to a Hocuspocus listener receives malformed packets and fails handshake. A y-websocket client connecting to a Socket.io server fails for the inverse reason. There is no mux layer that can transparently route both on the same port without a custom HTTP upgrade router — an unnecessary complexity.

```typescript
// apps/server/src/index.ts — two separate listen() calls
const collabServer = createServer(); // port 3001: Hocuspocus only
const appServer    = createServer(); // port 3002: Express + Socket.io

hocuspocus.listen(COLLAB_PORT); // 3001
appServer.listen(APP_PORT);     // 3002
```

### Pattern 2: AI as Y.js Peer via openDirectConnection

**What:** The ai-peer package connects to Hocuspocus using `server.openDirectConnection(documentName)`, which returns a `DirectConnection` wrapping the live `Y.Doc`. The AI reads from `Y.Map("files")` (current code), generates suggestions, then writes into `Y.Map("ai-suggestions")`. All connected clients receive the update automatically via Hocuspocus broadcasting.

**When to use:** Whenever the AI needs to participate in the shared document as a first-class collaborator — not as a REST endpoint that patches a database record.

**Trade-offs:**
- Pro: AI suggestions appear in all clients instantly via Y.js CRDT sync — no polling, no REST endpoint, no additional WebSocket event to implement.
- Pro: The AI can observe real-time changes by subscribing to Y.Doc observe events via the direct connection.
- Pro: CRDT convergence guarantees that AI writes never corrupt concurrent human edits.
- Con: ai-peer must run in the same Node.js process (or at minimum share the same Hocuspocus instance) to use `openDirectConnection`. If ai-peer is remote, it must use a WebSocket provider like a regular client.
- Con: `openDirectConnection` bypasses `onUpgrade` and `onRequest` hooks — authentication must be handled at the process boundary, not the connection level.

```typescript
// packages/ai-peer/src/peer.ts
const connection = await hocuspocus.openDirectConnection(documentName, {
  user: { id: 'ai-peer', name: 'AI Assistant', isAI: true }
});
const ydoc = connection.document;
const aiSuggestions = ydoc.getMap('ai-suggestions');

// Write suggestion — broadcasts to all connected clients automatically
ydoc.transact(() => {
  aiSuggestions.set(suggestionId, {
    id: suggestionId,
    filePath,
    content,
    createdAt: Date.now(),
    status: 'pending',
  });
});
```

### Pattern 3: Shared TypeScript Contracts as Coordination Mechanism

**What:** `packages/shared/src/` exports TypeScript types and constants that all packages import. No package generates its own type definitions for cross-boundary concerns. Changes to contracts are the primary integration point between the three parallel developer branches.

**When to use:** Any time a value crosses a package boundary (event names, Y.Doc keys, type shapes, timeout constants).

**Trade-offs:**
- Pro: A type error in shared contracts surfaces at compile time across all consumers simultaneously.
- Pro: Eliminates runtime mismatches between the Socket.io event emitter and listener (e.g., `terminal:data` vs `terminalData`).
- Con: Changing a shared contract requires all consumers to update simultaneously — coordinate via branch conventions.

```typescript
// packages/shared/src/yjs-schema.ts
export const YDOC_KEYS = {
  FILES: 'files',
  FILE_TREE: 'fileTree',
  AI_SUGGESTIONS: 'ai-suggestions',
  METADATA: 'metadata',
} as const;

// packages/shared/src/socket-events.ts
export const SOCKET_EVENTS = {
  TERMINAL_DATA: 'terminal:data',
  TERMINAL_RESIZE: 'terminal:resize',
  SANDBOX_START: 'sandbox:start',
  SANDBOX_STOP: 'sandbox:stop',
  AI_SUGGESTION: 'ai:suggestion',
} as const;
```

### Pattern 4: PTY-Attached Docker Container per Session

**What:** Each sandbox session spawns an ephemeral Docker container via dockerode. The container's stdin/stdout is attached to a PTY. Terminal keystrokes from xterm.js flow via Socket.io → Express → dockerode `.exec()` + PTY attach → container stdin. Container stdout streams back the inverse path.

**When to use:** All code execution. Never execute user code outside a container.

**Trade-offs:**
- Container startup latency (~300-500ms for pre-pulled images) is acceptable for a sandbox but would need pre-warming for sub-100ms responsiveness.
- Unix socket communication between dockerode and Docker daemon keeps the data path on-host with no network overhead.

## Data Flow

### Flow 1: Code Edit (Human Peer)

```
User types in Monaco Editor
    ↓
y-monaco binding creates Y.Text transaction
    ↓
Y.js encodes update as binary (y-protocols UpdateMessage type 2)
    ↓
y-websocket provider sends binary frame → WS → Port 3001 (Hocuspocus)
    ↓
Hocuspocus applies update to in-memory Y.Doc
    ↓ (simultaneously)
├── Broadcasts update to all other connected clients (same binary frame)
├── Triggers onChange → SQLite persistence (Hocuspocus extension)
└── ai-peer (via openDirectConnection) receives observe() event
        ↓
    ai-peer debounces, generates suggestion, writes to Y.Map("ai-suggestions")
        ↓
    Hocuspocus broadcasts ai-suggestions update to all clients
        ↓
    AI Panel in all browsers updates reactively
```

### Flow 2: Terminal Keystroke

```
User presses key in xterm.js
    ↓
Socket.io client emits terminal:data { sessionId, data: Uint8Array }
    ↓
Port 3002 Express + Socket.io receives event
    ↓
Terminal handler looks up dockerode stream for sessionId
    ↓
Writes raw bytes to container stdin via PTY attach stream
    ↓
Container stdout produces output bytes
    ↓
dockerode stream.on('data') receives binary output
    ↓
Socket.io server emits terminal:data back to client socket
    ↓
xterm.js .write() renders output
```

### Flow 3: AI Suggestion Generation

```
ai-peer observes Y.Text change on Y.Map("files")[currentFile]
    ↓
Debounce (500ms) — waits for typing pause
    ↓
ai-peer reads current file content from Y.Doc (in-memory, via directConnection)
    ↓
Calls Anthropic Claude API (or Ollama fallback) with file context
    ↓
Receives suggestion text
    ↓
Writes AISuggestion object to Y.Map("ai-suggestions") via ydoc.transact()
    ↓
Hocuspocus broadcasts Y.Doc update to all connected clients
    ↓
React hook observing Y.Map("ai-suggestions") in AI Panel re-renders
    ↓ (optional notification path)
ai-peer also emits ai:suggestion event via Socket.io client to Port 3002
    ↓
Port 3002 can forward to non-Y.js clients or log/store suggestion
```

### Flow 4: Presence / Cursor Awareness

```
User moves cursor in Monaco
    ↓
y-monaco updates Awareness state: { cursor: { index, length }, user: {...} }
    ↓
y-websocket sends awareness update (y-protocols AwarenessMessage type 1)
    ↓
Port 3001 Hocuspocus broadcasts awareness to all other clients
    ↓
Other clients' y-monaco bindings render remote cursor decorations
```

### Flow 5: Authentication and Project Load

```
User hits /project/[id] in Next.js
    ↓
NextAuth.js v5 middleware verifies session (JWT or DB session via Postgres)
    ↓
Page component fetches project metadata from Port 3002 REST API
    ↓
Port 3002 queries PostgreSQL via Prisma for project/file tree
    ↓
Page renders Monaco + y-websocket provider connecting to Port 3001
    ↓
y-websocket sends SyncStep1 (state vector) to Hocuspocus
    ↓
Hocuspocus responds with SyncStep2 (missing updates from SQLite)
    ↓
Y.Doc in browser is now consistent with server state
    ↓
Monaco renders current file content
```

## Build Order Implications

The component dependency graph dictates implementation order:

```
Level 0 (no dependencies):
  packages/shared/src/         ← must exist first; all else depends on it
  packages/sandbox-images/     ← independent Dockerfiles

Level 1 (depends on Level 0):
  apps/server collaboration/   ← depends on shared constants + Hocuspocus
  apps/server terminal/        ← depends on shared socket-events
  packages/ai-peer/            ← depends on shared yjs-schema + ai-types

Level 2 (depends on Level 1):
  apps/web editor/             ← depends on Hocuspocus being up (port 3001)
  apps/web terminal/           ← depends on Express + Socket.io being up (port 3002)
  apps/web ai-panel/           ← depends on ai-peer writing to Y.Doc

Level 3 (depends on Level 2):
  End-to-end integration       ← all services running, all contracts consumed
```

**Critical build-order rule:** `packages/shared` must be scaffolded and its contracts agreed upon before any other package is created. The three parallel developer branches (Dev 1: collab, Dev 2: sandbox, Dev 3: AI) all import from shared. If shared is not locked, merge conflicts on type definitions will block integration.

## Scaling Considerations

| Scale | Architecture Adjustments |
|-------|--------------------------|
| 0-100 users | Single Node process for both ports 3001+3002, SQLite for Y.Doc persistence, single Docker host |
| 100-1k users | Separate Node processes for collab and app servers; PostgreSQL for session persistence; container pool pre-warming |
| 1k-10k users | Hocuspocus Redis extension for multi-instance Y.Doc sync; horizontal Express instances behind load balancer; container orchestration (K8s or Fly Machines) |
| 10k+ users | Document sharding by project ID; dedicated AI inference infrastructure; CDN for Next.js static assets |

### Scaling Priorities

1. **First bottleneck — Docker container spawn latency:** At ~10 concurrent sessions, container cold-start times become noticeable. Pre-warm a pool of idle containers per language image.
2. **Second bottleneck — Hocuspocus single process:** Y.js document broadcast is CPU-bound per document. The Redis extension (`@hocuspocus/extension-redis`) enables multiple Hocuspocus instances sharing state without application-level changes.
3. **Third bottleneck — AI API rate limits:** Anthropic API has per-minute token limits. Debouncing + request queuing in ai-peer buys significant headroom before needing dedicated inference infrastructure.

## Anti-Patterns

### Anti-Pattern 1: Mixing Socket.io and Hocuspocus on the Same Port

**What people do:** Attempt to run Hocuspocus via `handleConnection()` inside the same Express server that also mounts Socket.io, sharing port 3002.

**Why it's wrong:** Socket.io intercepts the HTTP upgrade event and wraps WebSocket connections with Engine.IO framing. When a y-websocket client connects, Socket.io's upgrade handler fires first and rejects or corrupts the connection because the client is not sending Engine.IO handshake bytes. Even with path-based routing (`/collab` for Hocuspocus, `/socket.io` for Socket.io), Socket.io's default behavior is to intercept all WebSocket upgrades on the server — you would need to patch the upgrade handler manually, which is fragile and untested. The correct solution is the two-port split.

**Do this instead:** Port 3001 = Hocuspocus standalone. Port 3002 = Express + Socket.io. Never share upgrade handlers between the two.

### Anti-Pattern 2: AI Suggestions via REST PATCH

**What people do:** On each AI generation, send a REST `PATCH /api/projects/:id/files/:path` that writes the suggestion to PostgreSQL, then poll from the frontend.

**Why it's wrong:** This removes the AI from the real-time collaboration graph. Suggestions arrive with arbitrary latency (polling interval), don't participate in CRDT convergence, create race conditions with concurrent human edits, and require a separate polling mechanism in the frontend. It also means the AI sees a stale snapshot of the file, not the live Y.Doc state.

**Do this instead:** Use `openDirectConnection()` to write directly into `Y.Map("ai-suggestions")` in the live Y.Doc. The AI peer observes real-time changes and writes real-time responses — participating identically to a human collaborator.

### Anti-Pattern 3: Importing apps/server Directly from apps/web

**What people do:** In a Next.js API route or server component, import business logic directly from apps/server to reuse code.

**Why it's wrong:** It creates a hard build dependency between two separate deployable processes. apps/web becomes unable to build without apps/server's dependencies, including Node.js-only packages (dockerode, ws) that are incompatible with Next.js edge runtime or browser bundlers.

**Do this instead:** Shared logic goes into packages/shared (types and contracts) or a dedicated packages/* library. apps/web communicates with apps/server exclusively via HTTP (REST) or WebSocket.

### Anti-Pattern 4: Storing Y.Doc State in PostgreSQL

**What people do:** Use the Hocuspocus database extension to persist Y.Doc binary state to PostgreSQL alongside user/project data.

**Why it's wrong:** Y.Doc binary blobs grow with edit history (unbounded without snapshot compaction). They are opaque to SQL queries — you cannot JOIN or filter on document content. PostgreSQL is the wrong tool for binary blob storage at high write frequency. It also couples the Y.Doc persistence lifecycle to the application database migration cycle.

**Do this instead:** SQLite via Hocuspocus's built-in extension handles Y.Doc persistence per-document. PostgreSQL handles structured relational data (users, projects, metadata). These are separate concerns with separate persistence requirements.

## Integration Points

### External Services

| Service | Integration Pattern | Notes |
|---------|---------------------|-------|
| Anthropic Claude API | `@anthropic-ai/sdk` HTTP client in packages/ai-peer | Rate limit with debounce + queue; never call from frontend directly |
| Ollama (local) | HTTP client to `http://localhost:11434` in packages/ai-peer | Fallback when `ANTHROPIC_API_KEY` is unset; same AISuggestion type output |
| GitHub OAuth | NextAuth.js v5 provider in apps/web | Credentials stored in PostgreSQL sessions table via Prisma adapter |
| Docker daemon | dockerode via Unix socket `/var/run/docker.sock` | Mount socket into server container in docker-compose; never expose externally |

### Internal Boundaries

| Boundary | Communication | Notes |
|----------|---------------|-------|
| apps/web ↔ Port 3001 | y-websocket binary WebSocket | y-monaco binding manages lifecycle; reconnect on drop |
| apps/web ↔ Port 3002 | Socket.io (WebSocket + Engine.IO) | terminal I/O, AI event notifications, REST calls |
| apps/server ↔ ai-peer | In-process function call (`openDirectConnection`) | ai-peer runs in same process or as co-located service |
| ai-peer ↔ Port 3002 | Internal Socket.io client (optional notification path) | For broadcasting `ai:suggestion` events to frontend |
| apps/server ↔ PostgreSQL | Prisma ORM over TCP | Connection pool via `DATABASE_URL` env var |
| apps/web ↔ PostgreSQL | Never direct — via apps/server REST API only | Prevents client-side credential exposure |
| * ↔ packages/shared | TypeScript import (compile-time) | No runtime network call; types only |

## Sources

- [Socket.IO is NOT a WebSocket implementation — official docs](https://socket.io/docs/v4/)
- [Socket.IO Protocol specification](https://github.com/socketio/socket.io-protocol)
- [y-protocols binary message format (PROTOCOL.md)](https://github.com/yjs/y-protocols/blob/master/PROTOCOL.md)
- [Hocuspocus Express integration — handleConnection() pattern](https://tiptap.dev/docs/hocuspocus/server/examples)
- [Hocuspocus openDirectConnection source (Hocuspocus.ts)](https://github.com/ueberdosis/hocuspocus/blob/main/packages/server/src/Hocuspocus.ts)
- [Real-time developer sandbox architecture — dockerode + xterm.js + WebSocket](https://thinhdanggroup.github.io/realtime-developer-sandbox/)
- [xterm.js + dockerode + Socket.io reference implementation](https://github.com/mkjiau/xtermjs-dockerode-expressjs-socket)
- [npm workspaces + TypeScript project references for monorepos](https://medium.com/@cecylia.borek/setting-up-a-monorepo-using-npm-workspaces-and-typescript-project-references-307841e0ba4a)
- [Y.js shared data types documentation](https://github.com/yjs/yjs)

---
*Architecture research for: real-time collaborative AI-powered coding sandbox*
*Researched: 2026-03-28*
