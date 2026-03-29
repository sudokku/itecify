---
phase: 07-collaborative-editor-file-system-and-presence
plan: 02
subsystem: ui
tags: [monaco, yjs, y-monaco, MonacoBinding, awareness, cursor-presence, react, next.js]

# Dependency graph
requires:
  - phase: 07-01
    provides: useYjsProvider hook, colors.ts cursor palette, HocuspocusProvider setup
provides:
  - Three-panel editor layout (240px file tree area, flex-1 Monaco center, 280px right panel)
  - CollaborativeEditor component with MonacoBinding for real-time Y.js sync
  - EditorCursorStyles dynamic CSS injection for per-user colored cursors with name flags
  - useMonacoTabs hook for open tab list, model cache, and view state cache
  - editor/[id]/page.tsx server component with dynamic ssr:false import of EditorShell
affects: [07-03, 07-04]

# Tech tracking
tech-stack:
  added: [y-monaco, @monaco-editor/react]
  patterns:
    - MonacoBinding destroy-before-setModel pattern for clean tab switching
    - switchingRef guard prevents rapid tab-switch race condition
    - Dynamic CSS injection from Y.js awareness state for cursor presence
    - Server component shell + ssr:false dynamic import for Monaco (browser-only)

key-files:
  created:
    - apps/web/src/app/editor/[id]/page.tsx
    - apps/web/src/components/editor/EditorShell.tsx
    - apps/web/src/components/editor/EditorCursorStyles.tsx
    - apps/web/src/components/editor/CollaborativeEditor.tsx
    - apps/web/src/lib/editor/useMonacoTabs.ts
  modified: []

key-decisions:
  - "switchingRef boolean guard in CollaborativeEditor prevents stale MonacoBinding from rapid tab switching"
  - "Model cache (modelCache ref) survives tab close — fast re-open without Y.Text re-init"
  - "EditorCursorStyles uses CSS.escape on user.name to prevent XSS via awareness injection"
  - "itecify-dark Monaco theme matches UI-SPEC exactly: bg #09090b, gutter #0f0f12, line highlight #18181b"

patterns-established:
  - "MonacoBinding lifecycle: destroy → setModel → new MonacoBinding (always in this order)"
  - "View state cache: save before model switch, restore after — preserves cursor position and scroll per file"
  - "EditorCursorStyles: single style element in document.head, recreated on awareness change"

requirements-completed: [COLLAB-01, UI-02, UI-04, PRES-01, PRES-02]

# Metrics
duration: 3min
completed: 2026-03-29
---

# Phase 07 Plan 02: Collaborative Editor Core Summary

**Monaco editor with real-time Y.js MonacoBinding, per-user cursor CSS injection via awareness, three-panel layout shell, and multi-file model/view-state management hook**

## Performance

- **Duration:** ~2 min
- **Started:** 2026-03-29T00:55:04Z
- **Completed:** 2026-03-29T00:57:08Z
- **Tasks:** 2
- **Files modified:** 5

## Accomplishments

- Server component editor page dynamically imports EditorShell with ssr:false (Monaco requires browser globals)
- EditorShell renders three-panel layout: 240px file tree area, flex-1 Monaco center with tab bar, 280px right panel with AI Peer and Terminal placeholders
- CollaborativeEditor creates MonacoBinding per active file, destroys and recreates on tab switch with switchingRef race guard, saves/restores view state per model
- EditorCursorStyles injects dynamic CSS for yRemoteSelectionHead-${clientId} per remote user from Y.js awareness state
- useMonacoTabs manages open tab list, model cache (survives tab close), view state cache, and model creation/disposal

## Task Commits

Each task was committed atomically:

1. **Task 1: Editor page, EditorShell layout, and EditorCursorStyles** - `98a725e` (feat)
2. **Task 2: CollaborativeEditor with MonacoBinding and useMonacoTabs hook** - `4513e40` (feat)

**Plan metadata:** (docs commit to follow)

## Files Created/Modified

- `apps/web/src/app/editor/[id]/page.tsx` - Server component, async params, dynamic(EditorShell, ssr:false), Suspense fallback
- `apps/web/src/components/editor/EditorShell.tsx` - Top-level 'use client' layout, useYjsProvider, three-panel grid, connection status in top bar
- `apps/web/src/components/editor/EditorCursorStyles.tsx` - Dynamic style element injection for yRemoteSelectionHead per awareness clientID
- `apps/web/src/components/editor/CollaborativeEditor.tsx` - Monaco + MonacoBinding, itecify-dark theme, tab switch guard, view state cache
- `apps/web/src/lib/editor/useMonacoTabs.ts` - Open tabs state, model cache ref, view state cache ref, openTab/closeTab/closeTabByPath/getOrCreateModel

## Decisions Made

- switchingRef boolean guard in CollaborativeEditor prevents stale MonacoBinding from rapid tab switching (avoids doubled characters / orphaned Y.Text listeners)
- Model cache survives tab close — fast re-open without Y.Text re-init, only view state is cleared on close
- CSS.escape on user.name in EditorCursorStyles prevents XSS via awareness content injection
- itecify-dark Monaco theme colors match UI-SPEC exactly: editor.background #09090b, gutter #0f0f12, lineHighlight #18181b, selection #6366f140, cursor #e4e4e7

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Plan 03 (file tree) can plug directly into EditorShell's 240px left panel and call `openTab(filePath, fileName)` from useMonacoTabs
- Plan 04 (presence bar) can plug into EditorShell's top bar presence area using the same awareness from useYjsProvider
- CollaborativeEditor is wired and waiting — opening a file via openTab will immediately enable real-time collaborative editing

---
*Phase: 07-collaborative-editor-file-system-and-presence*
*Completed: 2026-03-29*
