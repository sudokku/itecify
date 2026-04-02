---
phase: 13-frontend-terminal-components
plan: "01"
subsystem: frontend
tags: [xterm, terminal, socket.io, react, ssr-safety]
dependency_graph:
  requires:
    - packages/shared/src/socket-events.ts (ServerToClientEvents, ClientToServerEvents, SandboxStatus)
  provides:
    - apps/web/src/components/editor/TerminalPanel.tsx (TerminalPanel component)
  affects:
    - apps/web/package.json (new dependencies)
tech_stack:
  added:
    - "@xterm/xterm@^6.0.0"
    - "@xterm/addon-fit@^0.11.0"
    - "@xterm/addon-web-links@^0.12.0"
    - "socket.io-client@^4.8.3"
  patterns:
    - "Async dynamic import inside useEffect for SSR safety"
    - "ResizeObserver with offsetWidth guard for show/hide without terminal disposal"
    - "IDisposable cleanup (not terminal.off()) for xterm v6"
    - "Two-layer SSR defense: use client + dynamic ssr:false at parent"
key_files:
  created:
    - apps/web/src/components/editor/TerminalPanel.tsx
  modified:
    - apps/web/package.json
    - package-lock.json
decisions:
  - "Async dynamic import of @xterm/xterm inside useEffect — belt-and-suspenders SSR guard even with use client, since xterm accesses window/document on import"
  - "sandbox:status listener in separate useEffect — keeps terminal lifecycle effect focused; both effects cleaned up independently"
  - "Duplicate sandbox:status listener removed — consolidated to outer useEffect for status bar state; terminal init effect only handles terminal I/O"
metrics:
  duration: "118s"
  completed_date: "2026-03-29"
  tasks_completed: 2
  files_created: 1
  files_modified: 2
---

# Phase 13 Plan 01: TerminalPanel Component Summary

**One-liner:** xterm.js v6 terminal panel with VS Dark theme, bidirectional socket I/O (terminal:input/output/resize), sandbox:error ANSI display, status bar with colored dot, and SSR-safe async dynamic import pattern.

## What Was Built

Two tasks executed:

1. **Dependency installation** — `@xterm/xterm@^6.0.0`, `@xterm/addon-fit@^0.11.0`, `@xterm/addon-web-links@^0.12.0`, and `socket.io-client@^4.8.3` installed into `apps/web`.

2. **TerminalPanel component** (`apps/web/src/components/editor/TerminalPanel.tsx`) — a `'use client'` React component providing:
   - xterm.js terminal with VS Dark theme (VS Code Dark+ palette, 19 color entries)
   - FitAddon + WebLinksAddon loaded before `terminal.open()` (correct order)
   - Bidirectional I/O: `terminal.onData` → `socket.emit('terminal:input', data)` and `socket.on('terminal:output')` → `terminal.write(data)`
   - ResizeObserver with `offsetWidth > 0` guard driving `fitAddon.fit()` + `socket.emit('terminal:resize', cols, rows)`
   - `sandbox:error` events write red ANSI text to terminal (scoped to `projectId`)
   - `sandbox:status` updates status bar with colored dot (green = idle/running, yellow = creating, red = error, gray = stopped)
   - Full cleanup: `IDisposable.dispose()`, `socket.off` with named handler refs, `ro.disconnect()`, `terminal.dispose()`

## Requirements Satisfied

| Requirement | Status |
|-------------|--------|
| TERM-01: xterm.js terminal renders with VS Dark theme | Done |
| TERM-02: typing emits terminal:input socket events | Done |
| TERM-03: terminal:output events render in xterm.js | Done |
| TERM-04: show/hide via CSS preserves xterm instance; ResizeObserver triggers fit+resize | Done |

## Commits

| Task | Commit | Message |
|------|--------|---------|
| 1 — Install deps | 2c3c0d2 | chore(13-01): install xterm.js addons and socket.io-client into apps/web |
| 2 — TerminalPanel | 1571300 | feat(13-01): create TerminalPanel component with xterm.js and socket I/O |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Removed duplicate sandbox:status listener**
- **Found during:** Task 2
- **Issue:** The plan spec included a `handleStatusForTerminal` handler inside the async terminal init effect AND a separate outer `useEffect` for status bar state. Both subscribed to `sandbox:status`, causing double state updates per event.
- **Fix:** Removed `handleStatusForTerminal` from the terminal init effect. The outer `useEffect` (simpler, synchronous, no async complexity) is the single subscriber for status bar state.
- **Files modified:** `apps/web/src/components/editor/TerminalPanel.tsx`
- **Commit:** 1571300 (included in Task 2 commit)

## Known Stubs

None — all socket event wiring is complete and functional. The component accepts a live `Socket` instance as a prop (created by EditorShell in Plan 02).

## Self-Check: PASSED

- apps/web/src/components/editor/TerminalPanel.tsx: FOUND
- .planning/phases/13-frontend-terminal-components/13-01-SUMMARY.md: FOUND
- commit 2c3c0d2 (chore: install deps): FOUND
- commit 1571300 (feat: TerminalPanel): FOUND
