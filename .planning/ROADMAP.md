# Roadmap: iTECify

## Overview

iTECify is built in four sequential-then-parallel phases. Phase 1 locks the monorepo scaffold and all integration contracts that every other package imports. Phase 2 (collaboration core) and Phase 3 (sandbox/terminal) run in parallel after Phase 1, delivering the shared editor and the live execution environment independently. Phase 4 (AI peer) depends on Phase 2's live Y.Doc and delivers the core differentiator: an AI that participates as a first-class Y.js collaborator, not a sidebar tool.

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [x] **Phase 1: Monorepo Scaffold and Integration Contracts** - Lock the foundation every other package imports from (completed 2026-03-28)
- [ ] **Phase 2: Real-Time Collaboration Core** - Multi-user editor, auth, presence, and project management
- [ ] **Phase 3: Docker Sandbox and Terminal** - Live code execution in isolated containers with xterm.js terminal
- [ ] **Phase 4: AI Peer Integration** - AI as a Y.js peer writing directly into the shared document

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
**Requirements**: AUTH-01, AUTH-02, AUTH-03, AUTH-04, PROJ-01, PROJ-02, PROJ-03, PROJ-04, PROJ-05, COLLAB-01, COLLAB-02, COLLAB-03, COLLAB-04, COLLAB-05, COLLAB-06, PRES-01, PRES-02, PRES-03, PRES-04, SRV-01, SRV-02, UI-02, UI-04
**Success Criteria** (what must be TRUE):
  1. User can sign in with GitHub OAuth, stay signed in across browser refresh, and be redirected to login when unauthenticated
  2. User can create a project, view it in the dashboard, open it at /editor/[id], and share the URL to invite a collaborator
  3. Two browser sessions opening the same project URL see each other's keystrokes in Monaco in real time with no observable lag
  4. Each connected user's cursor and selection is visible with their name label; closing a tab removes their presence immediately
  5. After a server restart, the Y.Doc content is restored from SQLite and editors reconnect to the same document state
**Plans**: TBD
**UI hint**: yes

### Phase 3: Docker Sandbox and Terminal
**Goal**: User can run code in an isolated Docker container and interact with it via an in-editor terminal, with automatic resource enforcement and container cleanup
**Depends on**: Phase 1
**Requirements**: SBOX-01, SBOX-02, SBOX-03, SBOX-04, SBOX-05, SBOX-06, TERM-01, TERM-02, TERM-03, TERM-04
**Success Criteria** (what must be TRUE):
  1. User can create a Node.js or Python sandbox container for a project and see its status change from `creating` to `running`
  2. Code executed in the container streams output character-by-character to the xterm.js terminal panel in real time
  3. Containers are automatically killed after 30s exec timeout or 15min idle; disconnecting a browser tab kills the container within seconds
  4. The terminal panel can be toggled visible/hidden without losing the running session or xterm.js state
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

## Progress

**Execution Order:**
Phases 2 and 3 can be developed in parallel after Phase 1. Phase 4 requires Phase 2 to be complete.

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Monorepo Scaffold and Integration Contracts | 5/5 | Complete   | 2026-03-28 |
| 2. Real-Time Collaboration Core | 0/? | Not started | - |
| 3. Docker Sandbox and Terminal | 0/? | Not started | - |
| 4. AI Peer Integration | 0/? | Not started | - |
