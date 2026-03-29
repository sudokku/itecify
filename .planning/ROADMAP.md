# Roadmap: iTECify

## Milestones

- [x] **v1.0 Scaffold** — Phases 1 (shipped 2026-03-28)
- [ ] **v1.1 Collaborative Editor Core** — Phases 5-8 (in progress)

## Phases

<details>
<summary>v1.0 Scaffold (Phase 1) — SHIPPED 2026-03-28</summary>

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

</details>

### v1.1 Collaborative Editor Core (In Progress)

**Milestone Goal:** Deliver the full collaborative code editor experience — Hocuspocus backend, Monaco+Y.js editor, file system, auth, and presence — as Dev 1's independent scope.

**Phase Numbering Note:** Phases 2-4 from the original roadmap are superseded by this granular breakdown (Phases 5-8). Phases 2-4 coverage for Dev 2 (sandbox/terminal) and Dev 3 (AI peer) will be roadmapped in their respective milestones.

- [x] **Phase 5: Auth Foundation and WS Token Bridge** - GitHub OAuth, protected routes, and a verifiable JWT for Hocuspocus (completed 2026-03-28)
- [x] **Phase 6: Hocuspocus Server** - Production Hocuspocus on port 3001 with JWT auth, SQLite persistence, and Y.Doc seeding (completed 2026-03-28)
- [x] **Phase 7: Collaborative Editor, File System, and Presence** - Monaco+Y.js real-time editing, file tree CRUD, multi-file tabs, and user presence (completed 2026-03-29)
- [x] **Phase 8: Dashboard and Project Management** - Login page, project dashboard, creation flow, and editor route entry point (completed 2026-03-29)

## Phase Details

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
- [ ] 08-01-PLAN.md — Dashboard page, project CRUD, header with user menu, root redirect
- [ ] 08-02-PLAN.md — Editor header: home button and copy-link sharing

## Progress

**Execution Order:**
Phase 5 must complete first. Phase 6 depends on Phase 5. Phase 7 depends on Phase 6. Phase 8 depends on Phase 5 and can run in parallel with Phases 6-7.

| Phase | Milestone | Plans Complete | Status | Completed |
|-------|-----------|----------------|--------|-----------|
| 1. Monorepo Scaffold and Integration Contracts | v1.0 | 5/5 | Complete | 2026-03-28 |
| 5. Auth Foundation and WS Token Bridge | v1.1 | 3/3 | Complete | 2026-03-28 |
| 6. Hocuspocus Server | v1.1 | 2/2 | Complete | 2026-03-28 |
| 7. Collaborative Editor, File System, and Presence | v1.1 | 4/4 | Complete | 2026-03-29 |
| 8. Dashboard and Project Management | 2/2 | Complete   | 2026-03-29 | - |
