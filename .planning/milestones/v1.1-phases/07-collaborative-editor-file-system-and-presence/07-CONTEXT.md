# Phase 7: Collaborative Editor, File System, and Presence - Context

**Gathered:** 2026-03-29
**Status:** Ready for planning

<domain>
## Phase Boundary

Multiple users simultaneously editing the same project see each other's cursors, can create and navigate files via a shared file tree, and the editor layout provides structural placeholder panels for the terminal and AI peer. Delivers: Monaco+Y.js real-time editing, file tree CRUD via Y.Doc, multi-file tabs, user presence (cursors + avatars), and `getCurrentFileContent()` utility for Dev 2 integration.

**Not in scope:** Project creation/dashboard (Phase 8), terminal functionality (Dev 2), AI peer functionality (Dev 3), Express/Socket.io server (Dev 2).

</domain>

<decisions>
## Implementation Decisions

### Editor Layout & Panels
- Fixed sidebar + flex editor layout: file tree (240px fixed), Monaco editor (flex-1), right panel (280px fixed placeholder)
- Right panel contains two stacked placeholders: "AI Peer (coming soon)" on top, "Terminal (coming soon)" on bottom
- File tree sidebar is collapsible via a toggle button
- Presence bar (connected user avatars) displayed in the top bar, right-aligned — standard pattern (Google Docs, Figma)
- Dark mode only, Zinc theme, shadcn/ui New York variant (carried from Phase 5)

### File Tree Interactions
- File/folder creation: toolbar icons ('+' for file, '+' for folder) at top of file tree, plus right-click context menu
- Full nested folder support — folders can contain folders, expand/collapse with arrow icons (matches FileNode.parentId)
- Rename: inline editing — context menu or F2 triggers editable text field in-place, Enter to confirm, Escape to cancel
- Delete: confirmation dialog before removing — prevents accidental data loss in collaborative sessions
- Context menu items: New File, New Folder, Rename, Delete
- All file tree changes propagate to peers via Y.Array("fileTree") transactions

### Tab Bar & Multi-File UX
- Tab overflow: horizontal scroll with arrow buttons at edges (VS Code pattern)
- No unsaved/modified indicators — Y.js CRDT syncs all changes in real-time, no concept of "unsaved"
- Clicking a file in the tree always opens a new tab (no preview tab pattern — simple and predictable)
- File deleted by another user while open: auto-close the tab with a toast notification "[filename] was deleted by another user", switch to next available tab
- Each tab close button (x) on the tab — standard pattern
- Switching tabs swaps the Monaco Y.Text binding without data loss (known edge case: MonacoBinding destroy on rapid tab switching — needs stress testing)

### Presence & Cursor Display
- Remote cursors: colored thin line cursor with a small name flag floating above — standard collaborative editing pattern
- Color assignment: fixed palette of 8-10 high-contrast colors, assigned by join order rotation
- Presence bar avatars: GitHub profile pictures from OAuth session, small circles (28-32px), overlapping slightly when multiple users present, colored ring matching cursor color
- Current user shown in presence bar with a subtle "You" indicator
- Presence cleanup: awareness state set to null on tab close or disconnect (PRES-03)

### Claude's Discretion
- Exact color palette for cursor colors
- Monaco editor theme configuration (dark theme details)
- Presence bar animation/transitions
- File tree icon set (file type icons vs generic)
- Tab close keyboard shortcut (Ctrl+W or similar)
- Toast notification library/implementation
- Exact layout breakpoints or minimum widths
- MonacoBinding lifecycle management details

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase 7 Requirements
- `.planning/REQUIREMENTS.md` — COLLAB-01, COLLAB-06, PRES-01, PRES-02, PRES-03, UI-02, UI-04, UI-05, UI-06, INTG-01: exact acceptance criteria
- `.planning/ROADMAP.md` §Phase 7 — 5 success criteria that must all pass

### Project Architecture
- `.planning/PROJECT.md` — Two-port architecture, Y.Doc structure, tech stack constraints
- `CLAUDE.md` — Port assignments, Y.Doc keys (YDOC_KEYS), branch conventions

### Shared Contracts
- `packages/shared/src/yjs-schema.ts` — `YDOC_KEYS`, `FileNode` interface (id, name, type, parentId, path), `AISuggestion` interface
- `packages/shared/src/constants.ts` — `PORTS` object (3000, 3001, 3002)

### Upstream Phase Outputs
- `apps/server/src/hocuspocus.ts` — Production Hocuspocus server with JWT auth, SQLite persistence, Y.Doc seeding (Phase 6 output)
- `apps/web/src/app/api/auth/ws-token/route.ts` — WS token endpoint: HS256, sub+exp claims, 5-min TTL (Phase 5 output)
- `.planning/phases/05-auth-foundation-and-ws-token-bridge/05-CONTEXT.md` — Auth decisions: JWT strategy, dark mode, Zinc theme, shadcn/ui New York
- `.planning/phases/06-hocuspocus-server/06-CONTEXT.md` — Hocuspocus decisions: token via ?token= param, open room access, 4401 close code

### Existing Frontend Shell
- `apps/web/src/app/editor/[id]/page.tsx` — Current stub placeholder, to be replaced with full editor layout
- `apps/web/src/components/ui/button.tsx` — shadcn/ui Button component
- `apps/web/src/components/ui/card.tsx` — shadcn/ui Card component
- `apps/web/src/components/providers.tsx` — SessionProvider wrapper
- `apps/web/src/app/layout.tsx` — Root layout

### Known Edge Cases
- `.planning/STATE.md` §Blockers — "MonacoBinding destroy + model.dispose() on rapid tab switching has documented edge cases — add two-user rapid tab-switch stress test"

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- shadcn/ui Button and Card components: use for file tree toolbar, context menus, dialogs
- `providers.tsx` (SessionProvider): already wraps the app — session data available for presence (user name, avatar)
- `@itecify/shared` YDOC_KEYS + FileNode interface: single source of truth for Y.Doc key names and file tree structure
- Hocuspocus server with onAuthenticate returning `{ userId }` in context: client receives userId for presence identity

### Established Patterns
- Dark mode only with Zinc/shadcn/ui New York variant
- TypeScript strict mode, ES2022 target
- Next.js 15 App Router with route groups: `(auth)`, `(dashboard)`, `editor/[id]`
- Auth.js JWT strategy — session available via `useSession()` client-side
- WS token: 5-min TTL, silent auto-refresh before expiry

### Integration Points
- `apps/web/src/app/editor/[id]/page.tsx` — Replace stub with full editor layout component
- Hocuspocus port 3001 — y-websocket client connects here with `?token=` param
- `packages/shared/src/yjs-schema.ts` — FileNode interface defines file tree item shape
- Need new packages: `@monaco-editor/react`, `y-monaco`, `y-websocket`, `y-protocols` (awareness)
- `getCurrentFileContent(ydoc, filePath)` utility to export from `@itecify/shared` for Dev 2 sandbox integration (INTG-01)

</code_context>

<specifics>
## Specific Ideas

No specific requirements — open to standard approaches. All decisions follow established collaborative editor patterns (VS Code, Google Docs, Figma).

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 07-collaborative-editor-file-system-and-presence*
*Context gathered: 2026-03-29*
