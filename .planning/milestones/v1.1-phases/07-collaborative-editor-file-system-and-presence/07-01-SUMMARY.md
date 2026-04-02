---
phase: 07-collaborative-editor-file-system-and-presence
plan: 01
subsystem: ui
tags: [yjs, monaco, hocuspocus, y-monaco, sonner, shadcn, typescript, react, websocket, awareness]

# Dependency graph
requires:
  - phase: 06-hocuspocus-server
    provides: HocuspocusProvider WebSocket server on port 3001 with JWT auth
  - phase: 05-auth-foundation-and-ws-token-bridge
    provides: /api/auth/ws-token endpoint returning short-lived JWT for WS connections
provides:
  - getCurrentFileContent(ydoc, filePath) utility in @itecify/shared for Y.Doc file reads
  - useYjsProvider hook managing HocuspocusProvider lifecycle with token refresh and awareness cleanup
  - 8-color CURSOR_COLORS palette with AI peer reservation (index 5, Violet)
  - getColorForIndex(index) for assigning human user cursor colors
  - Sonner Toaster in root layout for app-wide toast notifications
  - shadcn Dialog, ContextMenu, Input components
affects: [07-02, 07-03, ai-peer, sandbox-integration]

# Tech tracking
tech-stack:
  added:
    - "@monaco-editor/react@4.7.0 — Monaco editor React wrapper"
    - "y-monaco@0.1.6 — Y.js Monaco binding for collaborative editing"
    - "@hocuspocus/provider@3.4.4 — HocuspocusProvider WebSocket client"
    - "yjs@13.6.30 — Y.js CRDT library (added to both apps/web and packages/shared)"
    - "y-protocols@1.0.7 — Y.js encoding protocols"
    - "sonner@2.0.7 — Toast notification library"
  patterns:
    - "Token-as-function pattern for HocuspocusProvider: async token function fetches fresh JWT on every reconnect, preventing stale token issues"
    - "AI peer color reservation: index 5 (Violet #8b5cf6) reserved across all palette assignments via AI_PEER_COLOR_INDEX constant"
    - "Awareness cleanup on both unload event and React cleanup function prevents ghost cursors"

key-files:
  created:
    - packages/shared/src/yjs-utils.ts
    - apps/web/src/lib/editor/colors.ts
    - apps/web/src/lib/editor/useYjsProvider.ts
    - apps/web/src/components/ui/dialog.tsx
    - apps/web/src/components/ui/context-menu.tsx
    - apps/web/src/components/ui/input.tsx
  modified:
    - packages/shared/src/index.ts
    - packages/shared/package.json
    - apps/web/package.json
    - apps/web/src/app/layout.tsx

key-decisions:
  - "Token-as-function for HocuspocusProvider: prevents stale JWT on reconnect — function is called on each (re)connect cycle"
  - "AI_PEER_COLOR_INDEX = 5 (Violet #8b5cf6) reserved in color palette — matches AI_PEER.COLOR from constants.ts"
  - "Sonner Toaster placed inside Providers wrapper in root layout — ensures theme/session context is available for toast actions"

patterns-established:
  - "Provider hook pattern: useYjsProvider encapsulates full HocuspocusProvider lifecycle (create, auth, awareness, destroy)"
  - "Awareness cleanup dual-guard: both window unload event and React useEffect cleanup call setLocalState(null)"

requirements-completed: [INTG-01]

# Metrics
duration: 10min
completed: 2026-03-29
---

# Phase 07 Plan 01: Foundation — Dependencies, Shared Utility, Provider Hook, and Color Palette

**Monaco/Y.js ecosystem installed, getCurrentFileContent exported from @itecify/shared, 8-color CURSOR_COLORS with AI peer reservation, HocuspocusProvider lifecycle hook with JWT token refresh and awareness cleanup, Sonner Toaster wired into root layout**

## Performance

- **Duration:** ~10 min
- **Started:** 2026-03-29T00:50:47Z
- **Completed:** 2026-03-29T01:00:00Z
- **Tasks:** 2
- **Files modified:** 10

## Accomplishments
- Installed all 6 Phase 7 npm packages in apps/web (@monaco-editor/react, y-monaco, @hocuspocus/provider, yjs, y-protocols, sonner) plus yjs in packages/shared
- Created `getCurrentFileContent` utility in packages/shared for Dev 2 sandbox integration — reads from Y.Map('files') with null safety
- Created `useYjsProvider` hook with full HocuspocusProvider lifecycle: token refresh, awareness set on auth, dual cleanup on unload + unmount
- Established 8-color cursor palette with AI peer color reservation at index 5 (Violet #8b5cf6)
- Added Sonner Toaster to root layout and shadcn Dialog/ContextMenu/Input components

## Task Commits

Each task was committed atomically:

1. **Task 1: Install deps, shared utility, and color palette** - `8001684` (feat)
2. **Task 2: useYjsProvider hook and Sonner Toaster** - `e77f24f` (feat)

**Plan metadata:** (docs commit — created after this summary)

## Files Created/Modified
- `packages/shared/src/yjs-utils.ts` - getCurrentFileContent utility reading from Y.Map(YDOC_KEYS.FILES)
- `packages/shared/src/index.ts` - Added `export * from './yjs-utils'` re-export
- `packages/shared/package.json` - Added yjs dependency
- `apps/web/src/lib/editor/colors.ts` - CURSOR_COLORS palette, AI_PEER_COLOR_INDEX=5, getColorForIndex function
- `apps/web/src/lib/editor/useYjsProvider.ts` - HocuspocusProvider lifecycle hook with JWT auth and awareness
- `apps/web/src/app/layout.tsx` - Added Sonner Toaster (dark, bottom-right, richColors)
- `apps/web/package.json` - Added 6 new Phase 7 dependencies
- `apps/web/src/components/ui/dialog.tsx` - shadcn Dialog component (new-york style)
- `apps/web/src/components/ui/context-menu.tsx` - shadcn ContextMenu component
- `apps/web/src/components/ui/input.tsx` - shadcn Input component

## Decisions Made
- Token-as-function for HocuspocusProvider: prevents stale JWT on reconnect — function is called on each (re)connect cycle rather than once at construction
- AI_PEER_COLOR_INDEX = 5 (Violet #8b5cf6) reserved in palette — matches AI_PEER.COLOR constant already defined in packages/shared/src/constants.ts
- Sonner Toaster placed inside Providers wrapper — ensures theme context available for any future toast customization

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- All Phase 7 foundational packages installed; Plans 07-02 and 07-03 can import `useYjsProvider`, `getColorForIndex`, and `getCurrentFileContent` directly
- `getCurrentFileContent` is immediately usable by Dev 2 sandbox integration team via `@itecify/shared`
- shadcn Dialog and ContextMenu ready for file tree UI (Plan 07-02)

---
*Phase: 07-collaborative-editor-file-system-and-presence*
*Completed: 2026-03-29*
