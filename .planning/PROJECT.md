# iTECify

## What This Is

iTECify is a real-time collaborative AI-powered coding sandbox. Multiple developers and an AI agent collaborate simultaneously in a shared code editor, with live code execution running in isolated Docker containers. It is a web platform targeting development teams who want a shared, intelligent coding environment.

## Core Value

Real-time multi-user code collaboration with live, sandboxed execution — where an AI peer participates as a first-class collaborator, not just a sidebar tool.

## Current Milestone: v1.1 Collaborative Editor Core

**Goal:** Deliver the full collaborative code editor experience — Hocuspocus backend, Monaco+Y.js editor, file system, auth, and presence — as Dev 1's independent scope.

**Target features:**
- Hocuspocus server with SQLite persistence and JWT auth
- Monaco Editor with Y.js CRDT collaboration (multi-cursor, real-time sync)
- File tree sidebar with full CRUD via Y.js transactions
- NextAuth.js v5 with GitHub OAuth, protected routes, dashboard
- User presence system (avatars, colored cursors, awareness)
- Placeholder panels for Dev 2 (terminal) and Dev 3 (AI)

## Requirements

### Validated

- [x] Monorepo scaffold with npm workspaces (web + server apps, shared + ai-peer + sandbox-images packages) — *Validated in Phase 01: monorepo-scaffold-and-integration-contracts*
- [x] Integration contracts (packages/shared/src): yjs-schema.ts, socket-events.ts, ai-types.ts, constants.ts — *Validated in Phase 01*
- [x] Next.js 15 (App Router) frontend with Tailwind CSS + shadcn/ui initialized (Button, Card) — *Validated in Phase 01*
- [x] PostgreSQL + Prisma schema (User, Project, Session models) — *Validated in Phase 01*
- [x] docker-compose.yml for dev environment (postgres + all services) — *Validated in Phase 01*
- [x] CLAUDE.md, CONTRIBUTING.md, .env.example — *Validated in Phase 01*

### Active (v1.1 — Dev 1 Scope)

- [x] Hocuspocus collaboration server (port 3001) with SQLite persistence and JWT auth — *Validated in Phase 06: hocuspocus-server*
- [x] Y.Doc initialization with default structure (files, fileTree, ai-suggestions, metadata) — *Validated in Phase 06: hocuspocus-server*
- [x] Monaco Editor integration with Y.js CRDT collaboration (y-monaco, y-websocket client → port 3001) — *Validated in Phase 07: collaborative-editor-file-system-and-presence*
- [x] Multi-cursor awareness with colored cursors and name tooltips — *Validated in Phase 07*
- [x] Presence bar showing connected user avatars — *Validated in Phase 07*
- [x] File tree sidebar reading/writing Y.Array("fileTree") with full CRUD — *Validated in Phase 07*
- [x] File tabs with multi-file open/switch/close — *Validated in Phase 07*
- [x] NextAuth.js v5 authentication with GitHub OAuth (JWT strategy) — *Validated in Phase 05: auth-foundation-and-ws-token-bridge*
- [x] Protected editor routes with middleware redirect — *Validated in Phase 05: auth-foundation-and-ws-token-bridge*
- [x] Dashboard page with project listing and creation — *Validated in Phase 08: dashboard-and-project-management*
- [x] Editor layout with placeholder panels for terminal (Dev 2) and AI (Dev 3) — *Validated in Phase 07*

### Deferred (Dev 2 & Dev 3 Scope)

- [ ] Express + Socket.io event server (port 3002) for terminal, sandbox, and AI events
- [ ] Docker sandbox execution via dockerode with xterm.js terminal in frontend
- [ ] AI peer (packages/ai-peer) using Anthropic Claude API with Ollama local fallback
- [ ] AI panel: suggestions + chat UI consuming ai-suggestions Y.Map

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
*Last updated: 2026-03-29 — Phase 08 complete: Dashboard and project management. All v1.1 Collaborative Editor Core phases (5-8) complete.*
