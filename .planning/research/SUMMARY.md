# Project Research Summary

**Project:** iTECify
**Domain:** Real-time collaborative AI-powered coding sandbox
**Researched:** 2026-03-28
**Confidence:** HIGH

## Executive Summary

iTECify is a novel product category: a browser-based collaborative coding sandbox where an AI agent participates as a first-class Y.js peer — not a sidebar or an async assistant, but a named collaborator whose cursor is visible, whose writes are subject to CRDT conflict resolution alongside human edits, and whose suggestions appear in a shared document map that every connected client observes in real time. No direct competitor (CodeSandbox, Replit, StackBlitz) offers this pattern. The closest analogues run AI asynchronously or via REST, which places them outside the real-time collaboration graph. The core thesis is that putting AI inside the CRDT removes the latency mismatch between human and AI edits, and makes the AI's intent visible to all collaborators simultaneously.

The recommended architecture is a monorepo with two server processes: Hocuspocus on port 3001 handles all Y.js CRDT synchronization and document awareness; Express + Socket.io on port 3002 handles terminal I/O, Docker container orchestration, and AI event routing. These two protocols — raw binary Y.js WebSocket frames and Socket.io's Engine.IO framing — are binary-incompatible and cannot share a port. The AI peer (`packages/ai-peer`) connects to Hocuspocus via `openDirectConnection()` and writes to a dedicated `ai-suggestions` Y.Map, which is broadcast to all connected clients without any additional event infrastructure. Docker sandboxes are ephemeral per session with hard resource limits (256MB / 0.5 CPU / 100 PIDs / 30s exec). The stack is well-researched and version-pinned; the main complexity is not in any individual technology but in the integration surface between five concurrent systems.

The highest-risk area is the Y.js ecosystem, which is in active version flux. Several packages have release candidates that require `@y/y` (the unreleased rebranded yjs), which is incompatible with all current stable tooling. The safe path is to pin `yjs@^13.6.15` across the entire monorepo via an npm `overrides` field and use only the stable (non-RC) releases of every Y.js-adjacent package. The second-highest risk is the integration phase: three developers work in parallel across collaboration, sandbox, and AI branches, and the `packages/shared` contracts (Y.Doc key names, Socket.io event names, type shapes) are the single coordination mechanism. Shared contracts must be locked before any cross-package code is written, or merge conflicts on type definitions will block the integration milestone.

---

## Key Findings

### Recommended Stack

The stack is a TypeScript-first monorepo with npm workspaces (no Turborepo). Next.js 15 with App Router and React 18 serves the frontend; Monaco Editor with the y-monaco binding provides real-time collaborative editing; Hocuspocus 3.x provides the Y.js collaboration server with SQLite persistence; Express 4.x + Socket.io 4.8 provide the event bus and Docker orchestration layer; Prisma 6 + PostgreSQL 16 handle relational data. The `@anthropic-ai/sdk@^0.80` and `ollama@^0.6` packages implement the AI peer with local fallback.

**Core technologies:**

- **Next.js 15 + React 18**: Frontend framework — React 19 is excluded due to peer dep conflicts with `@monaco-editor/react@4.6.0`
- **yjs@^13.6.15** (pinned via npm overrides): CRDT engine — must be a single instance across all workspaces; version flux in ecosystem makes pinning critical
- **@hocuspocus/server@^3** (stable, not 4.0.0-rc.0): Y.js WebSocket server — v3 contains fixes for silent auth failure on reconnect and memory leak on document unload
- **y-monaco@^0.1.6**: Monaco↔Y.Text binding — handles undo/redo and cursor awareness correctly; manual binding is error-prone
- **@hocuspocus/extension-sqlite**: Y.Doc persistence — zero-config; must use a file path (never `:memory:`), with WAL mode enabled
- **Express 4.x + socket.io@^4.8.3**: Event bus for terminal I/O, sandbox orchestration, and AI notifications — Socket.io ships its own types; no `@types/socket.io` needed
- **dockerode@^4**: Docker container lifecycle — PTY-attach pattern for terminal streaming; must implement container registry + sweeper for cleanup
- **Prisma@^6 + PostgreSQL 16**: Relational persistence for users, projects, sessions — Y.Doc binary state goes to SQLite only
- **next-auth@beta (v5)**: App Router authentication — v4 is incompatible with App Router; v5 requires `AUTH_SECRET` env var (not `NEXTAUTH_SECRET`) and `@auth/prisma-adapter` (not `@next-auth/prisma-adapter`)
- **@anthropic-ai/sdk@^0.80 + ollama@^0.6**: AI inference — Ollama is the local/offline fallback; streaming must use AbortController watchdog
- **tailwindcss@3.4 + shadcn/ui**: Styling — Tailwind v4 is incompatible with current stable shadcn/ui components
- **@xterm/xterm@^5.5**: Terminal emulator — scoped package; the unscoped `xterm` is deprecated

**Critical version constraints:** Do not use `@hocuspocus/server@4.0.0-rc.0`, `y-websocket@4.0.0-rc.1`, `react@19`, `tailwindcss@4`, or `@next-auth/prisma-adapter`. Do not use Turbopack (`next dev --turbopack`); Monaco Editor is broken with it.

---

### Expected Features

The MVP delivers the AI-as-peer differentiator alongside all table-stakes features users expect from a collaborative coding sandbox. The feature dependency graph is clear: authentication and project persistence underpin everything; real-time co-editing requires auth and Hocuspocus; AI-as-peer requires co-editing; terminal requires both Docker and Socket.io.

**Must have (table stakes):**
- Multi-file Monaco editor with Y.js co-editing — the core product promise
- User presence: visible cursors and avatar labels for all peers (including AI actor)
- File tree navigation (create, rename, delete)
- Integrated terminal with Docker execution — without it the "sandbox" claim is false
- Authentication (GitHub OAuth) + project persistence across sessions
- Shareable session link with owner/editor/viewer permissions
- TypeScript/JavaScript syntax highlighting and basic autocomplete via Monaco built-in workers

**Should have (differentiators):**
- AI as Y.js peer — writes directly to shared Y.Doc, visible to all collaborators in real time — this is iTECify's core differentiation; no competitor offers this
- AI suggestions panel showing `ai-suggestions` Y.Map content with accept/dismiss UI
- Local AI fallback via Ollama — enables development without API keys; unique among competitors
- Hard-coded sandbox resource limits (256MB / 0.5 CPU / 100 PIDs / 30s) — more transparent than Replit/CodeSandbox
- Structured AI chat stored in shared Y.Map — suggestions are collaborative state, not plain text blobs

**Defer (v2+):**
- Git integration (commit/branch/PR) — complex VCS surface; CodeSandbox is deprecating its own repo-based workflow
- Language Server Protocol / full IntelliSense for non-TS/JS — high cost, niche benefit until v1 is validated
- One-click deployment — requires hosting infrastructure unrelated to core value
- Plugin/extension API — premature without a stable core API
- Mobile/tablet view — Monaco is not designed for touch input

---

### Architecture Approach

The system is structured as a three-process architecture: Next.js frontend (port 3000), Hocuspocus collaboration server (port 3001), and Express + Socket.io event server (port 3002). The two server ports are non-negotiable — the protocols are binary-incompatible and sharing a port requires a custom HTTP upgrade router that is fragile and untested. The AI peer (`packages/ai-peer`) is a long-running process that connects to Hocuspocus via `openDirectConnection()`, reads the live Y.Doc, and writes to `Y.Map("ai-suggestions")`. All integration contracts (Y.Doc key names, Socket.io event names, type shapes, timeout constants) live in `packages/shared`, which is the coordination mechanism for three parallel developers.

**Major components:**
1. **apps/web** (Next.js 15) — UI shell: Monaco editor, xterm.js terminal, AI panel, auth session
2. **apps/server / collab-server** (Hocuspocus, port 3001) — Y.js CRDT WebSocket server; SQLite persistence; awareness broadcast; auth token validation
3. **apps/server / event-server** (Express + Socket.io, port 3002) — Terminal I/O relay, Docker container orchestration via dockerode, AI event bus, REST API for project/user data
4. **packages/ai-peer** — AI-as-Y.js-peer process; connects to Hocuspocus via `openDirectConnection()`; calls Anthropic Claude API or Ollama fallback; writes to `Y.Map("ai-suggestions")`
5. **packages/shared** — TypeScript integration contracts only (no runtime code); compiled before all other packages; single source of truth for cross-package types and constants
6. **packages/sandbox-images** — Dockerfiles for execution environments (Node, Python, Go); built independently
7. **PostgreSQL + Prisma** — Users, projects, sessions; never stores Y.Doc binary blobs
8. **SQLite (Hocuspocus extension)** — Y.Doc binary state only; WAL mode required; file path always required

**Key patterns:**
- Two-port WebSocket separation (ports 3001/3002) — hard constraint
- AI as Y.js peer via `openDirectConnection()` — not REST PATCH
- Shared TypeScript contracts as coordination mechanism — `packages/shared` is locked before other packages are scaffolded
- PTY-attached Docker container per session with container registry + sweeper for lifecycle management

---

### Critical Pitfalls

1. **Y.js awareness ghost cursors + memory leak** — Call `provider.awareness.setLocalState(null)` on `beforeunload` and on React component unmount. Use Hocuspocus v3+ and y-protocols >= 1.0.2 where the Awareness destroy-on-disconnect fix is in place. Never store `awareness.getStates()` in React state. Address in: Collab/Editor phase.

2. **Monaco Editor breaks Next.js SSR build** — Wrap all Monaco components with `dynamic(() => import(...), { ssr: false })` inside a `'use client'` component. Do not use Turbopack. This must be the very first pattern established when the editor component is introduced. Address in: Scaffold phase.

3. **Hocuspocus auth fails silently on reconnect** — Pin `@hocuspocus/server@^3` (fixed in v3). Pass `token` as an async function (re-evaluated on each reconnect) in `HocuspocusProvider`. Use NextAuth `decode()` in the `onAuthenticate` hook, not `jwt.verify()`. Address in: Collab/Editor phase.

4. **Docker zombie containers and resource exhaustion** — Implement a container registry on first container create; call `container.stop()` + `container.remove({ force: true })` on Socket.io `disconnect`. Add a background sweeper at 60-second intervals. Use `autoRemove: true` in `createContainer` options. Address in: Sandbox phase.

5. **AI Y.Doc CRDT corruption from clientID reuse** — AI peer must use `HocuspocusProvider` (or `openDirectConnection`) as a named peer, never a local `Y.Doc` with manual sync. Wrap all AI writes in `ydoc.transact()` — never insert token-by-token in a loop. Write partial AI output only to `ai-suggestions` Y.Map, never directly to the `files` Y.Map. Recovery from corrupted Y.Doc is impossible without deleting the document from SQLite. Address in: AI phase.

6. **npm workspaces TypeScript resolution breaks at runtime** — Set `"moduleResolution": "node16"` (not `"node"`) in server packages. Declare explicit `exports` maps in `packages/shared/package.json` for every entry point. Enable TypeScript project references (`composite: true`). Address in: Scaffold phase — must be correct before any cross-package imports are written.

7. **NextAuth v5 breaking changes** — Use `AUTH_SECRET` (not `NEXTAUTH_SECRET`). Use `@auth/prisma-adapter` (not `@next-auth/prisma-adapter`). Use split-config pattern: `auth.config.ts` (no Prisma, edge-safe) imported by middleware; `auth.ts` (with Prisma adapter) imported by route handlers. Address in: Scaffold phase.

8. **Anthropic Claude streaming hangs indefinitely** — Wrap every streaming call with an `AbortController` watchdog (90-second idle threshold). Abort the stream immediately when the Socket.io client disconnects. Address in: AI phase.

---

## Implications for Roadmap

Based on the component dependency graph from ARCHITECTURE.md and the feature dependency tree from FEATURES.md, a natural 5-phase structure emerges. The first two phases are serial and must be complete before parallel work can begin; phases 3 and 4 can be developed in parallel across developer branches.

### Phase 1: Monorepo Scaffold and Integration Contracts

**Rationale:** `packages/shared` is a Level-0 dependency — every other package imports from it. The TypeScript resolution configuration (exports maps, moduleResolution, project references) must be correct before any cross-package imports are written. Fixing it retroactively requires touching every import statement across all packages. NextAuth v5 and Monaco SSR patterns must also be established here to prevent cascading build failures in later phases.

**Delivers:** A working monorepo skeleton with all workspaces, TypeScript project references, shared contracts (YDOC_KEYS, SOCKET_EVENTS, AISuggestion type, sandbox constants), Next.js 15 app shell, Hocuspocus server stub, Express + Socket.io server stub, PostgreSQL schema + Prisma migrations, NextAuth v5 wired with GitHub OAuth, and docker-compose.yml for dev.

**Addresses (features):** Authentication/user accounts, project persistence foundation.

**Avoids (pitfalls):** npm workspaces TypeScript resolution break (Pitfall 7), NextAuth v5 breaking changes (Pitfall 8), Monaco SSR crash (Pitfall 2 — establish the `dynamic()` pattern at scaffold time).

**Research flag:** Standard patterns. No deeper research needed — all patterns are well-documented in STACK.md and PITFALLS.md.

---

### Phase 2: Real-Time Collaboration Core (Dev 1)

**Rationale:** Real-time co-editing is the product's primary value proposition and the dependency for both the AI peer and user presence. It must be proven working before adding terminal or AI complexity. The Y.js awareness + cursor rendering and Hocuspocus auth-on-reconnect fix must land in this phase before the codebase grows.

**Delivers:** Monaco Editor with y-monaco binding connected to Hocuspocus on port 3001; Y.js awareness with visible cursors and avatar labels for all connected peers; Hocuspocus SQLite persistence with WAL mode and file path; Hocuspocus auth via dynamic NextAuth JWT token function; file tree management (create/rename/delete files mapped to Y.Array); shareable session link with owner/editor/viewer permissions.

**Addresses (features):** Real-time co-editing, user presence, file tree navigation, shareable session link, permission model.

**Avoids (pitfalls):** Y.js awareness ghost cursors (Pitfall 1), Hocuspocus auth reconnect failure (Pitfall 3), Hocuspocus SQLite memory leak (Pitfall 4).

**Research flag:** Complex integration. This phase involves the Y.js + Hocuspocus + Monaco binding which has known subtle bugs. PITFALLS.md covers the known failure modes. No additional research needed beyond what is documented; careful implementation against the "Looks Done But Isn't" checklist is required.

---

### Phase 3: Docker Sandbox and Terminal (Dev 2)

**Rationale:** Code execution is table stakes for a "sandbox" product — without it the platform is just a collaborative editor. This phase can be developed in parallel with Phase 2 because the integration contract (Socket.io events in `packages/shared`) is locked in Phase 1. Dev 2 owns the sandbox-images Dockerfiles and the dockerode container lifecycle.

**Delivers:** Docker container per session via dockerode with hard resource limits (256MB / 0.5 CPU / 100 PIDs / 30s exec / 15min idle); PTY attach for terminal I/O; xterm.js terminal in the frontend connected via Socket.io; container registry + background sweeper for zombie container prevention; Node.js and Python sandbox images; run button wired to Docker exec.

**Addresses (features):** Integrated terminal, live code execution, output/console panel, sandboxed execution with hard resource limits, multiple language support (Node + Python at minimum).

**Avoids (pitfalls):** Docker zombie containers and resource exhaustion (Pitfall 5), Socket.io + CORS misconfiguration (Pitfall 9).

**Research flag:** Standard patterns. The dockerode + xterm.js + Socket.io PTY attach pattern is well-documented. The container lifecycle management (registry + sweeper) is straightforward to implement against the spec in PITFALLS.md.

---

### Phase 4: AI Peer Integration (Dev 3)

**Rationale:** The AI peer is iTECify's core differentiator and the highest-complexity integration. It requires both Phase 2 (Y.Doc must exist and be stable) and the `ai-types.ts` contract from Phase 1. Dev 3 can work on the `packages/ai-peer` internals during Phase 2/3 but cannot wire to a live Y.Doc until Phase 2 is complete.

**Delivers:** AI peer process connecting to Hocuspocus via `openDirectConnection()`; reads live Y.Doc `files` Y.Map; debounce (500ms) on Y.Text changes; Anthropic Claude API call with full file context; Ollama local fallback when `ANTHROPIC_API_KEY` is unset; writes AISuggestion objects to `Y.Map("ai-suggestions")` in a single `ydoc.transact()` per suggestion; AbortController watchdog on streaming calls; AI panel in frontend consuming `ai-suggestions` Y.Map with accept/dismiss UI; AI actor's cursor visible via Y.js awareness (`isAI: true` in awareness state).

**Addresses (features):** AI as Y.js peer, AI suggestions panel, local AI fallback (Ollama), structured AI chat integrated into shared Y.Doc.

**Avoids (pitfalls):** Y.Doc CRDT corruption from AI clientID reuse (Pitfall 6), Anthropic streaming hang (Pitfall 10), `io.emit()` targeted event mistake (performance traps table).

**Research flag:** Needs phase research. The `openDirectConnection()` pattern for the AI peer is novel and sparsely documented. The interaction between AI writes (via direct connection) and human edits (via WebSocket) under concurrent load has no established reference implementation. Recommend a focused research spike on the `openDirectConnection` API surface and its behavior under concurrent document access before starting this phase.

---

### Phase 5: Integration, Polish, and Launch Readiness

**Rationale:** After all three feature branches are independently working, a dedicated integration phase is needed to verify the five-component system works correctly end-to-end, address the cross-cutting concerns (CORS between all three ports, token sharing between Hocuspocus and Socket.io, reconnect handling), and deliver production-readiness.

**Delivers:** Cross-service CORS and auth verified (Socket.io port 3002 CORS, Hocuspocus port 3001 token auth, shared NextAuth session); Socket.io targeted `socket.emit()` (not `io.emit()`) for all user-scoped events; AI `ai:writing` awareness state for UX signaling; Hocuspocus reconnect banner ("Reconnecting…"); Socket.io terminal output buffering on reconnect; security hardening (Docker `no-new-privileges`, non-root user, network isolation); CLAUDE.md, CONTRIBUTING.md, .env.example; end-to-end smoke test covering the "Looks Done But Isn't" checklist from PITFALLS.md.

**Addresses (features):** All table-stakes features now integrated and verified; UX completeness.

**Avoids (pitfalls):** Socket.io / Hocuspocus CORS + auth (Pitfall 9), security mistakes (security mistakes table), UX pitfalls (UX pitfalls table).

**Research flag:** Standard patterns. Integration and polish work is straightforward given the detailed "Looks Done But Isn't" checklist in PITFALLS.md. No additional research needed.

---

### Phase Ordering Rationale

- **Phase 1 must be serial:** All other phases import from `packages/shared`. The TypeScript resolution configuration must be correct from day one; every subsequent package build depends on it.
- **Phase 2 before Phase 4:** The AI peer writes to a live Y.Doc — it cannot be meaningfully developed without a working Hocuspocus instance and a stable Y.Doc schema.
- **Phases 2 and 3 can overlap:** They share no runtime dependency on each other; they only share the Phase 1 contracts. Dev 1 and Dev 2 can work in parallel after Phase 1.
- **Phase 4 after Phase 2:** The `openDirectConnection()` API requires a running Hocuspocus instance with a stable document. Dev 3 can scaffold `packages/ai-peer` internals during Phases 2 and 3 but cannot complete integration until Phase 2 delivers a working Y.Doc.
- **Phase 5 is always last:** Cross-cutting integration, CORS, and reconnect hardening require all services to be independently working before they can be tested together.

### Research Flags

Phases likely needing deeper research during planning:
- **Phase 4 (AI Peer):** The `openDirectConnection()` pattern for server-side AI writes to a live Y.Doc is documented in the Hocuspocus source but has no established reference implementation for the AI-as-peer use case. Recommend a targeted research spike on concurrent direct-connection writes under human edit load before writing production code.

Phases with standard patterns (skip research-phase):
- **Phase 1 (Scaffold):** All patterns are explicitly documented in STACK.md with version-pinned commands and config examples. PITFALLS.md covers the common mistakes. No new research needed.
- **Phase 2 (Collaboration):** Y.js + Hocuspocus + Monaco is a known integration path. The pitfalls are documented. Implement carefully against the checklist.
- **Phase 3 (Sandbox):** dockerode + PTY + xterm.js + Socket.io is a documented pattern with reference implementations cited in ARCHITECTURE.md sources.
- **Phase 5 (Integration):** Cross-cutting concerns are all enumerated in PITFALLS.md with specific code patterns.

---

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | All versions verified against npm and GitHub repos. Version compatibility matrix explicitly tested. RC packages identified and excluded. |
| Features | MEDIUM-HIGH | Competitor features verified against official docs (March 2026). AI-as-peer pattern has no direct competitor analogue — differentiation claim is based on architectural analysis, not market validation. |
| Architecture | HIGH | Two-port split is verified against Socket.io protocol specs and Hocuspocus source. `openDirectConnection()` API is documented in Hocuspocus source. Data flow diagrams are derived from official package documentation. |
| Pitfalls | HIGH | All 10 critical pitfalls verified against GitHub issue trackers with issue numbers. Recovery strategies and warning signs are confirmed from official sources. |

**Overall confidence:** HIGH

### Gaps to Address

- **AI peer `openDirectConnection()` under concurrent load:** The behavior of multiple simultaneous direct connections (one AI peer + 3 human WebSocket clients) to the same Hocuspocus document under concurrent writes is not documented in official sources. This is the single area where production behavior cannot be predicted from documentation alone. Address during Phase 4 planning with a focused spike.
- **SQLite WAL mode + Hocuspocus extension API:** Enabling WAL mode requires a raw SQL pragma call after the SQLite extension initializes. The mechanism for running this via Hocuspocus hooks is not directly documented; it requires implementation against the `onListen` hook. Validate during Phase 2.
- **Ollama local fallback switching logic:** The FEATURES.md specifies Ollama as a fallback when `ANTHROPIC_API_KEY` is unset, but the integration contract for switching between providers at runtime (e.g., mid-session if API fails) is not defined. Define this in `packages/ai-peer` internals during Phase 4 planning.
- **Container pre-warming at scale:** ARCHITECTURE.md notes that at ~10 concurrent sessions, Docker cold-start latency (~300-500ms) becomes noticeable. Pre-warming is not in scope for v1 but should be flagged as a Phase 5 / v1.x item if testing reveals this is user-perceptible.

---

## Sources

### Primary (HIGH confidence)

- [y-websocket issue #47 — WSSharedDoc memory leak](https://github.com/yjs/y-websocket/issues/47) — awareness cleanup
- [y-websocket GitHub releases](https://github.com/yjs/y-websocket/releases) — version compatibility
- [Hocuspocus server package.json](https://github.com/ueberdosis/hocuspocus/blob/main/packages/server/src/Hocuspocus.ts) — `openDirectConnection()` API
- [Hocuspocus issue #566](https://github.com/ueberdosis/hocuspocus/issues/566) + [#813](https://github.com/ueberdosis/hocuspocus/issues/813) — auth reconnect failure
- [Hocuspocus issue #846 — Memory leak / doc not unloaded](https://github.com/ueberdosis/hocuspocus/issues/846)
- [Auth.js v5 Migration Guide](https://authjs.dev/getting-started/migrating-to-v5) — v4→v5 breaking changes
- [Auth.js Edge Compatibility Guide](https://authjs.dev/guides/edge-compatibility) — split config pattern
- [vercel/next.js issue #72613 — Monaco + Turbopack](https://github.com/vercel/next.js/issues/72613) — SSR/Turbopack incompatibility
- [Socket.IO protocol specification](https://github.com/socketio/socket.io-protocol) — two-port rationale
- [y-protocols PROTOCOL.md](https://github.com/yjs/y-protocols/blob/master/PROTOCOL.md) — binary framing details
- [@anthropic-ai/sdk npm](https://www.npmjs.com/package/@anthropic-ai/sdk) — v0.80.0 latest
- [socket.io npm](https://www.npmjs.com/package/socket.io) — v4.8.3 latest
- [Docker Docs — Resource Constraints](https://docs.docker.com/engine/containers/resource_constraints/) — sandbox limits

### Secondary (MEDIUM confidence)

- [Hocuspocus SQLite docs](https://tiptap.dev/docs/hocuspocus/server/extensions/sqlite) — WAL mode configuration approach
- [@monaco-editor/react compatibility](https://www.npmpeer.dev/packages/@monaco-editor/react/compatibility) — React 18 vs 19 peer deps
- [shadcn/ui Next.js install](https://ui.shadcn.com/docs/installation/next) — Tailwind v3 requirement
- [CodeSandbox collaboration docs](https://codesandbox.io/docs/learn/repositories/collaborate-share) — competitor feature baseline
- [Replit collaboration page](https://replit.com/collaboration) — competitor feature baseline
- [StackBlitz WebContainers](https://blog.stackblitz.com/posts/introducing-webcontainers/) — competitor feature baseline
- [HackerNoon — CRDTs vs OT](https://hackernoon.com/crdts-vs-operational-transformation-a-practical-guide-to-real-time-collaboration) — CRDT choice validation

### Tertiary (LOW confidence)

- [anthropic-sdk-typescript issue #867](https://github.com/anthropic/anthropic-sdk-typescript/issues/867) — streaming idle timeout (open issue as of research date; workaround is implemented regardless)
- [microsoft/TypeScript #54359](https://github.com/microsoft/TypeScript/issues/54359) — exports field resolution gap (documents the risk; fix is in configuration)

---
*Research completed: 2026-03-28*
*Ready for roadmap: yes*
