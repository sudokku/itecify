# iTECify

## What This Is

iTECify is a real-time collaborative AI-powered coding sandbox. Multiple developers and an AI agent collaborate simultaneously in a shared Monaco editor, with live code execution in isolated Docker containers and an AI peer that participates as a first-class Y.js collaborator — streaming suggestions directly into the shared document, not just a sidebar tool.

## Core Value

Real-time multi-user code collaboration with live, sandboxed execution — where an AI peer participates as a first-class collaborator, writing directly into the shared document like a human developer.

## Current Milestone: v2.0 UI/UX & Feature Polish

**Goal:** Overhaul the editor layout, visual design, and AI interaction quality into a production-ready experience.

**Target features:**
- Terminal panel moved to bottom of screen with resizable drag handle
- Left/right sidebar toggle buttons + in-app zoom control (scales fonts, panels, sidebars)
- Better typography and refined color palette
- AI chat: code blocks in responses, copy buttons, prettier UI
- AI code insertion: replace file, insert at cursor, diff preview with per-hunk accept/reject
- Chat history persistence (survives refresh, tied to project)
- Project management: rename + delete from dashboard and from within the editor
- File rename + delete in file tree
- Toast notifications for all user actions
- UAT-4 fix: sandbox timeout red error display + container release

## Previous State: v1.2 Shipped

All three foundation milestones are complete:

- **v1.0** (Phase 1): Monorepo scaffold, integration contracts, dev stack
- **v1.1** (Phases 5-14): Full collaborative editor + Docker sandbox execution engine
- **v1.2** (Phases 15-18): AI peer integration — streaming suggestions, chat UI, model selection

The platform is now fully functional end-to-end: users authenticate, create projects, collaborate in real time, run code in Docker, and interact with an AI peer that streams responses into the shared document.

## Requirements

### Validated

- ✓ Monorepo scaffold with npm workspaces — v1.0
- ✓ Integration contracts (@itecify/shared): yjs-schema.ts, socket-events.ts, ai-types.ts, constants.ts — v1.0
- ✓ Next.js 15 (App Router) frontend with Tailwind CSS + shadcn/ui — v1.0
- ✓ PostgreSQL + Prisma schema (User, Project, Session models) — v1.0
- ✓ docker-compose.yml for dev environment — v1.0
- ✓ Hocuspocus collaboration server (port 3001) with SQLite persistence and JWT auth — v1.1
- ✓ Monaco Editor with Y.js CRDT collaboration (multi-cursor, real-time sync) — v1.1
- ✓ File tree sidebar with full CRUD via Y.Array("fileTree") — v1.1
- ✓ NextAuth.js v5 with GitHub OAuth, protected routes, dashboard — v1.1
- ✓ User presence system (avatars, colored cursors, awareness) — v1.1
- ✓ Docker sandbox images (Node.js 20 + Python 3.12, non-root, dev tools) — v1.1
- ✓ SandboxManager + CodeExecutor (256MB/0.5CPU/100PID limits, streaming stdout/stderr) — v1.1
- ✓ Container pool (pre-warm 2/language, 15-min idle timeout) — v1.1
- ✓ Express + Socket.io server (port 3002) with all sandbox/terminal events — v1.1
- ✓ Bidirectional terminal (xterm.js, persistent bash session, resize support) — v1.1
- ✓ Run button with language detection (JS/TS → node, .py → python) — v1.1
- ✓ Shared AI type contracts (AIModel, AISuggestion, AwarenessState, ai:status) — v1.2
- ✓ Streaming AI provider (OpenRouter) with AsyncGenerator, AIProviderError hierarchy, prompt templates — v1.2
- ✓ AIPeer: server-side Y.js peer with awareness (isAI: true, violet), streaming suggestions into Y.Map, atomic accept/reject — v1.2
- ✓ PeerManager: promise-keyed lifecycle, 30s idle teardown, destroyAll on shutdown — v1.2
- ✓ Express AI routes (POST /suggest|accept|reject) + Socket.io ai:suggest + fire-and-forget pipeline — v1.2
- ✓ SuggestionPanel: Y.Map observer, vscDarkPlus syntax highlighting, accept/reject cards — v1.2
- ✓ ChatSidebar: streaming tokens via Zustand, ai:abort socket emission — v1.2
- ✓ ModelSelector: 30s polling, green/red availability dots — v1.2
- ✓ AIPanelTabs wired into EditorShell (socket+ydoc guard, SSR-safe dynamic import) — v1.2

### Active

- [ ] UAT-4: Infinite loop sandbox timeout — red error shown in terminal, container released after 30s (deferred from v1.1)
- [ ] Container leak on timeout — sandbox-socket.ts does not release container after exec timeout (deferred from v1.1)

### Out of Scope

- Turborepo, Lerna, or Nx — npm workspaces only (intentional simplicity)
- Socket.io on port 3001 — that port is exclusively Hocuspocus
- Ollama as AI provider — descoped in v1.2 in favor of OpenRouter for free model access
- Inline diff view (Monaco diff editor) — requires Monaco diff editor without breaking y-monaco binding; v2+
- Per-hunk accept/reject — granular suggestion application at the hunk level; v2+
- Chat history persistence — persist chat messages to Y.Doc or PostgreSQL; v2+
- AI "thinking" awareness broadcast (isThinking: true in awareness) — v2+
- Standalone AI test page (/ai-test) — removed; validated through actual editor UI
- Mobile app — web-first approach

## Context

Three developers built in parallel on a shared monorepo. All features shipped and merged to `main`. Current working branch is `feat-ai` with pending merge.

**Architecture:**
- Port 3000: Next.js frontend
- Port 3001: Hocuspocus ONLY (Y.js WebSocket + awareness, binary protocol)
- Port 3002: Express + Socket.io (terminal, sandbox, AI events, REST API)
- Port 5432: PostgreSQL

**AI Provider:** OpenRouter (migrated from Anthropic SDK during v1.2 debugging for free model access)

**Y.Doc structure:** `files` (Y.Map<Y.Text>), `fileTree` (Y.Array<FileNode>), `ai-suggestions` (Y.Map<AISuggestion>), `metadata` (Y.Map<any>)

**Sandbox limits:** 256MB memory, 0.5 CPU, 100 PIDs, 30s exec timeout, 15min idle timeout

## Constraints

- **Tech Stack**: Locked — Next.js 15, Y.js + Hocuspocus, Express + Socket.io, Docker/dockerode, OpenRouter, PostgreSQL + Prisma, NextAuth.js v5.
- **Tooling**: npm workspaces only.
- **Architecture**: Two-port server split is non-negotiable (Hocuspocus on 3001, Socket.io on 3002).

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| npm workspaces over Turborepo | Keep build tooling simple, reduce onboarding friction | ✓ Validated v1.0 |
| Two-port server split (3001/3002) | Hocuspocus WebSocket protocol conflicts with Socket.io; clean separation of concerns | ✓ Validated v1.0 |
| AI as Y.js peer (not REST) | AI participates in real-time collaboration, writes directly to shared doc like a human dev | ✓ Validated v1.2 |
| SQLite for Hocuspocus persistence | Simple, no extra infra for Y.doc state; Postgres handles user/project data | ✓ Validated v1.1 |
| Auth.js split config (auth.config.ts + auth.ts) | Edge Runtime middleware cannot import Prisma | ✓ Validated v1.1 |
| WS token bridge (/api/auth/ws-token) | Sole coupling point between Next.js and Hocuspocus — both share only AUTH_SECRET | ✓ Validated v1.1 |
| tar-stream@^2.2.0 override | Prevents dockerode transitive v3 resolution that breaks putArchive | ✓ Validated v1.1 |
| Container pool composition over inheritance | Private SandboxManager instance — avoids LSP violations | ✓ Validated v1.1 |
| Tty:true with no demuxStream in bash sessions | TTY mode merges stdout+stderr, simplifying terminal:output handling | ✓ Validated v1.1 |
| OpenRouter over Anthropic SDK | Free model access; resolves availability issues encountered during v1.2 debugging | ✓ Validated v1.2 |
| cancelStream() vs destroy() | cancelStream for user abort (peer reusable); destroy for room teardown (peer finalized) | ✓ Validated v1.2 |
| Fire-and-forget IIFE in triggerSuggestion | HTTP and Socket.io callers respond immediately without awaiting full AI stream | ✓ Validated v1.2 |
| No persist middleware in useAIStore | AI chat is session-ephemeral; persist causes Next.js 15 App Router hydration errors | ✓ Validated v1.2 |

## Evolution

This document evolves at phase transitions and milestone boundaries.

---
*Last updated: 2026-03-30 — v2.0 UI/UX & Feature Polish milestone started.*
