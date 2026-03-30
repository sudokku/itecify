---
gsd_state_version: 1.0
milestone: v2.0
milestone_name: UI/UX & Feature Polish
status: in_progress
stopped_at: Phase 19 not started
last_updated: "2026-03-30T00:00:00Z"
last_activity: 2026-03-30
progress:
  total_phases: 4
  completed_phases: 0
  total_plans: 0
  completed_plans: 0
  percent: 0
---

# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-03-30)

**Core value:** Real-time multi-user code collaboration with live, sandboxed execution — where an AI peer participates as a first-class collaborator, writing directly into the shared document.
**Current focus:** v2.0 — UI/UX & Feature Polish (Phase 19 next)

## Current Position

Phase: 19 — Layout Restructure and DB Foundation
Plan: — (not started)
Status: Roadmap complete, ready to plan Phase 19
Last activity: 2026-03-30 — v2.0 roadmap created (4 phases, 21 requirements mapped)

Progress: [░░░░░░░░░░] 0% (0/4 phases complete)

## Shipped Milestones

| Milestone | Phases | Plans | Shipped |
|-----------|--------|-------|---------|
| v1.0 Scaffold | 1 | 5 | 2026-03-28 |
| v1.1 Collab + Sandbox | 5-14 | 16 | 2026-03-29 |
| v1.2 AI Peer | 15-18 | 6 | 2026-03-30 |

## v2.0 Phase Map

| Phase | Name | Requirements | Status |
|-------|------|--------------|--------|
| 19 | Layout Restructure and DB Foundation | LAYOUT-01..05 | Not started |
| 20 | AI Chat and Code Insertion | AICHAT-01..04, AIINS-01..03 | Not started |
| 21 | Project and File Management | PROJ-01..05 | Not started |
| 22 | Polish and Bug Fixes | LAYOUT-06, POLISH-01..03 | Not started |

## Accumulated Context

### Architecture (non-negotiable)
- Two-port architecture: 3001=Hocuspocus only (Y.js WebSocket binary protocol), 3002=Express+Socket.io
- AI peer connects to Hocuspocus as a Y.js peer; suggestions live in Y.Map("ai-suggestions")
- tar-stream@^2.2.0 override must remain (dockerode transitive dep conflict)
- No persist middleware in Zustand stores (Next.js 15 App Router hydration error — validated broken in v1.2)

### v2.0 Critical Decisions
- terminal:resize is currently a server-side no-op in sandbox-socket.ts — PTY exec.resize() must be wired in Phase 19 at the same time as the drag handle, with 150ms debounce
- AIPeer.acceptSuggestion has a lineStart:0 bug — client-side Y.Text write via ydoc.transact() replaces server-side accept in Phase 20
- Monaco DiffEditor cannot coexist with y-monaco — use react-diff-view (outside Monaco) for diff preview in Phase 20
- Chat history goes to PostgreSQL (new ChatMessage Prisma model + Next.js App Router API routes) — NOT localStorage, NOT Zustand persist
- CSS zoom via transform:scale() breaks xterm.js character cell geometry — use terminal.options.fontSize + editor.updateOptions in Phase 22
- Project delete must cascade: PostgreSQL row + Hocuspocus SQLite document + Socket.io project:deleted broadcast to redirect open tabs
- File rename has a race window in fileTree observer — filesMap.has(path) guard required in Phase 21

### New Dependencies for v2.0
- react-resizable-panels@^4.8.0 — install via `npx shadcn add resizable` (Phase 19)
- react-diff-view@^3.x — per-hunk diff rendering outside Monaco (Phase 20)
- diff@^5.x — pure-JS unified diff string computation feeding react-diff-view (Phase 20)
- sonner, lucide-react, react-syntax-highlighter — already installed, need wiring only

### UAT Carryover
- UAT-4: container not released after exec timeout in sandbox-socket.ts — pool.release() and sessions.delete() never called in the timeout branch — fix in Phase 22

## Session Continuity

Next action: `/gsd:plan-phase 19`
