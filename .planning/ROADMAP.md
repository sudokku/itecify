# Roadmap: iTECify

## Milestones

- [x] **v1.0 Scaffold** — Phase 1 (shipped 2026-03-28)
- [x] **v1.1 Collaborative Editor Core** — Phases 5-8 (Dev 1, shipped 2026-03-29)
- [x] **v1.1 Sandbox Execution Engine** — Phases 9-14 (Dev 2, shipped 2026-03-29)
- [ ] **v1.2 AI Peer Integration** — Phases 15-19 (Dev 3, in progress)

Phases 2, 3, and 4 are the high-level milestone phases for each developer. Phases 5–19 are their granular breakdowns executed on parallel branches and merged to main.

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3, 4): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)
- Phases 5–8: Dev 1 (feat-collab) granular milestone breakdown
- Phases 9–14: Dev 2 (feat-sandbox) granular milestone breakdown
- Phases 15–19: Dev 3 (feat-ai) granular milestone breakdown

- [x] **Phase 1: Monorepo Scaffold and Integration Contracts** - Lock the foundation every other package imports from (completed 2026-03-28)
- [x] **Phase 2: Real-Time Collaboration Core** - Multi-user editor, auth, presence, and project management — Dev 1 (completed 2026-03-29, delivered as Phases 5-8)
- [x] **Phase 3: Sandbox Execution Engine** - Docker sandbox, container pool, terminal, and run pipeline — Dev 2 (completed 2026-03-29, delivered as Phases 9-14)
- [ ] **Phase 4: AI Peer Integration** - AI as a Y.js peer writing directly into the shared document — Dev 3 (in progress, delivered as Phases 15-19)
- [x] **Phase 5: Auth Foundation and WS Token Bridge** - GitHub OAuth, protected routes, and a verifiable JWT for Hocuspocus (completed 2026-03-28)
- [x] **Phase 6: Hocuspocus Server** - Production Hocuspocus on port 3001 with JWT auth, SQLite persistence, and Y.Doc seeding (completed 2026-03-28)
- [x] **Phase 7: Collaborative Editor, File System, and Presence** - Monaco+Y.js real-time editing, file tree CRUD, multi-file tabs, and user presence (completed 2026-03-29)
- [x] **Phase 8: Dashboard and Project Management** - Login page, project dashboard, creation flow, and editor route entry point (completed 2026-03-29)
- [x] **Phase 9: Sandbox Images and Socket Contracts** - Build dev-tooled Docker images and add missing socket event types (completed 2026-03-29)
- [x] **Phase 10: SandboxManager and CodeExecutor** - Container lifecycle management and code execution with streaming (completed 2026-03-29)
- [x] **Phase 11: Container Pool** - Pre-warmed pool with idle timeout and graceful drain (completed 2026-03-29)
- [x] **Phase 12: Express and Socket.io Server** - Full event server wiring pool, executor, and all sandbox/terminal events (completed 2026-03-29)
- [x] **Phase 13: Frontend Terminal Components** - xterm.js terminal panel and Run button integrated into the editor (completed 2026-03-29)
- [x] **Phase 14: End-to-End Validation** - Standalone test page verifying the full pipeline without auth or editor coupling (completed 2026-03-29)
- [x] **Phase 15: Shared Contracts and Package Installation** - Extend shared types for AI and install all v1.2 dependencies (completed 2026-03-29)
- [x] **Phase 16: AI Service Layer** - Claude and Ollama streaming providers, prompt templates, fallback orchestration, and status API (completed 2026-03-30)
- [x] **Phase 17: AIPeer, PeerManager, and Express AI Routes** - Server-side Y.js peer, lazy lifecycle management, and all AI socket/HTTP endpoints (completed 2026-03-30)
- [x] **Phase 18: Frontend AI Panel** - ModelSelector, SuggestionPanel, and ChatSidebar components with hooks and Zustand store (completed 2026-03-30)
- [ ] **Phase 19: Standalone AI Test Page** - End-to-end validation of the full AI pipeline without auth or Monaco coupling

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

### Phase 2: Real-Time Collaboration Core
**Goal**: Multi-user collaborative editor with auth, presence, file system, and project management — Dev 1 milestone
**Depends on**: Phase 1
**Delivered as**: Phases 5-8 (feat-collab branch, merged to main 2026-03-29)
**Status**: Complete (2026-03-29)

### Phase 3: Sandbox Execution Engine
**Goal**: Docker-based code execution with container pool, bidirectional terminal, and run pipeline — Dev 2 milestone
**Depends on**: Phase 1
**Delivered as**: Phases 9-14 (feat-sandbox branch, merged to main 2026-03-29)
**Status**: Complete (2026-03-29)

### Phase 5: Auth Foundation and WS Token Bridge
**Goal**: Users can authenticate via GitHub OAuth and the application can issue a short-lived JWT that Hocuspocus can verify
**Depends on**: Phase 1
**Requirements**: AUTH-01, AUTH-02, AUTH-03, AUTH-04, AUTH-05, AUTH-06, WSTK-01
**Success Criteria** (what must be TRUE):
  1. User can sign in with GitHub OAuth and their session persists across browser refresh
  2. Unauthenticated access to `/dashboard` or `/editor/*` redirects to the login page
  3. `GET /api/auth/ws-token` returns a short-lived HS256 JWT when called from an authenticated session, and returns 401 when unauthenticated
  4. The Auth.js split config (`auth.config.ts` / `auth.ts`) allows middleware to run on the Edge Runtime without importing Prisma
  5. `Account` and `VerificationToken` Prisma models exist and the database migration runs cleanly
**Plans**: 3 plans

Plans:
- [x] 05-01-PLAN.md — Auth infrastructure (dependencies, split config, Prisma migration, OAuth route handler)
- [x] 05-02-PLAN.md — Login page, route protection proxy, SessionProvider, sign-out button
- [x] 05-03-PLAN.md — WS token bridge endpoint (/api/auth/ws-token)

### Phase 6: Hocuspocus Server
**Goal**: The Hocuspocus server runs on port 3001, authenticates connections with the WS JWT, persists Y.Doc state to SQLite, and seeds every new room with the canonical Y.Doc structure
**Depends on**: Phase 5
**Requirements**: SRV-01, COLLAB-02, COLLAB-03, COLLAB-04, COLLAB-05, COLLAB-07
**Success Criteria** (what must be TRUE):
  1. A WebSocket client connecting with a valid HS256 JWT can join a room; a client with an invalid or missing token is rejected with close code 4401
  2. Code edits made in a room are synchronized to all connected clients via Y.js CRDT with no observable conflict
  3. After a server restart, a client reconnecting to a room sees the same document content that existed before the restart (SQLite persistence)
  4. A newly created room contains the four canonical Y.Doc keys (`files`, `fileTree`, `ai-suggestions`, `metadata`) without requiring client-side initialization
**Plans**: 2 plans

Plans:
- [x] 06-01-PLAN.md — Hocuspocus server with JWT auth, SQLite persistence, and Y.Doc seeding
- [x] 06-02-PLAN.md — Transport-level JWT gate via onUpgrade hook (gap closure)

### Phase 7: Collaborative Editor, File System, and Presence
**Goal**: Multiple users simultaneously editing the same project see each other's cursors, can create and navigate files via a shared file tree, and the editor layout provides structural placeholder panels for the terminal and AI peer
**Depends on**: Phase 6
**Requirements**: COLLAB-01, COLLAB-06, PRES-01, PRES-02, PRES-03, UI-02, UI-04, UI-05, UI-06, INTG-01
**Success Criteria** (what must be TRUE):
  1. Two browser sessions on the same project URL see each other's keystrokes in Monaco in real time; each user's cursor is visible with their name label and a distinct color
  2. User can create, rename, and delete files in the file tree; all connected peers see the change immediately without a page reload
  3. User can have multiple files open simultaneously with tabs; switching tabs swaps the Monaco binding to the correct `Y.Text` entry without data loss or console errors
  4. Closing a tab or navigating away removes the user's cursor and presence from all other connected sessions within seconds
  5. `getCurrentFileContent(ydoc, filePath)` exported utility returns the current text of any open file, usable by Dev 2 sandbox integration without importing Monaco
**Plans**: 4 plans

Plans:
- [x] 07-01-PLAN.md — Foundation: dependencies, shared utility, provider hook, color palette, Sonner
- [x] 07-02-PLAN.md — Editor page, EditorShell layout, CollaborativeEditor with MonacoBinding, cursor styles
- [x] 07-03-PLAN.md — File tree CRUD, tab bar, presence bar, EditorShell integration wiring
- [x] 07-04-PLAN.md — Add Duplicate to file tree context menu (gap closure)

### Phase 8: Dashboard and Project Management
**Goal**: Authenticated users can create and manage projects from a dashboard and navigate to the editor, giving the application a complete entry-point flow
**Depends on**: Phase 5
**Requirements**: PROJ-01, PROJ-02, PROJ-03, PROJ-04, PROJ-05
**Success Criteria** (what must be TRUE):
  1. User can create a project with a name from the dashboard; the project appears in the project list immediately and is persisted in PostgreSQL
  2. User can click a project card to open the editor at `/editor/[id]`
  3. User can copy the editor URL and share it; another authenticated user opening the link lands directly in the same project room
**Plans**: 2 plans

Plans:
- [x] 08-01-PLAN.md — Dashboard page, project CRUD, header with user menu, root redirect
- [x] 08-02-PLAN.md — Editor header: home button and copy-link sharing

### Phase 9: Sandbox Images and Socket Contracts
**Goal**: Both sandbox Docker images are buildable with full dev tooling and all socket event types needed by the execution pipeline are defined in shared contracts
**Depends on**: Phase 1
**Requirements**: IMG-03, IMG-04, INFRA-08, SHARED-06, SHARED-07
**Success Criteria** (what must be TRUE):
  1. `npm run build:sandbox-images` from the monorepo root builds both `itecify/node-sandbox` (with typescript, tsx, nodemon) and `itecify/python-sandbox` (with ipython, black, ruff, numpy, requests) with no errors
  2. Both images start an interactive bash shell when run with `docker run -it itecify/node-sandbox` and `docker run -it itecify/python-sandbox` — no file-run CMD
  3. TypeScript compilation across server and web workspaces succeeds after the socket-events.ts additions — `sandbox:run`, `sandbox:stop`, `terminal:resize` (client->server) and `sandbox:error` (server->client) are type-checked with no `any` casts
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
  2. Acquiring the last container from the pool while a second `acquire()` is in flight queues the second caller; it resolves within 10 seconds or rejects with a `sandbox:status -> 'error'` event — never deadlocks
  3. A container returned to the pool via `pool.release()` is destroyed and replaced after 15 minutes of idle time — verified by observing the container list via `docker ps`
  4. Calling `pool.drain()` stops and removes all pool containers and resolves the returned promise — no containers remain in `docker ps` after drain
  5. Zombie containers left from a previous server crash are cleaned up on startup — the sweeper removes any container with the `itecify-sandbox` label that is not tracked in the current pool
**Plans**: 2 plans

Plans:
- [x] 11-01-PLAN.md — ContainerPool class with pool lifecycle, waiter queue, idle timers, and sweeper
- [x] 11-02-PLAN.md — Integration test validating all pool success criteria against Docker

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
  5. Clicking Run on a `.ts` file triggers `tsx`, on a `.js`/`.mjs` file triggers `node`, on a `.py` file triggers `python3`; the Run button is disabled for the duration of execution and re-enables when `sandbox:status -> 'idle'` is received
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
**Plans**: 1 plan

Plans:
- [x] 14-01-PLAN.md — /sandbox-test page for end-to-end validation

**UI hint**: yes

### Phase 15: Shared Contracts and Package Installation
**Goal**: All shared type contracts are extended for the AI peer milestone and all required packages are installed — nothing in the AI peer codebase can compile until this phase is complete
**Depends on**: Phase 14
**Requirements**: CON-01, CON-02, CON-03, CON-04
**Success Criteria** (what must be TRUE):
  1. TypeScript compilation across all workspaces succeeds after the contract extensions — `AISuggestion` accepts `explanation?`, `author?`, and `contextHash?` without breaking existing consumers in Dev 1 or Dev 2 code
  2. `AIModel` type accepts `'claude-sonnet-4-6'` and `'claude-sonnet-4-20250514'` as valid values — a switch over `AIModel` with no default arm produces no TypeScript error for these values
  3. `AwarenessState` interface is importable from `@itecify/shared` with `{ name: string; color: string; isAI?: boolean }` shape — both `packages/ai-peer` and `apps/web` can reference it without type casting
  4. `ai:status` socket event type in `socket-events.ts` includes a `projectId` parameter — emitting without `projectId` produces a compile-time error
**Plans**: 1 plan

Plans:
- [ ] 15-01-PLAN.md — Extend shared contracts and install AI peer dependencies

### Phase 16: AI Service Layer
**Goal**: Developers can call a unified AI service that streams tokens from Claude or Ollama, falls back automatically on errors, and exposes provider availability via a REST endpoint
**Depends on**: Phase 15
**Requirements**: AIS-01, AIS-02, AIS-03, AIS-04
**Success Criteria** (what must be TRUE):
  1. Calling `AnthropicProvider.generate()` with a prompt returns a streaming `AsyncGenerator<string>` — each yielded value is a text token; a 429 or 529 response causes the generator to throw and the caller receives a retryable error signal
  2. Calling `OllamaProvider.generate()` when Ollama is not running returns an `'unavailable'` status within 2 seconds without crashing the server process — the availability probe result is cached and reused
  3. Importing `generatePrompt`, `fixPrompt`, and `explainPrompt` from `packages/ai-peer` and calling each with a code string longer than 8000 characters produces a prompt where the code parameter is truncated to exactly 8000 characters
  4. `GET /api/ai/status` returns a JSON object listing each provider with its current availability status — the response reflects a real Ollama probe result, not a hardcoded value
**Plans**: 1 plan

Plans:
- [x] 16-01-PLAN.md — AnthropicProvider, prompt templates, AIProviderError, and GET /api/ai/status endpoint

### Phase 17: AIPeer, PeerManager, and Express AI Routes
**Goal**: The server creates a server-side Y.js peer per project room that appears in the editor presence bar, manages its lifecycle lazily, and exposes both HTTP and Socket.io endpoints for triggering AI suggestions
**Depends on**: Phase 16
**Requirements**: PEER-01, PEER-02, PEER-03, PEER-04
**Success Criteria** (what must be TRUE):
  1. When an AI suggestion is triggered for a project, the "iTECify AI" presence avatar appears in the editor's presence bar within 3 seconds — the awareness state shows `isAI: true` and the violet color (`#8b5cf6`)
  2. A user clicking accept on a pending suggestion sees the suggestion's code inserted at the correct position in the target file — the insertion is wrapped in a single `ydoc.transact()` call and all connected peers see the change atomically
  3. Emitting `ai:suggest` from two Socket.io clients for the same project simultaneously results in exactly one `AIPeer` instance being created for that room — the second caller awaits the same peer promise rather than spawning a duplicate
  4. Emitting `ai:suggest` or calling `POST /api/ai/suggest` with `{ projectId, prompt, fileKey }` causes all clients in the project room to receive scoped `ai:status` events in order: `thinking` → `streaming` → `done` (or `error`)
**Plans**: 2 plans

Plans:
- [x] 17-01-PLAN.md — AIPeer class, PeerManager lifecycle, and socket event contract update
- [x] 17-02-PLAN.md — Express AI routes, Socket.io handler, and server wiring

### Phase 18: Frontend AI Panel
**Goal**: Users can see AI suggestions in a panel, chat with the AI in a sidebar, and select which AI model to use — all as self-contained components that do not touch Dev 1 or Dev 2 files
**Depends on**: Phase 17
**Requirements**: UI-01, UI-02, UI-03
**Success Criteria** (what must be TRUE):
  1. Opening the AI suggestions panel shows all pending suggestions as cards with syntax-highlighted code previews, explanation text, and accept/reject buttons — accepted suggestions collapse into a history section without a page reload
  2. Typing a message in the chat sidebar and submitting it causes a streaming response to appear token-by-token in the chat; the user can click an abort button mid-stream to stop the response
  3. Opening the model selector shows each provider with a green or red availability indicator that reflects the current `GET /api/ai/status` result — changing the selection updates the model sent with the next AI request
**Plans**: 2 plans

Plans:
- [x] 18-01-PLAN.md — Dependencies, contracts (ai:abort), server abort handler, Zustand store
- [x] 18-02-PLAN.md — SuggestionPanel, ChatSidebar, ModelSelector, AIPanelTabs, EditorShell wiring

**UI hint**: yes

### Phase 19: Standalone AI Test Page
**Goal**: The full AI pipeline — peer connection, suggestion creation, status events, accept/reject flow — is verifiable in a browser without requiring auth, Monaco, or the Docker sandbox
**Depends on**: Phase 18
**Requirements**: TEST-01
**Success Criteria** (what must be TRUE):
  1. Navigating to `GET /ai-test` loads a self-contained HTML page with no login required — the page connects to Hocuspocus via y-websocket and displays the connection status
  2. Submitting a prompt via the test page triggers the AI pipeline and causes `ai:status` events (`thinking` → `streaming` → `done`) to appear in a live event log on the page
  3. A suggestion created by the AI appears in the Y.Map display within 3 seconds of the `done` event — clicking accept updates the suggestion's status to `'accepted'` in the map display
  4. Clicking reject updates the suggestion's status to `'rejected'` — neither accept nor reject requires a page reload or any React component
**Plans**: TBD
**UI hint**: yes

## Progress

**Execution Order:**
Phase 5 must complete first. Phase 6 depends on Phase 5. Phase 7 depends on Phase 6. Phase 8 depends on Phase 5 and can run in parallel with Phases 6-7 (Dev 1 branch). Phase 9 starts Dev 2 branch. Phases 10 and 11 build the server-side pipeline in series. Phase 12 wires the socket server. Phase 13 delivers the frontend. Phase 14 validates end-to-end. Phases 2 and 4 are future milestone work. Phase 15 starts Dev 3 branch. Phase 16 builds the AI service layer. Phase 17 wires the peer and routes. Phase 18 delivers the frontend AI panel. Phase 19 validates the full AI pipeline end-to-end.

| Phase | Milestone | Plans Complete | Status | Completed |
|-------|-----------|----------------|--------|-----------|
| 1. Monorepo Scaffold and Integration Contracts | v1.0 | 5/5 | Complete | 2026-03-28 |
| 2. Real-Time Collaboration Core | v1.1 Dev 1 | — | Complete (see Phases 5-8) | 2026-03-29 |
| 3. Sandbox Execution Engine | v1.1 Dev 2 | — | Complete (see Phases 9-14) | 2026-03-29 |
| 4. AI Peer Integration | v1.2 Dev 3 | — | In progress (see Phases 15-19) | - |
| 5. Auth Foundation and WS Token Bridge | v1.1 Dev 1 | 3/3 | Complete | 2026-03-28 |
| 6. Hocuspocus Server | v1.1 Dev 1 | 2/2 | Complete | 2026-03-28 |
| 7. Collaborative Editor, File System, and Presence | v1.1 Dev 1 | 4/4 | Complete | 2026-03-29 |
| 8. Dashboard and Project Management | v1.1 Dev 1 | 2/2 | Complete | 2026-03-29 |
| 9. Sandbox Images and Socket Contracts | v1.1 Dev 2 | 2/2 | Complete | 2026-03-29 |
| 10. SandboxManager and CodeExecutor | v1.1 Dev 2 | 3/3 | Complete | 2026-03-29 |
| 11. Container Pool | v1.1 Dev 2 | 2/2 | Complete | 2026-03-29 |
| 12. Express and Socket.io Server | v1.1 Dev 2 | 1/1 | Complete | 2026-03-29 |
| 13. Frontend Terminal Components | v1.1 Dev 2 | 2/2 | Complete | 2026-03-29 |
| 14. End-to-End Validation | v1.1 Dev 2 | 1/1 | Complete | 2026-03-29 |
| 15. Shared Contracts and Package Installation | v1.2 Dev 3 | 0/1 | Complete    | 2026-03-29 |
| 16. AI Service Layer | v1.2 Dev 3 | 1/1 | Complete    | 2026-03-30 |
| 17. AIPeer, PeerManager, and Express AI Routes | v1.2 Dev 3 | 2/2 | Complete    | 2026-03-30 |
| 18. Frontend AI Panel | v1.2 Dev 3 | 2/2 | Complete    | 2026-03-30 |
| 19. Standalone AI Test Page | v1.2 Dev 3 | 0/? | Not started | - |
| 2. Real-Time Collaboration Core | Future | 0/? | Future milestone | - |
| 4. AI Peer Integration | Future | 0/? | Future milestone | - |
