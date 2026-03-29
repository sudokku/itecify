# iTECify

## What This Is

iTECify is a real-time collaborative AI-powered coding sandbox. Multiple developers and an AI agent collaborate simultaneously in a shared code editor, with live code execution running in isolated Docker containers. It is a web platform targeting development teams who want a shared, intelligent coding environment.

## Core Value

Real-time multi-user code collaboration with live, sandboxed execution — where an AI peer participates as a first-class collaborator, not just a sidebar tool.

## Current Milestone: v1.1 Sandbox Execution Engine

**Current State:** Phase 14 complete — End-to-end validation done. `/sandbox-test` page (SandboxTestShell: no-auth, no Monaco, no Hocuspocus) validated Node.js and Python execution through the full pipeline. UAT-1 (no-auth page load), UAT-2 (Node.js exec), UAT-3 (Python exec) passed. UAT-4 (infinite loop timeout) deferred to post-merge with Developer 1 (feature-collab). Developer 2 (feat-sandbox) milestone complete — phases 9–14 shipped.

**Goal:** Build the complete Docker sandbox execution pipeline — from container lifecycle management through real-time bidirectional terminal I/O — producing a drop-in Terminal component for Dev 1 and sandbox:error events for Dev 3's AI fix flow.

**Target features:**
- Docker sandbox images with dev tools (Node.js 20 + Python 3.12, non-root, with typescript/tsx/nodemon and ipython/black/ruff)
- SandboxManager: container create/start/destroy via dockerode with hard resource limits (256MB, 0.5 CPU, 100 PIDs)
- Code executor: writeFiles (putArchive), executeWithTimeout (30s AbortController), streaming stdout/stderr
- Container pool: pre-warm 2 containers/language on server start, 15-min idle timeout, SANDBOX_POOL_SIZE env var
- Express + Socket.io server (port 3002): all sandbox/terminal events, project room broadcast
- Bidirectional terminal: persistent bash session per container (stdin+stdout), not read-only
- Terminal React component: xterm.js with fit + web-links addons, VS Dark theme, status bar, show/hide without destroying instance
- Run button: language detection (JS/TS/MJS → node, .py → python), file sync → execute flow
- Standalone test page (/sandbox-test): full pipeline test without React build

## Requirements

### Validated

- [x] Monorepo scaffold with npm workspaces (web + server apps, shared + ai-peer + sandbox-images packages) — *Validated in Phase 01: monorepo-scaffold-and-integration-contracts*
- [x] Integration contracts (packages/shared/src): yjs-schema.ts, socket-events.ts, ai-types.ts, constants.ts — *Validated in Phase 01*
- [x] Next.js 15 (App Router) frontend with Tailwind CSS + shadcn/ui initialized (Button, Card) — *Validated in Phase 01*
- [x] PostgreSQL + Prisma schema (User, Project, Session models) — *Validated in Phase 01*
- [x] docker-compose.yml for dev environment (postgres + all services) — *Validated in Phase 01*
- [x] CLAUDE.md, CONTRIBUTING.md, .env.example — *Validated in Phase 01*

### Active

- [ ] Monaco Editor integration with Y.js CRDT collaboration (y-monaco, y-websocket client → port 3001)
- [ ] Monaco Editor integration with Y.js CRDT collaboration (y-monaco, y-websocket client → port 3001)
- [ ] Hocuspocus collaboration server (port 3001) with SQLite persistence
- [x] Express + Socket.io event server (port 3002) for terminal, sandbox, and AI events — *Validated in Phase 12: express-and-socket-io-server*
- [x] Docker sandbox execution via dockerode — SandboxManager (create/destroy with HostConfig lockdown) and CodeExecutor (writeFiles via tar-stream, executeWithTimeout async generator) — *Validated in Phase 10*
- [x] Container pool: pre-warm 2 containers/language on server start, 15-min idle timeout (SANDBOX_POOL_SIZE) — *Validated in Phase 11: container-pool*
- [x] Node.js sandbox image ships with typescript, tsx, nodemon globally installed — *Validated in Phase 09*
- [x] Python sandbox image ships with ipython, black, ruff, numpy, requests installed — *Validated in Phase 09*
- [x] Root `build:sandbox-images` script builds itecify/node-sandbox and itecify/python-sandbox — *Validated in Phase 09*
- [x] Run button component with language detection (JS/TS/MJS → node, .py → python), sandbox:run emission — *Validated in Phase 13: frontend-terminal-components*
- [x] Terminal React component: xterm.js with fit + web-links addons, VS Dark theme, show/hide without destroying instance — *Validated in Phase 13: frontend-terminal-components*
- [ ] AI peer (packages/ai-peer) using Anthropic Claude API with Ollama local fallback
- [ ] PostgreSQL + Prisma schema (User, Project, Session models)
- [ ] NextAuth.js v5 authentication with GitHub OAuth
- [ ] Presence system: user avatars and cursor positions via Y.js awareness
- [ ] AI panel: suggestions + chat UI consuming ai-suggestions Y.Map
- [ ] docker-compose.yml for dev environment (postgres + all services)
- [ ] CLAUDE.md, CONTRIBUTING.md, .env.example

### Out of Scope

- Turborepo, Lerna, or Nx — plain npm workspaces only (intentional simplicity)
- Socket.io on port 3001 — that port is exclusively Hocuspocus
- Per-dev package installations (dockerode, @anthropic-ai/sdk) — each dev handles their own
- Application logic / route handler implementations in Phase 1 scaffold — skeleton only
- Database migrations — Dev 1 runs prisma migrate after adding models
- Pre-configured auth providers — Dev 1 handles OAuth setup

## Context

Three developers build in parallel on a shared monorepo. Integration contracts in `packages/shared/src/` are the coordination mechanism — all devs read and implement against these TypeScript interfaces.

**Branch conventions:**
- Dev 1 (Editor/Collaboration): `feat/collab-*`
- Dev 2 (Sandbox/Terminal): `feat/sandbox-*`
- Dev 3 (AI): `feat/ai-*`

**Two-port architecture is critical:**
- Port 3001: Hocuspocus ONLY (Y.js WebSocket + awareness)
- Port 3002: Express + Socket.io (terminal, sandbox, AI events, REST API)
- Port 3000: Next.js frontend
- Port 5432: PostgreSQL

**Y.Doc structure** (YDOC_KEYS): `files` (Y.Map<Y.Text>), `fileTree` (Y.Array<FileNode>), `ai-suggestions` (Y.Map<AISuggestion>), `metadata` (Y.Map<any>)

**Sandbox limits:** 256MB memory, 0.5 CPU, 100 PIDs, 30s exec timeout, 15min idle timeout

## Constraints

- **Tech Stack**: Locked — Next.js 15, Y.js + Hocuspocus, Express + Socket.io, Docker/dockerode, Anthropic + Ollama, PostgreSQL + Prisma, NextAuth.js v5. No deviations.
- **Tooling**: npm workspaces only — no Turborepo, Lerna, or Nx.
- **Architecture**: Two-port server split is non-negotiable (Hocuspocus on 3001, Socket.io on 3002).
- **Phase 1**: Scaffold only — no feature implementations, no logic, no migrations.

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| npm workspaces over Turborepo | Keep build tooling simple, reduce onboarding friction | — Pending |
| Two-port server split (3001/3002) | Hocuspocus WebSocket protocol conflicts with Socket.io; clean separation of concerns | — Pending |
| AI as Y.js peer (not REST) | AI participates in real-time collaboration, writes directly to shared doc like a human dev | — Pending |
| SQLite for Hocuspocus persistence | Simple, no extra infra for Y.doc state; Postgres handles user/project data | — Pending |
| Ollama as local AI fallback | Development without API keys; cost control in prod | — Pending |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd:transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd:complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-03-29 — Phase 14 complete: End-to-end validation. Developer 2 (feat-sandbox) milestone complete — phases 9–14 shipped. Pending merge with Developer 1 (feature-collab, phases 5–8).*
