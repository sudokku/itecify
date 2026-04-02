# Roadmap: iTECify

## Milestones

- ✅ **v1.0 Scaffold** — Phase 1 (shipped 2026-03-28)
- ✅ **v1.1 Collaborative Editor Core + Sandbox Execution Engine** — Phases 5-14 (Dev 1 + Dev 2, shipped 2026-03-29)
- ✅ **v1.2 AI Peer Integration** — Phases 15-18 (Dev 3, shipped 2026-03-30)
- 📋 **v2.0 UI/UX & Feature Polish** — Phases 19-22 (active)

## Phases

<details>
<summary>✅ v1.0 Scaffold (Phase 1) — SHIPPED 2026-03-28</summary>

- [x] Phase 1: Monorepo Scaffold and Integration Contracts (5/5 plans) — completed 2026-03-28

See `.planning/phases/01-monorepo-scaffold-and-integration-contracts/` for full details.

</details>

<details>
<summary>✅ v1.1 Collaborative Editor Core + Sandbox Execution Engine (Phases 5-14) — SHIPPED 2026-03-29</summary>

**Dev 1 (feat-collab):**
- [x] Phase 5: Auth Foundation and WS Token Bridge (3/3 plans) — completed 2026-03-28
- [x] Phase 6: Hocuspocus Server (2/2 plans) — completed 2026-03-28
- [x] Phase 7: Collaborative Editor, File System, and Presence (4/4 plans) — completed 2026-03-29
- [x] Phase 8: Dashboard and Project Management (2/2 plans) — completed 2026-03-29

**Dev 2 (feat-sandbox):**
- [x] Phase 9: Sandbox Images and Socket Contracts (2/2 plans) — completed 2026-03-29
- [x] Phase 10: SandboxManager and CodeExecutor (3/3 plans) — completed 2026-03-29
- [x] Phase 11: Container Pool (2/2 plans) — completed 2026-03-29
- [x] Phase 12: Express and Socket.io Server (1/1 plan) — completed 2026-03-29
- [x] Phase 13: Frontend Terminal Components (2/2 plans) — completed 2026-03-29
- [x] Phase 14: End-to-End Validation (1/1 plan) — completed 2026-03-29

See `.planning/phases/0[5-9]-*/` and `.planning/phases/1[0-4]-*/` for full details.

</details>

<details>
<summary>✅ v1.2 AI Peer Integration (Phases 15-18) — SHIPPED 2026-03-30</summary>

- [x] Phase 15: Shared Contracts and Package Installation (1/1 plan) — completed 2026-03-29
- [x] Phase 16: AI Service Layer (1/1 plan) — completed 2026-03-30
- [x] Phase 17: AIPeer, PeerManager, and Express AI Routes (2/2 plans) — completed 2026-03-30
- [x] Phase 18: Frontend AI Panel (2/2 plans) — completed 2026-03-30

Archive: `.planning/milestones/v1.2-ROADMAP.md`

</details>

### 📋 v2.0 UI/UX & Feature Polish (Phases 19-22)

- [ ] **Phase 19: Layout Restructure and DB Foundation** — Terminal moved to bottom with resizable panels; sidebar toggles; PTY resize fixed; Prisma ChatMessage model + project API routes established for later phases
- [ ] **Phase 20: AI Chat and Code Insertion** — Code blocks with syntax highlighting and copy button; polished bubble UI with timestamps; chat history loaded from PostgreSQL; replace/insert-at-cursor insertion modes; diff preview with accept/reject
- [ ] **Phase 21: Project and File Management** — Rename and delete project from dashboard and editor toolbar; file tree rename/delete with confirmation dialogs; Hocuspocus SQLite cascade on project delete
- [ ] **Phase 22: Polish and Bug Fixes** — In-app zoom control scaling fonts without breaking xterm.js; comprehensive toast notifications; refined typography and color palette; UAT-4 container release fix

## Phase Details

### Phase 19: Layout Restructure and DB Foundation
**Goal**: Users work in a correctly structured IDE layout with the terminal at the bottom and resizable panels, while the database layer for chat persistence and project management is ready for Phase 20 and 21 to wire against
**Depends on**: Nothing (first v2.0 phase)
**Requirements**: LAYOUT-01, LAYOUT-02, LAYOUT-03, LAYOUT-04, LAYOUT-05
**Success Criteria** (what must be TRUE):
  1. User sees the terminal panel at the bottom of the editor screen, not in a right-side sidebar position
  2. User can drag a horizontal handle between the editor and the terminal to resize that split; the terminal rerenders text correctly after resize (no cell geometry corruption)
  3. User can drag vertical handles on either side of the editor pane to resize the sidebar widths
  4. User can click a toggle button to collapse and re-expand the left sidebar (file tree)
  5. User can click a toggle button to collapse and re-expand the right sidebar (AI panel)
**Plans**: TBD
**UI hint**: yes

### Phase 20: AI Chat and Code Insertion
**Goal**: Users can read AI responses with proper code formatting, retrieve their prior conversation history when returning to a project, and apply AI suggestions to the active file with surgical precision
**Depends on**: Phase 19 (layout finalized; Monaco editor ref thread-through established; ChatMessage Prisma model and chat API routes from Phase 19 DB foundation available)
**Requirements**: AICHAT-01, AICHAT-02, AICHAT-03, AICHAT-04, AIINS-01, AIINS-02, AIINS-03
**Success Criteria** (what must be TRUE):
  1. User sees code blocks inside AI chat messages with syntax highlighting, not as unstyled plain text
  2. User can click a copy button on any code block in a chat message and the code is placed on the clipboard
  3. User sees chat messages in visually distinct user and assistant bubbles with timestamps and identifying avatars
  4. User closes a project, reopens it, and sees previous chat messages restored from the database without any manual action
  5. User can click "Replace file" on a suggestion card to atomically overwrite the entire active file content with the AI suggestion via a Y.Doc transaction
  6. User can click "Insert at cursor" on a suggestion card to inject the AI suggestion at the Monaco cursor position without replacing surrounding content
  7. User can click "Diff preview" on a suggestion card to see a line-by-line diff outside the Monaco editor, then accept or reject the change
**Plans**: TBD
**UI hint**: yes

### Phase 21: Project and File Management
**Goal**: Users can rename and delete projects and files from every relevant surface, with all persisted data (PostgreSQL and Hocuspocus SQLite) cleaned up correctly on delete
**Depends on**: Phase 19 (PATCH /api/projects/[id] and DELETE /api/projects/[id] routes exist; layout restructure complete so editor toolbar is in its final form)
**Requirements**: PROJ-01, PROJ-02, PROJ-03, PROJ-04, PROJ-05
**Success Criteria** (what must be TRUE):
  1. User renames a project from the dashboard; the new name appears immediately in the project card and persists after page refresh
  2. User deletes a project from the dashboard after confirming in a dialog; the project disappears from the dashboard and any browser tab open to that project's editor is redirected away
  3. User renames the active project from a control in the editor toolbar; the name updates in the toolbar and reflects in the dashboard
  4. User renames a file in the file tree; the file tab and tree entry show the new name while the file content is preserved intact
  5. User deletes a file in the file tree after confirming in a dialog; the file is removed from the tree and is no longer accessible in the editor
**Plans**: TBD
**UI hint**: yes

### Phase 22: Polish and Bug Fixes
**Goal**: Users experience a visually refined IDE where zoom, notifications, typography, and sandbox error handling all work correctly and completely
**Depends on**: Phase 19 (layout and terminal container finalized — required for correct zoom behavior), Phase 20, Phase 21
**Requirements**: LAYOUT-06, POLISH-01, POLISH-02, POLISH-03
**Success Criteria** (what must be TRUE):
  1. User can increase or decrease in-app zoom with +/- controls; Monaco editor font, xterm.js terminal font, and UI text all scale uniformly — terminal character cells remain correct at every zoom level
  2. User sees a toast notification for every key mutation: file created, renamed, deleted; project renamed, deleted; code block copied; sandbox execution error or timeout
  3. User sees a red error message in the terminal output when sandbox execution reaches the 30-second timeout, and a subsequent run in the same project is not blocked by a container that was never released
  4. User perceives visually consistent typography (coherent type scale, weight hierarchy) and a refined color palette with readable contrast throughout the application
**Plans**: TBD
**UI hint**: yes

## Progress

| Phase | Milestone | Plans Complete | Status | Completed |
|-------|-----------|----------------|--------|-----------|
| 1. Monorepo Scaffold | v1.0 | 5/5 | Complete | 2026-03-28 |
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
| 15. Shared Contracts and Package Installation | v1.2 Dev 3 | 1/1 | Complete | 2026-03-29 |
| 16. AI Service Layer | v1.2 Dev 3 | 1/1 | Complete | 2026-03-30 |
| 17. AIPeer, PeerManager, and Express AI Routes | v1.2 Dev 3 | 2/2 | Complete | 2026-03-30 |
| 18. Frontend AI Panel | v1.2 Dev 3 | 2/2 | Complete | 2026-03-30 |
| 19. Layout Restructure and DB Foundation | v2.0 | 0/? | Not started | — |
| 20. AI Chat and Code Insertion | v2.0 | 0/? | Not started | — |
| 21. Project and File Management | v2.0 | 0/? | Not started | — |
| 22. Polish and Bug Fixes | v2.0 | 0/? | Not started | — |
