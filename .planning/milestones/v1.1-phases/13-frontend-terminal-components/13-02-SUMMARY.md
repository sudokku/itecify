---
phase: 13-frontend-terminal-components
plan: "02"
subsystem: frontend
tags: [socket.io, react, ssr-safety, dynamic-import, run-button, editor-shell]
dependency_graph:
  requires:
    - apps/web/src/components/editor/TerminalPanel.tsx (from 13-01)
    - packages/shared/src/socket-events.ts (ServerToClientEvents, ClientToServerEvents, SandboxStatus)
    - apps/web/src/components/ui/button.tsx (shadcn Button)
  provides:
    - apps/web/src/components/editor/RunButton.tsx (RunButton component)
    - apps/web/src/components/editor/EditorShell.tsx (EditorShell component with socket lifecycle)
    - apps/web/src/app/editor/[id]/page.tsx (server component rendering EditorShell)
  affects:
    - /editor/[id] route (now renders full terminal + run button UI)
tech_stack:
  added: []
  patterns:
    - "Socket prop threading: socket created in EditorShell, passed down to RunButton and TerminalPanel"
    - "Two-layer SSR defense: use client + dynamic ssr:false in EditorShell for TerminalPanel"
    - "CSS display toggle (style={{ display: terminalVisible ? 'block' : 'none' }}) preserves xterm instance"
    - "Named handler refs for socket.off cleanup in RunButton"
key_files:
  created:
    - apps/web/src/components/editor/RunButton.tsx
    - apps/web/src/components/editor/EditorShell.tsx
  modified:
    - apps/web/src/app/editor/[id]/page.tsx
decisions:
  - "Socket state initialized to null — RunButton and TerminalPanel only render when socket is non-null, preventing prop type violations before connection"
  - "handleConnect re-sets socket state reference — ensures React re-renders after connection (socket ref alone would not trigger re-render)"
  - "io() query param passes projectId for server-side room assignment — harmless if server ignores, useful if server reads query.projectId"
metrics:
  duration: "88s"
  completed_date: "2026-03-29"
  tasks_completed: 2
  files_created: 2
  files_modified: 1
---

# Phase 13 Plan 02: RunButton, EditorShell, and Editor Page Summary

**One-liner:** Language-aware RunButton (node/python detection, sandbox:run emission, status-gated disabled state) and EditorShell (socket.io lifecycle, dynamic SSR-safe TerminalPanel, CSS show/hide toggle) wired into the editor/[id] server component.

## What Was Built

Two tasks executed:

1. **RunButton component** (`apps/web/src/components/editor/RunButton.tsx`) — a `'use client'` component providing:
   - `detectLanguage` maps `.ts`/`.tsx`/`.js`/`.mjs` -> `'node'`, `.py` -> `'python'`, returns `null` otherwise
   - `socket.emit('sandbox:run', projectId, { [activeFile.name]: activeFile.content }, activeFile.name, language)` on click
   - `sandbox:status` listener filtered by `projectId`, named handler ref for proper `socket.off` cleanup
   - Disabled when `!language || status === 'creating' || status === 'running'`
   - shadcn/ui `Button` with `Play` icon from `lucide-react` using `data-icon="inline-start"` for proper spacing

2. **EditorShell component + page.tsx update**:
   - `EditorShell` (`'use client'`): owns socket lifecycle — `io('http://localhost:3002', { query: { projectId } })` on mount, `socket.disconnect()` on unmount
   - `TerminalPanel` loaded via `dynamic(() => import('./TerminalPanel'), { ssr: false })` — two-layer SSR defense
   - Terminal show/hide via `style={{ display: terminalVisible ? 'block' : 'none' }}` — preserves xterm instance
   - RunButton and TerminalPanel only rendered when socket is non-null (connected)
   - Hardcoded `activeFile = { name: 'index.ts', content: 'console.log("hello from iTECify!")' }` as placeholder for Dev 1 Y.Map wiring
   - `apps/web/src/app/editor/[id]/page.tsx` replaced stub with async server component: `await params`, renders `<EditorShell projectId={id} />`
   - Build verified: Next.js 16 Turbopack compiles successfully, `/editor/[id]` is server-rendered on demand, no SSR errors

## Requirements Satisfied

| Requirement | Status |
|-------------|--------|
| TERM-01: Terminal renders in editor page with VS Dark theme and status bar, no SSR crash | Done |
| TERM-05: Run button detects language, emits sandbox:run, disables during execution | Done |

## Commits

| Task | Commit | Message |
|------|--------|---------|
| 1 — RunButton | d7df2b7 | feat(13-02): create RunButton with language detection and sandbox:run emission |
| 2 — EditorShell + page.tsx | 97e565d | feat(13-02): create EditorShell with socket lifecycle and update editor page |

## Deviations from Plan

None — plan executed exactly as written.

The socket state management pattern (`setSocket(s)` on mount + `setSocket(null)` on disconnect) was a minor implementation detail not prescribed by the plan but required for React to re-render when socket state changes. This is an inline detail, not a structural deviation.

## Known Stubs

**1. Demo activeFile in EditorShell**
- **File:** `apps/web/src/components/editor/EditorShell.tsx`, line 28
- **Value:** `{ name: 'index.ts', content: 'console.log("hello from iTECify!")' }`
- **Reason:** Dev 1 wires real file state from Y.Map (Y.Doc `files` key) during Monaco editor integration phase. This stub allows the RunButton to be functional in isolation for Phase 13 testing.
- **Future plan:** Dev 1's Monaco/Y.js integration phase will replace this with the active file from the collaborative Y.Doc.

## Self-Check: PASSED

- apps/web/src/components/editor/RunButton.tsx: FOUND
- apps/web/src/components/editor/EditorShell.tsx: FOUND
- apps/web/src/app/editor/[id]/page.tsx: FOUND (updated)
- commit d7df2b7 (RunButton): FOUND
- commit 97e565d (EditorShell + page.tsx): FOUND
