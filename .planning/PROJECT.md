# iTECify

## What This Is

iTECify is a real-time collaborative AI-powered coding sandbox. Multiple developers and an AI agent collaborate simultaneously in a shared code editor, with live code execution running in isolated Docker containers. It is a web platform targeting development teams who want a shared, intelligent coding environment.

## Core Value

Real-time multi-user code collaboration with live, sandboxed execution — where an AI peer participates as a first-class collaborator, not just a sidebar tool.

## Current Milestone: v1.2 AI Peer Integration

**Goal:** Implement the AI as a first-class Y.js collaborator — connecting to Hocuspocus as a peer, streaming suggestions into Y.Map("ai-suggestions"), and providing a full suggestion/chat UI independent of Dev 1 and Dev 2.

**Target features:**
- AI Service Layer: Claude streaming provider (Anthropic-only; Ollama descoped per D-01), AsyncGenerator interface
- Prompt templates: generate, fix, explain
- AIPeer class: server-side y-websocket client with awareness state (name, color, isAI)
- PeerManager: lazy per-room AIPeer lifecycle
- Express routes + Socket.io events on port 3002
- SuggestionPanel: Y.Map observer, accept/edit/reject cards
- ChatSidebar: streaming chat UI with Zustand store
- ModelSelector: provider availability display
- Standalone test page at /ai-test (no React build step)

**Contract extensions needed (team agreement):**
- `AISuggestion` in yjs-schema.ts: add `explanation`, `author` fields; update `model` values to include `claude-sonnet-4-20250514`
- `AIModel` in ai-types.ts: add `claude-sonnet-4-20250514`, retain `ollama-local`

---

## Previous State: Both v1.1 Milestones Complete

**Developer 1 (feat-collab) — Phases 5–8:** Delivered the full collaborative code editor experience — Hocuspocus backend, Monaco+Y.js editor, file system, auth, and presence.

**Developer 2 (feat-sandbox) — Phases 9–14:** Delivered the complete Docker sandbox execution pipeline — from container lifecycle management through real-time bidirectional terminal I/O.

**Phase 14 complete (2026-03-29):** End-to-end validation done. `/sandbox-test` page (SandboxTestShell: no-auth, no Monaco, no Hocuspocus) validated Node.js and Python execution through the full pipeline. UAT-1 (no-auth page load), UAT-2 (Node.js exec), UAT-3 (Python exec) passed. UAT-4 (infinite loop timeout) deferred to post-merge.

**Phase 08 complete (2026-03-29):** Dashboard and project management. All v1.1 Collaborative Editor Core phases (5-8) complete.

**Both branches merged to main (2026-03-29).**

**Delivered features across both milestones:**
- Hocuspocus server with SQLite persistence and JWT auth (port 3001)
- Monaco Editor with Y.js CRDT collaboration (multi-cursor, real-time sync)
- File tree sidebar with full CRUD via Y.js transactions
- NextAuth.js v5 with GitHub OAuth, protected routes, dashboard
- User presence system (avatars, colored cursors, awareness)
- Docker sandbox images with dev tools (Node.js 20 + Python 3.12, non-root)
- SandboxManager: container create/start/destroy via dockerode with hard resource limits (256MB, 0.5 CPU, 100 PIDs)
- Code executor: writeFiles (putArchive), executeWithTimeout (30s AbortController), streaming stdout/stderr
- Container pool: pre-warm 2 containers/language on server start, 15-min idle timeout
- Express + Socket.io server (port 3002): all sandbox/terminal events, project room broadcast
- Bidirectional terminal: persistent bash session per container (stdin+stdout)
- Terminal React component: xterm.js with fit + web-links addons, VS Dark theme, status bar
- Run button: language detection (JS/TS/MJS -> node, .py -> python), file sync -> execute flow
- Standalone test page (/sandbox-test): full pipeline test without auth

## Requirements

### Validated

- [x] Monorepo scaffold with npm workspaces (web + server apps, shared + ai-peer + sandbox-images packages) — *Validated in Phase 01: monorepo-scaffold-and-integration-contracts*
- [x] Integration contracts (packages/shared/src): yjs-schema.ts, socket-events.ts, ai-types.ts, constants.ts — *Validated in Phase 01*
- [x] Next.js 15 (App Router) frontend with Tailwind CSS + shadcn/ui initialized (Button, Card) — *Validated in Phase 01*
- [x] PostgreSQL + Prisma schema (User, Project, Session models) — *Validated in Phase 01*
- [x] docker-compose.yml for dev environment (postgres + all services) — *Validated in Phase 01*
- [x] CLAUDE.md, CONTRIBUTING.md, .env.example — *Validated in Phase 01*
- [x] Hocuspocus collaboration server (port 3001) with SQLite persistence and JWT auth — *Validated in Phase 06: hocuspocus-server*
- [x] Y.Doc initialization with default structure (files, fileTree, ai-suggestions, metadata) — *Validated in Phase 06: hocuspocus-server*
- [x] Monaco Editor integration with Y.js CRDT collaboration (y-monaco, y-websocket client -> port 3001) — *Validated in Phase 07: collaborative-editor-file-system-and-presence*
- [x] Multi-cursor awareness with colored cursors and name tooltips — *Validated in Phase 07*
- [x] Presence bar showing connected user avatars — *Validated in Phase 07*
- [x] File tree sidebar reading/writing Y.Array("fileTree") with full CRUD — *Validated in Phase 07*
- [x] File tabs with multi-file open/switch/close — *Validated in Phase 07*
- [x] NextAuth.js v5 authentication with GitHub OAuth (JWT strategy) — *Validated in Phase 05: auth-foundation-and-ws-token-bridge*
- [x] Protected editor routes with middleware redirect — *Validated in Phase 05: auth-foundation-and-ws-token-bridge*
- [x] Dashboard page with project listing and creation — *Validated in Phase 08: dashboard-and-project-management*
- [x] Editor layout with placeholder panels for terminal (Dev 2) and AI (Dev 3) — *Validated in Phase 07*
- [x] Express + Socket.io event server (port 3002) for terminal, sandbox, and AI events — *Validated in Phase 12: express-and-socket-io-server*
- [x] Docker sandbox execution via dockerode — SandboxManager (create/destroy with HostConfig lockdown) and CodeExecutor (writeFiles via tar-stream, executeWithTimeout async generator) — *Validated in Phase 10*
- [x] Container pool: pre-warm 2 containers/language on server start, 15-min idle timeout (SANDBOX_POOL_SIZE) — *Validated in Phase 11: container-pool*
- [x] Node.js sandbox image ships with typescript, tsx, nodemon globally installed — *Validated in Phase 09*
- [x] Python sandbox image ships with ipython, black, ruff, numpy, requests installed — *Validated in Phase 09*
- [x] Root  script builds itecify/node-sandbox and itecify/python-sandbox — *Validated in Phase 09*
- [x] Run button component with language detection (JS/TS/MJS -> node, .py -> python), sandbox:run emission — *Validated in Phase 13: frontend-terminal-components*
- [x] Terminal React component: xterm.js with fit + web-links addons, VS Dark theme, show/hide without destroying instance — *Validated in Phase 13: frontend-terminal-components*

### Validated (v1.2 AI Peer Integration)

- [x] Shared type contracts extended for AI peer milestone (AIModel union, AISuggestion optional fields, AwarenessState, ai:status with projectId) — *Validated in Phase 15: shared-contracts-and-package-installation*
- [x] packages/ai-peer runtime dependencies installed (@anthropic-ai/sdk, @hocuspocus/provider, ws, yjs, @types/ws) — *Validated in Phase 15*
- [x] AnthropicProvider streaming AsyncGenerator, AIProviderError hierarchy (429/529 typed), prompt templates (generate/fix/explain, 8000-char cap), GET /api/ai/status endpoint — *Validated in Phase 16: ai-service-layer*

### Validated (v1.2 AI Peer Integration — cont.)

- [x] AIPeer class: server-side HocuspocusProviderWebsocket peer with awareness `isAI: true`, incremental token streaming into Y.Map("ai-suggestions"), acceptSuggestion (char-offset insert + ydoc.transact), rejectSuggestion — *Validated in Phase 17: aipeer-peermanager-and-express-ai-routes*
- [x] PeerManager: promise-keyed dedup, awareness-based human count, 30s idle teardown per room, destroyAll for shutdown — *Validated in Phase 17*
- [x] Express AI Socket.io handler (ai:suggest, ai:status events) and HTTP routes (POST /api/ai/suggest|accept|reject) wired with service JWT and PeerManager — *Validated in Phase 17*

### Validated (v1.2 AI Peer Integration — Phase 18)

- [x] SuggestionPanel: Y.Map observer, sorted suggestion cards with syntax highlighting, Accept/Reject POST calls — *Validated in Phase 18: frontend-ai-panel*
- [x] ChatSidebar: streaming chat UI with ai:abort socket emission, embedded ModelSelector — *Validated in Phase 18*
- [x] ModelSelector: 30s availability polling, green/red dot, Zustand selectedModel integration — *Validated in Phase 18*
- [x] AIPanelTabs: tabbed container with ARIA roles, switching between Chat and Suggestions — *Validated in Phase 18*
- [x] EditorShell: dynamically imports AIPanelTabs (ssr:false), renders only when socket+ydoc ready — *Validated in Phase 18*
- [x] useAIStore Zustand store: AI panel state (selectedModel defaults to claude-sonnet-4-6, streaming, messages, suggestions) — *Validated in Phase 18*
- [x] ai:abort socket event added to shared ClientToServerEvents; AIPeer.cancelStream() method; server-side handler — *Validated in Phase 18*

### Out of Scope

- Turborepo, Lerna, or Nx — plain npm workspaces only (intentional simplicity)
- Socket.io on port 3001 — that port is exclusively Hocuspocus
- Per-dev package installations (dockerode, @anthropic-ai/sdk) — each dev handles their own
- Application logic / route handler implementations in Phase 1 scaffold — skeleton only
- Database migrations — Dev 1 runs prisma migrate after adding models
- Pre-configured auth providers — Dev 1 handles OAuth setup

## Context

Three developers build in parallel on a shared monorepo. Integration contracts in  are the coordination mechanism — all devs read and implement against these TypeScript interfaces.

**Branch conventions:**
- Dev 1 (Editor/Collaboration):  — Phases 5-8 complete, merged to main
- Dev 2 (Sandbox/Terminal):  — Phases 9-14 complete, merged to main
- Dev 3 (AI):  — future milestone

**Two-port architecture is critical:**
- Port 3001: Hocuspocus ONLY (Y.js WebSocket + awareness)
- Port 3002: Express + Socket.io (terminal, sandbox, AI events, REST API)
- Port 3000: Next.js frontend
- Port 5432: PostgreSQL

**Y.Doc structure** (YDOC_KEYS):  (Y.Map<Y.Text>),  (Y.Array<FileNode>),  (Y.Map<AISuggestion>),  (Y.Map<any>)

**Sandbox limits:** 256MB memory, 0.5 CPU, 100 PIDs, 30s exec timeout, 15min idle timeout

## Constraints

- **Tech Stack**: Locked — Next.js 15, Y.js + Hocuspocus, Express + Socket.io, Docker/dockerode, Anthropic + Ollama, PostgreSQL + Prisma, NextAuth.js v5. No deviations.
- **Tooling**: npm workspaces only — no Turborepo, Lerna, or Nx.
- **Architecture**: Two-port server split is non-negotiable (Hocuspocus on 3001, Socket.io on 3002).
- **Phase 1**: Scaffold only — no feature implementations, no logic, no migrations.

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| npm workspaces over Turborepo | Keep build tooling simple, reduce onboarding friction | Validated Phase 1 |
| Two-port server split (3001/3002) | Hocuspocus WebSocket protocol conflicts with Socket.io; clean separation of concerns | Validated Phase 1 |
| AI as Y.js peer (not REST) | AI participates in real-time collaboration, writes directly to shared doc like a human dev | Pending (Dev 3) |
| SQLite for Hocuspocus persistence | Simple, no extra infra for Y.doc state; Postgres handles user/project data | Validated Phase 6 |
| Ollama as local AI fallback | Development without API keys; cost control in prod | Descoped Phase 16 — Anthropic-only (D-01) |
| Auth.js split config (auth.config.ts + auth.ts) | Edge Runtime middleware cannot import Prisma; split avoids RSC/middleware rework | Validated Phase 5 |
| WS token bridge (/api/auth/ws-token) | Sole coupling point between Next.js and Hocuspocus — both share only AUTH_SECRET | Validated Phase 5 |
| tar-stream@^2.2.0 override in npm overrides | Prevents dockerode transitive v3 resolution that breaks putArchive | Validated Phase 9 |
| Container pool composition over inheritance | Private SandboxManager instance — avoids LSP violations and simplifies lifecycle | Validated Phase 11 |
| Tty:true with no demuxStream in bash sessions | TTY mode merges stdout+stderr, simplifying terminal:output event handling | Validated Phase 12 |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via ):
1. Requirements invalidated? -> Move to Out of Scope with reason
2. Requirements validated? -> Move to Validated with phase reference
3. New requirements emerged? -> Add to Active
4. Decisions to log? -> Add to Key Decisions
5. "What This Is" still accurate? -> Update if drifted

**After each milestone** (via ):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-03-30 2026-03-30 — Phase 17 complete. AIPeer (server Y.js peer), PeerManager (lazy lifecycle), Express AI socket/HTTP routes wired end-to-end. Phase 18 (frontend-ai-panel) is next.*
