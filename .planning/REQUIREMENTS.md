# Requirements: iTECify

**Defined:** 2026-03-28
**Core Value:** Real-time multi-user code collaboration with live, sandboxed execution — where an AI peer participates as a first-class collaborator, not just a sidebar tool.

## v1 Requirements

### Infrastructure & Scaffold

- [x] **INFRA-01**: Monorepo root is configured with npm workspaces (apps/web, apps/server, packages/shared, packages/ai-peer, packages/sandbox-images)
- [x] **INFRA-02**: Root `package.json` includes a `dev` script that starts PostgreSQL via docker-compose and all services concurrently
- [x] **INFRA-03**: `tsconfig.base.json` exists at root with shared TypeScript config; each package/app extends it
- [x] **INFRA-04**: `docker-compose.yml` runs PostgreSQL at port 5432 for local development
- [x] **INFRA-05**: `.env.example` documents all environment variables used across the entire monorepo
- [x] **INFRA-06**: `CLAUDE.md` documents monorepo structure, conventions, port assignments, and architecture for Claude Code context
- [x] **INFRA-07**: `CONTRIBUTING.md` documents branch naming conventions (`feat/collab-*`, `feat/sandbox-*`, `feat/ai-*`) and PR process
- [x] **INFRA-08**: Root `package.json` includes `build:sandbox-images` script that builds `itecify/node-sandbox` and `itecify/python-sandbox`; root `package.json` `overrides` pins `tar-stream` to `^2.2.0` to prevent v3 from breaking `dockerode`'s `putArchive`

### Shared Contracts

- [x] **SHARED-01**: `packages/shared/src/yjs-schema.ts` exports `YDOC_KEYS`, `AISuggestion` interface, and `FileNode` interface exactly as specified
- [x] **SHARED-02**: `packages/shared/src/socket-events.ts` exports `ServerToClientEvents`, `ClientToServerEvents`, `AISocketEvents`, and `SandboxStatus` exactly as specified
- [x] **SHARED-03**: `packages/shared/src/ai-types.ts` exports `AIModel`, `AIServiceRequest`, `AIServiceResponse`, and `AIProviderStatus` exactly as specified
- [x] **SHARED-04**: `packages/shared/src/constants.ts` exports `PORTS`, `SANDBOX`, and `AI_PEER` constants exactly as specified
- [x] **SHARED-05**: `packages/shared` is importable by all apps and packages as a workspace dependency
- [x] **SHARED-06**: `packages/shared/src/socket-events.ts` `ClientToServerEvents` includes `sandbox:run(projectId, files, entrypoint, language)`, `sandbox:stop(projectId)`, and `terminal:resize(cols, rows)` events
- [x] **SHARED-07**: `packages/shared/src/socket-events.ts` `ServerToClientEvents` includes `sandbox:error(projectId, message, stderr?)` event with stderr content for AI error-fix integration

### Authentication

- [x] **AUTH-01**: User can sign in via GitHub OAuth (NextAuth.js v5)
- [x] **AUTH-02**: User session persists across browser refresh
- [x] **AUTH-03**: Unauthenticated users are redirected to login page
- [x] **AUTH-04**: Auth session token is available server-side (RSC) and client-side without duplication
- [x] **AUTH-05**: Auth.js split-config (auth.config.ts + auth.ts) supports Edge Runtime middleware without Prisma import
- [x] **AUTH-06**: Account + VerificationToken Prisma models exist for OAuth flow

### WS Token Bridge

- [x] **WSTK-01**: `/api/auth/ws-token` route mints short-lived HS256 JWT from verified Auth.js session for Hocuspocus consumption

### Project Management

- [x] **PROJ-01**: User can create a new coding project with a name
- [x] **PROJ-02**: User can view a dashboard listing their projects
- [x] **PROJ-03**: Project data (owner, name, created date) is persisted in PostgreSQL via Prisma
- [x] **PROJ-04**: User can open a project and navigate to the editor view at `/editor/[id]`
- [x] **PROJ-05**: User can share a project session via a link (URL contains project ID)

### Real-Time Collaboration

- [x] **COLLAB-01**: Multiple users can open the same project and edit code simultaneously in a shared Monaco Editor
- [x] **COLLAB-02**: Code changes are synchronized in real time via Y.js CRDT on Hocuspocus (port 3001)
- [x] **COLLAB-03**: Y.Doc persists to SQLite via Hocuspocus extension so sessions survive server restart
- [x] **COLLAB-04**: Each file in the project maps to a `Y.Text` entry in `Y.Map("files")` keyed by filename
- [x] **COLLAB-05**: File tree structure is stored in `Y.Array("fileTree")` and reflects the current project file structure
- [x] **COLLAB-06**: User can create, rename, and delete files within the editor; changes propagate to all peers via Y.Doc
- [x] **COLLAB-07**: Y.Doc initialized with default structure (files, fileTree, ai-suggestions, metadata) on first room load

### Presence

- [x] **PRES-01**: Each connected user's cursor position and selection is visible to all other users in the editor
- [x] **PRES-02**: Each user's presence is displayed with a name label and distinct color
- [x] **PRES-03**: User presence is cleaned up (awareness state set to null) on tab close or disconnect

### Sandbox Execution

- [x] **SBOX-01**: User can create a Docker container for a project with a specified language (node or python)
- [ ] **SBOX-02**: User can execute code in the container; output streams back to the frontend in real time via Socket.io (port 3002)
- [x] **SBOX-03**: Sandbox containers are resource-constrained: 256MB memory, 0.5 CPU, 100 PIDs, 30s exec timeout, 15min idle timeout
- [x] **SBOX-04**: User can kill a running sandbox container
- [x] **SBOX-05**: Sandbox status changes (`creating`, `running`, `idle`, `stopped`, `error`) are broadcast to the client via `sandbox:status` event
- [x] **SBOX-06**: Zombie containers are cleaned up automatically (sweeper runs on server startup and idle timeout)
- [x] **SBOX-07**: Container pool pre-warms `SANDBOX_POOL_SIZE` containers per language on server start (default: 2 per language); `acquire()` is synchronous with no `await` between availability check and allocation; waiter queue with 10-second timeout handles pool exhaustion; `drain()` gracefully shuts down all pool containers on server exit

### Terminal

- [x] **TERM-01**: Editor view includes an xterm.js terminal panel connected to the active Docker container
- [x] **TERM-02**: Terminal input (keystrokes) is sent to the container via `terminal:input` Socket.io event
- [x] **TERM-03**: Terminal output (stdout/stderr) is received from the container via `terminal:output` Socket.io event and rendered in xterm.js
- [x] **TERM-04**: Terminal panel can be shown/hidden without destroying the xterm.js instance
- [x] **TERM-05**: Run button component detects language from active file extension (`.ts`/`.js`/`.mjs` -> `node`/`tsx`, `.py` -> `python3`); syncs file content into container via `sandbox:run`; is disabled while execution is in progress and re-enabled on `sandbox:status -> 'idle'`

### AI Peer

- [ ] **AI-01**: AI peer authenticates to Hocuspocus as a named peer and appears in Y.js awareness
- [ ] **AI-02**: AI peer writes code suggestions directly into `Y.Map("ai-suggestions")` as `AISuggestion` objects
- [ ] **AI-03**: AI suggestions are generated via Anthropic Claude API (primary) with Ollama as local fallback
- [ ] **AI-04**: AI streaming responses are wrapped with an AbortController watchdog to prevent indefinite hangs
- [ ] **AI-05**: AI suggestion requests are triggered via `ai:suggest` Socket.io event from the client
- [ ] **AI-06**: AI processing status is broadcast to clients via `ai:status` Socket.io event (`thinking`, `streaming`, `done`, `error`)

### AI Suggestions Panel

- [ ] **AIUI-01**: Editor view includes an AI panel showing all entries in `Y.Map("ai-suggestions")`
- [ ] **AIUI-02**: User can accept an AI suggestion (applies the code change to the relevant `Y.Text` file entry)
- [ ] **AIUI-03**: User can reject/dismiss an AI suggestion (sets status to `rejected` in the Y.Map entry)
- [ ] **AIUI-04**: AI panel displays suggestion metadata: file, line range, model used, timestamp, and status

### Frontend Shell

- [x] **UI-01**: Next.js 15 app uses App Router with route groups: `(auth)`, `(dashboard)`, `editor/[id]`
- [x] **UI-02**: Monaco Editor is loaded via `dynamic(..., { ssr: false })` inside a `'use client'` component
- [x] **UI-03**: shadcn/ui is initialized with at least Button and Card components
- [x] **UI-04**: Editor layout renders three panels: file tree (left), Monaco editor (center), AI panel + terminal (right/bottom)
- [x] **UI-05**: File tabs across editor top — open multiple files, active tab highlighted, close per tab
- [x] **UI-06**: File tree context menu with rename, delete, duplicate

### Integration

- [x] **INTG-01**: `getCurrentFileContent(ydoc, filePath)` utility exported for Dev 2 sandbox integration

### Server Shell

- [x] **SRV-01**: Hocuspocus server runs on port 3001 with no Socket.io — Y.js WebSocket only
- [x] **SRV-02**: Express server runs on port 3002 with Socket.io and REST routes (`/api/*`)
- [x] **SRV-03**: Prisma schema defines User, Project, and Session models compatible with NextAuth.js v5
- [x] **SRV-04**: Standalone test HTML stubs exist: `apps/server/test/sandbox-test.html` and `apps/server/test/ai-test.html`

### Sandbox Docker Images

- [x] **IMG-01**: `packages/sandbox-images/node/Dockerfile` builds a Node.js slim image running as a non-root user
- [x] **IMG-02**: `packages/sandbox-images/python/Dockerfile` builds a Python slim image running as a non-root user
- [x] **IMG-03**: Node.js sandbox image (`itecify/node-sandbox`) includes `typescript`, `tsx`, and `nodemon` globally installed; `CMD` is `["bash"]` for interactive shell
- [x] **IMG-04**: Python sandbox image (`itecify/python-sandbox`) includes `ipython`, `black`, `ruff`, `numpy`, and `requests` installed; `CMD` is `["bash"]` for interactive shell

---

## v2 Requirements

### AI Presence (Dev 3 Scope)

- **PRES-04**: AI peer appears in the presence list with name "iTECify AI" and color `#8b5cf6`

### Multi-Language Execution

- **LANG-01**: User can create a sandbox with additional languages (Go, Rust, Java)
- **LANG-02**: Language selection UI is available in the new project / sandbox creation flow

### Session Persistence & History

- **HIST-01**: AI suggestion history persists across sessions (stored in PostgreSQL, not just Y.Doc)
- **HIST-02**: User can view previous AI suggestions for a project

### Export

- **EXP-01**: User can export a project as a ZIP archive

### Permissions

- **PERM-01**: Project owner can invite collaborators with explicit roles (editor/viewer)
- **PERM-02**: Viewer role can read Y.Doc content but cannot write

### Developer Experience

- **DX-01**: Monaco Editor is configured with TypeScript language service for the open project files
- **DX-02**: Keyboard shortcut (Cmd+S / Ctrl+S) triggers a file save confirmation or auto-save feedback

---

## Out of Scope

| Feature | Reason |
|---------|--------|
| Git integration (commit, branch, PR) | Validated as v1 anti-feature; CodeSandbox is deprecating repo imports April 2026; adds VCS auth + conflict UX complexity. Terminal escape hatch is sufficient. |
| One-click deployment / hosting | Requires CDN, DNS, TLS, billing — none of which is iTECify's core value. Terminal + `npm run deploy` is the v1 answer. |
| Language Server Protocol / full IntelliSense | LSP requires per-language backend server processes and a third port or mux. Monaco's built-in TS/JS workers cover the primary use case. |
| Video/voice calling in-platform | Solved problem (Discord, Meet). No competitive advantage. Adds WebRTC infrastructure and compliance surface. |
| Plugin/extension ecosystem | Premature without a stable core API. No extension points until core is validated. |
| Mobile/tablet editor support | Monaco is not designed for touch. Desktop-only for v1. |
| Turborepo, Lerna, or Nx | Explicit decision: plain npm workspaces for simplicity and reduced onboarding friction. |
| Socket.io on port 3001 | Port 3001 is Hocuspocus-only. y-protocols binary frames are incompatible with Socket.io Engine.IO framing. |
| Per-developer package installation in scaffold | Each dev (dockerode, @anthropic-ai/sdk) installs their own dependencies during their feature work. Scaffold stays minimal. |
| Database migrations in scaffold phase | Dev 1 runs `prisma migrate` after auth models are added. Scaffold creates the schema file only. |

---

## Traceability

*Updated 2026-03-29 — Both v1.1 milestones complete. Dev 1 (feat-collab) phases 5-8 and Dev 2 (feat-sandbox) phases 9-14 merged to main.*

| Requirement | Phase | Status |
|-------------|-------|--------|
| INFRA-01 | Phase 1 | Complete |
| INFRA-02 | Phase 1 | Complete |
| INFRA-03 | Phase 1 | Complete |
| INFRA-04 | Phase 1 | Complete |
| INFRA-05 | Phase 1 | Complete |
| INFRA-06 | Phase 1 | Complete |
| INFRA-07 | Phase 1 | Complete |
| INFRA-08 | Phase 9 | Complete |
| SHARED-01 | Phase 1 | Complete |
| SHARED-02 | Phase 1 | Complete |
| SHARED-03 | Phase 1 | Complete |
| SHARED-04 | Phase 1 | Complete |
| SHARED-05 | Phase 1 | Complete |
| SHARED-06 | Phase 9 | Complete |
| SHARED-07 | Phase 9 | Complete |
| SRV-03 | Phase 1 | Complete |
| SRV-04 | Phase 1 | Complete |
| IMG-01 | Phase 1 | Complete |
| IMG-02 | Phase 1 | Complete |
| IMG-03 | Phase 9 | Complete |
| IMG-04 | Phase 9 | Complete |
| UI-01 | Phase 1 | Complete |
| UI-03 | Phase 1 | Complete |
| AUTH-01 | Phase 5 | Complete |
| AUTH-02 | Phase 5 | Complete |
| AUTH-03 | Phase 5 | Complete |
| AUTH-04 | Phase 5 | Complete |
| AUTH-05 | Phase 5 | Complete |
| AUTH-06 | Phase 5 | Complete |
| WSTK-01 | Phase 5 | Complete |
| PROJ-01 | Phase 8 | Complete |
| PROJ-02 | Phase 8 | Complete |
| PROJ-03 | Phase 8 | Complete |
| PROJ-04 | Phase 8 | Complete |
| PROJ-05 | Phase 8 | Complete |
| COLLAB-01 | Phase 7 | Complete |
| COLLAB-02 | Phase 6 | Complete |
| COLLAB-03 | Phase 6 | Complete |
| COLLAB-04 | Phase 6 | Complete |
| COLLAB-05 | Phase 6 | Complete |
| COLLAB-06 | Phase 7 | Complete |
| COLLAB-07 | Phase 6 | Complete |
| PRES-01 | Phase 7 | Complete |
| PRES-02 | Phase 7 | Complete |
| PRES-03 | Phase 7 | Complete |
| SRV-01 | Phase 6 | Complete |
| SRV-02 | Phase 12 | Complete |
| UI-02 | Phase 7 | Complete |
| UI-04 | Phase 7 | Complete |
| UI-05 | Phase 7 | Complete |
| UI-06 | Phase 7 | Complete |
| INTG-01 | Phase 7 | Complete |
| SBOX-01 | Phase 10 | Complete |
| SBOX-02 | Phase 10 | Pending |
| SBOX-03 | Phase 10 | Complete |
| SBOX-04 | Phase 10 | Complete |
| SBOX-05 | Phase 10 | Complete |
| SBOX-06 | Phase 11 | Complete |
| SBOX-07 | Phase 11 | Complete |
| TERM-01 | Phase 13 | Complete |
| TERM-02 | Phase 13 | Complete |
| TERM-03 | Phase 13 | Complete |
| TERM-04 | Phase 13 | Complete |
| TERM-05 | Phase 13 | Complete |
| AI-01 | Phase TBD (Dev 3 milestone) | Pending |
| AI-02 | Phase TBD (Dev 3 milestone) | Pending |
| AI-03 | Phase TBD (Dev 3 milestone) | Pending |
| AI-04 | Phase TBD (Dev 3 milestone) | Pending |
| AI-05 | Phase TBD (Dev 3 milestone) | Pending |
| AI-06 | Phase TBD (Dev 3 milestone) | Pending |
| AIUI-01 | Phase TBD (Dev 3 milestone) | Pending |
| AIUI-02 | Phase TBD (Dev 3 milestone) | Pending |
| AIUI-03 | Phase TBD (Dev 3 milestone) | Pending |
| AIUI-04 | Phase TBD (Dev 3 milestone) | Pending |

**Coverage:**
- v1 requirements defined: 61 total
- Dev 1 (Phases 5-8) complete: AUTH-01–06, WSTK-01, PROJ-01–05, COLLAB-01–07, PRES-01–03, SRV-01, UI-02, UI-04–06, INTG-01 (28)
- Dev 2 (Phases 9-14) complete: INFRA-08, SHARED-06–07, IMG-03–04, SRV-02, SBOX-01, SBOX-03–07, TERM-01–05 (16, SBOX-02 pending)
- Phase 1 complete: INFRA-01–07, SHARED-01–05, SRV-03–04, IMG-01–02, UI-01, UI-03 (16)
- Dev 3 scope (future): AI-01–06, AIUI-01–04 (10)
- Unmapped: 0

---
*Requirements defined: 2026-03-28*
*Last updated: 2026-03-29 — Traceability updated for merged state; Dev 1 (Phases 5-8) and Dev 2 (Phases 9-14) both complete*
