# Requirements — v2.0 UI/UX & Feature Polish

*Milestone goal: Overhaul the editor layout, visual design, and AI interaction quality into a production-ready experience.*

---

## Active Requirements

### Layout & Navigation

- [ ] **LAYOUT-01**: User can view the terminal panel at the bottom of the screen (replaces current sidebar placement)
- [ ] **LAYOUT-02**: User can resize the editor/terminal vertical split with a drag handle
- [ ] **LAYOUT-03**: User can resize the editor/sidebar horizontal splits with drag handles
- [ ] **LAYOUT-04**: User can toggle left sidebar (file tree) visibility with a button
- [ ] **LAYOUT-05**: User can toggle right sidebar (AI panel) visibility with a button
- [ ] **LAYOUT-06**: User can adjust in-app zoom level that scales editor font, terminal font, and UI text uniformly

### AI Chat

- [ ] **AICHAT-01**: User can view syntax-highlighted code blocks inside AI chat messages
- [ ] **AICHAT-02**: User can copy code blocks from AI chat messages with a one-click copy button
- [ ] **AICHAT-03**: User can read AI chat messages in a polished UI with styled bubbles, timestamps, and user/AI avatars
- [ ] **AICHAT-04**: User can view their previous chat messages when reopening a project (persisted to PostgreSQL)

### AI Code Insertion

- [ ] **AIINS-01**: User can replace the entire active file content with an AI suggestion via a button in the suggestion card
- [ ] **AIINS-02**: User can insert an AI suggestion at their current cursor position via a button in the suggestion card
- [ ] **AIINS-03**: User can preview an AI suggestion as a line diff and accept or reject individual hunks before applying

### Project & File Management

- [ ] **PROJ-01**: User can rename a project from the dashboard
- [ ] **PROJ-02**: User can delete a project from the dashboard with a confirmation dialog (cascades to all persisted data)
- [ ] **PROJ-03**: User can rename the active project from within the editor toolbar
- [ ] **PROJ-04**: User can rename a file in the file tree
- [ ] **PROJ-05**: User can delete a file in the file tree with confirmation

### Polish

- [ ] **POLISH-01**: User receives toast notifications for key actions (file operations, project updates, copy success, sandbox errors)
- [ ] **POLISH-02**: User experiences improved typography and a refined color palette throughout the application
- [ ] **POLISH-03**: User sees a red error in the terminal when sandbox execution times out, and the container is released immediately

---

## Future Requirements

- Keyboard shortcuts (run code, toggle AI panel, trigger suggestion) — defer until shortcut set agreed
- Chat export (download conversation as markdown or JSON)
- Mobile-responsive layout — web-first for now
- AI "thinking" awareness broadcast (isThinking in Y.js awareness) — v2.1+
- Inline diff semantic mode (semantic hunks, not just text diff) — v2.1+

---

## Out of Scope

- **CSS transform-based zoom** — breaks xterm.js character cell geometry (issues #2488/#3242, unresolved upstream); font-size approach required
- **Monaco DiffEditor against live y-monaco model** — competing model ownership causes CRDT desync; react-diff-view used instead
- **Zustand persist middleware** — documented failure mode on Next.js 15 App Router (v1.2 decision log)
- **Keyboard shortcuts** — deferred; shortcut set not defined
- **Socket.io on port 3001** — non-negotiable architecture constraint

---

## Traceability

| REQ-ID | Phase | Plan |
|--------|-------|------|
| LAYOUT-01 | Phase 19 | — |
| LAYOUT-02 | Phase 19 | — |
| LAYOUT-03 | Phase 19 | — |
| LAYOUT-04 | Phase 19 | — |
| LAYOUT-05 | Phase 19 | — |
| LAYOUT-06 | Phase 22 | — |
| AICHAT-01 | Phase 20 | — |
| AICHAT-02 | Phase 20 | — |
| AICHAT-03 | Phase 20 | — |
| AICHAT-04 | Phase 20 | — |
| AIINS-01 | Phase 20 | — |
| AIINS-02 | Phase 20 | — |
| AIINS-03 | Phase 20 | — |
| PROJ-01 | Phase 21 | — |
| PROJ-02 | Phase 21 | — |
| PROJ-03 | Phase 21 | — |
| PROJ-04 | Phase 21 | — |
| PROJ-05 | Phase 21 | — |
| POLISH-01 | Phase 22 | — |
| POLISH-02 | Phase 22 | — |
| POLISH-03 | Phase 22 | — |
