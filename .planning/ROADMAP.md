# Roadmap: iTECify

## Overview

iTECify is built across two milestones. **Milestone v1.0** established the monorepo scaffold and all integration contracts (Phase 1, complete). **Milestone v1.1** delivers the full sandbox execution engine in six sequential phases (Phases 9–14). Phases 5–8 are reserved for Dev 1's Real-Time Collaboration Core milestone running on a parallel branch.

Phase 2 (Real-Time Collaboration Core) and Phase 4 (AI Peer Integration) remain as future milestone work. Phase 3 (the original Docker Sandbox stub) has been superseded and replaced by the detailed v1.1 phase structure below.

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [x] **Phase 1: Monorepo Scaffold and Integration Contracts** - Lock the foundation every other package imports from (completed 2026-03-28)
- [ ] **Phase 2: Real-Time Collaboration Core** - Multi-user editor, auth, presence, and project management (future milestone)
- [ ] **Phase 4: AI Peer Integration** - AI as a Y.js peer writing directly into the shared document (future milestone)
- [ ] **Phase 9: Sandbox Images and Socket Contracts** - Build dev-tooled Docker images and add missing socket event types
- [x] **Phase 10: SandboxManager and CodeExecutor** - Container lifecycle management and code execution with streaming (completed 2026-03-29)
- [x] **Phase 11: Container Pool** - Pre-warmed pool with idle timeout and graceful drain (completed 2026-03-29)
- [x] **Phase 12: Express and Socket.io Server** - Full event server wiring pool, executor, and all sandbox/terminal events (completed 2026-03-29)
- [x] **Phase 13: Frontend Terminal Components** - xterm.js terminal panel and Run button integrated into the editor (completed 2026-03-29)
- [x] **Phase 14: End-to-End Validation** - Standalone test page verifying the full pipeline without auth or editor coupling (completed 2026-03-29)

## Phase Details

### Phase 1: Monorepo Scaffold and Integration Contracts
**Goal**: Every workspace builds, imports from packages/shared, and the dev stack starts with a single command
**Depends on**: Nothing (first phase)
**Requirements**: INFRA-01, INFRA-02, INFRA-03, INFRA-04, INFRA-05, INFRA-06, INFRA-07, SHARED-01, SHARED-02, SHARED-03, SHARED-04, SHARED-05, SRV-03, SRV-04, IMG-01, IMG-02, UI-01, UI-03
**Success Criteria** (what must be TRUE):
  1. Running `npm run dev` from the monorepo root starts PostgreSQL, Hocuspocus stub, and Express stub concurrently with no errors
  2. Any workspace can import from `packages/shared` and TypeScript resolves the types correctly without errors
  3. The Next.js app loads at localhost:3000 with shadcn/ui Button and Card components rendering (no SSR crash)
  4. Node and Python Dockerfiles in packages/sandbox-images build successfully as non-root images
  5. CLAUDE.md, CONTRIBUTING.md, and .env.example exist and document the two-port architecture, branch conventions, and all env vars
**Plans**: 5 plans

Plans:
- [x] 01-01-PLAN.md — Monorepo root infrastructure (package.json, tsconfig, docker-compose, docs)
- [x] 01-02-PLAN.md — Shared integration contracts (packages/shared + ai-peer stub)
- [x] 01-03-PLAN.md — Server stubs, Prisma schema, test HTML, Docker images
- [x] 01-04-PLAN.md — Next.js app with shadcn/ui and route groups
- [x] 01-05-PLAN.md — Integration wiring (npm install, workspace verification)

**UI hint**: yes

### Phase 2: Real-Time Collaboration Core
**Goal**: Multiple authenticated users can edit the same project simultaneously with live cursors, persisted Y.Doc state, and full file tree management
**Depends on**: Phase 1
**Requirements**: AUTH-01, AUTH-02, AUTH-03, AUTH-04, PROJ-01, PROJ-02, PROJ-03, PROJ-04, PROJ-05, COLLAB-01, COLLAB-02, COLLAB-03, COLLAB-04, COLLAB-05, COLLAB-06, PRES-01, PRES-02, PRES-03, PRES-04, SRV-01, UI-02, UI-04
**Success Criteria** (what must be TRUE):
  1. User can sign in with GitHub OAuth, stay signed in across browser refresh, and be redirected to login when unauthenticated
  2. User can create a project, view it in the dashboard, open it at /editor/[id], and share the URL to invite a collaborator
  3. Two browser sessions opening the same project URL see each other's keystrokes in Monaco in real time with no observable lag
  4. Each connected user's cursor and selection is visible with their name label; closing a tab removes their presence immediately
  5. After a server restart, the Y.Doc content is restored from SQLite and editors reconnect to the same document state
**Plans**: TBD
**UI hint**: yes

### Phase 4: AI Peer Integration
**Goal**: An AI peer appears in the editor as a named Y.js collaborator, writes code suggestions directly into the shared document, and users can accept or dismiss them from a dedicated panel
**Depends on**: Phase 2
**Requirements**: AI-01, AI-02, AI-03, AI-04, AI-05, AI-06, AIUI-01, AIUI-02, AIUI-03, AIUI-04
**Success Criteria** (what must be TRUE):
  1. "iTECify AI" appears in the presence list with color #8b5cf6 when the AI peer process is running
  2. Triggering an AI suggestion via the client causes a new entry to appear in the AI panel showing the suggestion with file, line range, model used, and timestamp
  3. Accepting a suggestion applies the code change to the correct Y.Text file entry; all collaborators see the change immediately
  4. When ANTHROPIC_API_KEY is unset the AI falls back to Ollama automatically; streaming responses never hang indefinitely
**Plans**: TBD
**UI hint**: yes

### Phase 9: Sandbox Images and Socket Contracts
**Goal**: Both sandbox Docker images are buildable with full dev tooling and all socket event types needed by the execution pipeline are defined in shared contracts
**Depends on**: Phase 1
**Requirements**: IMG-03, IMG-04, INFRA-08, SHARED-06, SHARED-07
**Success Criteria** (what must be TRUE):
  1. `npm run build:sandbox-images` from the monorepo root builds both `itecify/node-sandbox` (with typescript, tsx, nodemon) and `itecify/python-sandbox` (with ipython, black, ruff, numpy, requests) with no errors
  2. Both images start an interactive bash shell when run with `docker run -it itecify/node-sandbox` and `docker run -it itecify/python-sandbox` — no file-run CMD
  3. TypeScript compilation across server and web workspaces succeeds after the socket-events.ts additions — `sandbox:run`, `sandbox:stop`, `terminal:resize` (client→server) and `sandbox:error` (server→client) are type-checked with no `any` casts
  4. The `tar-stream@^2.2.0` override is present in root package.json and `npm ls tar-stream` confirms no v3 is resolved anywhere in the dependency tree
**Plans**: 2 plans

Plans:
- [x] 09-01-PLAN.md — Upgrade sandbox Docker images with dev tooling and add build script
- [x] 09-02-PLAN.md — Extend socket event contracts with sandbox execution events

### Phase 10: SandboxManager and CodeExecutor
**Goal**: A project can acquire a Docker container with enforced resource limits, write files into it, execute code, and stream stdout/stderr back — all verifiable without a running pool or socket server
**Depends on**: Phase 9
**Requirements**: SBOX-01, SBOX-02, SBOX-03, SBOX-04, SBOX-05
**Success Criteria** (what must be TRUE):
  1. A container created via `SandboxManager.create('node')` has 256MB memory, 0.5 CPU, 100 PIDs, no network access, and all Linux capabilities dropped — verifiable via `docker inspect`
  2. Files written via `executor.writeFiles()` appear at the correct paths inside the container with uid:gid 1000:1000
  3. Running a Node.js script via `executor.executeWithTimeout()` streams stdout and stderr as separate chunks to the caller within 500ms of first output
  4. A script that runs longer than 30 seconds is killed and the caller receives a timeout signal — the container itself continues running
  5. Calling `SandboxManager.destroy(containerId)` stops and removes the container; sandbox status events (`creating`, `running`, `idle`, `stopped`, `error`) are emitted at the correct lifecycle transitions
**Plans**: 3 plans

Plans:
- [x] 10-01-PLAN.md — Scaffold dependencies and sandbox type contracts
- [x] 10-02-PLAN.md — SandboxManager container lifecycle with HostConfig lockdown
- [x] 10-03-PLAN.md — CodeExecutor file injection and streaming execution

### Phase 11: Container Pool
**Goal**: The server pre-warms containers at startup and allocates them to projects within sub-500ms, with idle containers returned automatically and all containers drained cleanly on shutdown
**Depends on**: Phase 10
**Requirements**: SBOX-06, SBOX-07
**Success Criteria** (what must be TRUE):
  1. Server startup pre-warms `SANDBOX_POOL_SIZE` containers per language (default 2); `pool.acquire('node')` returns a container without waiting for a Docker create call
  2. Acquiring the last container from the pool while a second `acquire()` is in flight queues the second caller; it resolves within 10 seconds or rejects with a `sandbox:status → 'error'` event — never deadlocks
  3. A container returned to the pool via `pool.release()` is destroyed and replaced after 15 minutes of idle time — verified by observing the container list via `docker ps`
  4. Calling `pool.drain()` stops and removes all pool containers and resolves the returned promise — no containers remain in `docker ps` after drain
  5. Zombie containers left from a previous server crash are cleaned up on startup — the sweeper removes any container with the `itecify-sandbox` label that is not tracked in the current pool
**Plans**: 2 plans

Plans:
- [x] 11-01-PLAN.md — ContainerPool class with pool lifecycle, waiter queue, idle timers, and sweeper
- [ ] 11-02-PLAN.md — Integration test validating all pool success criteria against Docker

### Phase 12: Express and Socket.io Server
**Goal**: The port 3002 server handles all sandbox and terminal socket events, maps project rooms to container leases, and cleans up containers when clients disconnect
**Depends on**: Phase 11, Phase 9
**Requirements**: SRV-02
**Success Criteria** (what must be TRUE):
  1. A Socket.io client connecting to port 3002 from localhost:3000 completes the handshake without a CORS error in the browser console
  2. Emitting `sandbox:run` with a projectId, files map, entrypoint, and language causes the server to acquire a pool container, write the files, execute the entry point, and stream `terminal:output` events back — all within the same Socket.io room (`project:${projectId}`)
  3. Two browser tabs in the same project room both receive every `terminal:output` event — collaborative pairs share one execution stream
  4. Closing the browser tab that initiated a sandbox session causes the container to be stopped and returned to the pool within 5 seconds — no orphaned containers remain
  5. Emitting `terminal:input` sends the keystroke to the container's persistent bash session; the response arrives as a `terminal:output` event — Ctrl+C terminates a running process without killing the container
**Plans**: 1 plan

Plans:
- [x] 12-01-PLAN.md — Express + Socket.io server with sandbox and terminal event handlers

### Phase 13: Frontend Terminal Components
**Goal**: The editor view includes a working xterm.js terminal connected to the running container and a Run button that detects language and triggers execution
**Depends on**: Phase 12
**Requirements**: TERM-01, TERM-02, TERM-03, TERM-04, TERM-05
**Success Criteria** (what must be TRUE):
  1. The terminal panel renders in the editor with VS Dark theme, status bar showing sandbox state, and no SSR crash or `window is not defined` error in the Next.js build log
  2. Typing into the terminal sends `terminal:input` events to the server; output from the container appears in the terminal within one render cycle — the session is bidirectional, not read-only
  3. Toggling the terminal panel with its show/hide control preserves the xterm.js instance and all prior output — no re-initialization occurs
  4. The terminal panel resizes correctly when the browser window is resized — `fitAddon.fit()` fires and `terminal:resize` is emitted; no clipped or overflowing text
  5. Clicking Run on a `.ts` file triggers `tsx`, on a `.js`/`.mjs` file triggers `node`, on a `.py` file triggers `python3`; the Run button is disabled for the duration of execution and re-enables when `sandbox:status → 'idle'` is received
**Plans**: 2 plans

Plans:
- [x] 13-01-PLAN.md — Install xterm.js/socket.io-client and build TerminalPanel component
- [x] 13-02-PLAN.md — RunButton component, EditorShell wiring, and SSR build verification

**UI hint**: yes

### Phase 14: End-to-End Validation
**Goal**: The full pipeline from pool acquire through file sync, code execution, and streaming output is verifiable in a standalone page without auth, Monaco, or Hocuspocus coupling
**Depends on**: Phase 13
**Requirements**: (validates SBOX-02 end-to-end; no new requirements)
**Success Criteria** (what must be TRUE):
  1. Navigating to `/sandbox-test` loads a page with a language selector, file content textarea, Run button, and xterm.js terminal — no login required
  2. Submitting a Node.js `console.log('hello')` script via the test page causes `hello` to appear in the terminal within 2 seconds and the sandbox status to return to `idle`
  3. Submitting a Python `print('hello')` script produces the same observable behavior with the Python image
  4. Submitting a script with an infinite loop is terminated after 30 seconds with a visible timeout message in the terminal — the page remains usable after the timeout
**Plans**: TBD
**UI hint**: yes

## Progress

**Execution Order:**
Phase 9 starts v1.1 (Dev 2 branch). Phases 10 and 11 build the server-side pipeline in series. Phase 12 wires the socket server. Phase 13 delivers the frontend. Phase 14 validates end-to-end. Phases 2 and 4 are future milestone work. Phases 5–8 are Dev 1's parallel collaboration milestone (separate branch).

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Monorepo Scaffold and Integration Contracts | 5/5 | Complete | 2026-03-28 |
| 2. Real-Time Collaboration Core | 0/? | Future milestone (Dev 1) | - |
| 4. AI Peer Integration | 0/? | Future milestone | - |
| 5–8. (Reserved — Dev 1 collaboration branch) | — | Parallel branch | - |
| 9. Sandbox Images and Socket Contracts | 2/2 | In Progress | - |
| 10. SandboxManager and CodeExecutor | 3/3 | Complete    | 2026-03-29 |
| 11. Container Pool | 1/2 | Complete    | 2026-03-29 |
| 12. Express and Socket.io Server | 1/1 | Complete    | 2026-03-29 |
| 13. Frontend Terminal Components | 2/2 | Complete    | 2026-03-29 |
| 14. End-to-End Validation | 1/1 | Complete    | 2026-03-29 |
