# Architecture Research

**Domain:** UI/UX & Feature Polish — integrating layout, zoom, AI insertion, chat persistence, project management, and file CRUD into the existing iTECify v1.2 architecture.
**Researched:** 2026-03-30
**Confidence:** HIGH — based on direct codebase inspection of all relevant files.

---

## System Overview (Current State — v1.2)

```
Browser (port 3000 — Next.js 15 App Router)
  EditorShell.tsx
    │
    ├── [left] FileTree (w-[240px], collapsible)
    │
    ├── [center] TabBar + CollaborativeEditor
    │     Monaco bound to Y.Map('files') via y-monaco
    │
    └── [right panel, w-[280px]]
          ├── AIPanelTabs → ChatSidebar  ← top half
          └── TerminalPanel              ← bottom half (CURRENT)

Socket.io (port 3002 — Express)
  sandbox:run / terminal:input / terminal:output
  ai:suggest / ai:abort / ai:status

Hocuspocus (port 3001 — EXCLUSIVE Y.js WebSocket)
  Y.Doc: files (Y.Map<Y.Text>)
         fileTree (Y.Array<FileNode>)
         ai-suggestions (Y.Map<AISuggestion>)
         metadata (Y.Map<any>)

PostgreSQL (port 5432)
  User / Account / Session / VerificationToken / Project
```

---

## Integration Analysis by Feature

### 1. Layout Restructure: Terminal to Bottom Panel

**Current structure in EditorShell.tsx:**
```
<div className="flex flex-1 overflow-hidden">       ← content row
  [left]  FileTree sidebar
  [center] TabBar + Editor
  [right]  AIPanelTabs (top) + TerminalPanel (bottom)
```

**Target structure:**
```
<div className="h-screen flex flex-col overflow-hidden">
  [top bar]
  <div className="flex flex-1 overflow-hidden">     ← main row
    [left]  FileTree sidebar
    [center + right] flex-1 flex-col
      <div className="flex flex-1 overflow-hidden"> ← editor row
        [center] TabBar + Editor
        [right]  AIPanelTabs (full height)
      </div>
      <div className="h-[200px] shrink-0">          ← bottom panel
        TerminalPanel
      </div>
  </div>
```

**Component changes:**
- `EditorShell.tsx` — MODIFIED: restructure JSX only, no logic changes.
  - Remove `TerminalPanel` from the right panel.
  - Add a new bottom panel `<div>` below the main editor row.
  - Add a drag handle `<div>` between the editor row and the bottom panel.
  - Right panel `AIPanelTabs` expands to full height (remove the top/bottom split).
- `TerminalPanel.tsx` — NO CHANGE: the component itself is agnostic to its container.

**Drag handle implementation:**
Use a controlled height via `useState<number>(200)` and a `onMouseDown` / `onMouseMove` `useEffect` in `EditorShell`. CSS `cursor-row-resize` on the drag divider. No new library needed.

**Key constraint respected:** TerminalPanel still receives the same `socket` prop (Socket.io on port 3002). The move is purely cosmetic/layout.

---

### 2. In-App Zoom: CSS Custom Properties + Context

**No existing infrastructure.** This is a greenfield addition.

**Approach:** CSS custom property `--editor-font-size` set on the root `<html>` element or a wrapper `<div>` using `document.documentElement.style.setProperty`. Zustand store or a React context holds the zoom level (e.g., `0.8` to `1.4`, step `0.1`).

**Implementation pattern:**
```
apps/web/src/lib/zoom/useZoom.ts        — Zustand slice: zoomLevel, increase, decrease, reset
apps/web/src/components/editor/ZoomControls.tsx — + / − buttons in top bar
```

**What respects zoom:**
- Monaco font size — `editor.updateOptions({ fontSize: BASE * zoomLevel })` called in `CollaborativeEditor` via a `useEffect` watching zoom level.
- Terminal font size — `terminal.options.fontSize = BASE * zoomLevel` called in `TerminalPanel` via the same pattern.
- Panel widths (sidebar, right panel) — multiply base widths by zoomLevel.
- shadcn/ui components — inherit from CSS custom property if Tailwind config uses it.

**Sidebar toggle buttons** (left/right):
- Left sidebar toggle already exists in EditorShell (`sidebarCollapsed` state + `ChevronLeft/Right` button in top bar). No change needed in the toggle logic, but the button could be visually improved.
- Right sidebar (AI panel) toggle: new `aiPanelCollapsed` state analogous to `sidebarCollapsed`. Add `w-0` / `w-[280px]` class toggle.

**EditorShell changes:** Add `aiPanelCollapsed` state. Add toggle button for right panel in top bar. Pass zoom context to Monaco and terminal.

---

### 3. AI Code Insertion Modes

**Current accept flow (AIPeer.acceptSuggestion):**
The server-side AIPeer writes `ytext.insert(charOffset, suggestion.code)` at `suggestion.lineStart`. This is a single insertion at a computed byte offset.

**Problem with current approach for "replace file" and "diff" modes:** The accept happens server-side in `AIPeer.ts` via `POST /api/ai/accept`. The server has no access to a Monaco editor instance or cursor position. Cursor-relative insertion requires the client to know the cursor position.

**Recommended approach for v2.0:**

Move accept-side writes to the **client**. The client has the Monaco editor instance and can apply the change directly to the `Y.Text` via `ydoc.transact()`. The server's `POST /accept` becomes a status-only update (marks suggestion as 'accepted' in Y.Map without writing to Y.Text).

Three insertion modes for the Accept button in `SuggestionPanel`:

| Mode | What Happens |
|------|-------------|
| Replace file | `ytext.delete(0, ytext.length); ytext.insert(0, suggestion.code)` |
| Insert at cursor | `ytext.insert(cursorOffset, suggestion.code)` where `cursorOffset` comes from the Monaco editor via a prop |
| Diff preview | Render a read-only Monaco diff editor (or a simple line-by-line diff); user confirms; then apply replace or insert |

**Data flow for insert at cursor:**
```
EditorShell → passes monacoEditorRef (RefObject<IStandaloneCodeEditor>) to AIPanelTabs → SuggestionPanel
SuggestionPanel: on "Insert at cursor" click:
  const position = monacoEditorRef.current?.getPosition()
  const model = monacoEditorRef.current?.getModel()
  const offset = model?.getOffsetAt(position) ?? 0
  ydoc.transact(() => {
    ytext.insert(offset, suggestion.code)
    suggestionsMap.set(id, { ...suggestion, status: 'accepted' })
  })
```

**Server route change (POST /accept):**
```typescript
// apps/server/src/routes/ai.router.ts — MODIFIED (additive)
// Add optional `insertionMode` and `cursorOffset` to body, but default behavior
// is now just status update; client handles Y.Text write.
// Alternatively: keep server-side accept for backward compat, add client-side
// modes as a separate client-only path.
```

**Recommended:** For v2.0, add client-side insertion paths in `SuggestionPanel` using the Monaco ref. Keep `POST /accept` for the simple "replace at lineStart" path (backward compat). No new socket events needed.

**New prop threading:**
- `CollaborativeEditor` exposes `editorRef` via `useImperativeHandle` or a forwarded ref.
- `EditorShell` holds the ref and passes it to `AIPanelTabs` → `SuggestionPanel`.

**Socket contract changes required:** None. The insertion modes are purely client-side Y.Text writes.

---

### 4. Chat History Persistence

**Current state:** `useAIStore` (Zustand, no persist middleware) holds `chatMessages`. Lost on page refresh. Intentional per v1.2 decision (persist middleware caused hydration errors in Next.js 15 App Router).

**Requirement:** Survive page refresh, tied to project.

**Analysis of storage options:**

| Option | Pros | Cons |
|--------|------|------|
| Y.Doc `metadata` map | Zero new infra; auto-synced across peers | Y.Doc stores CRDT data forever; chat history grows unboundedly in SQLite; metadata map not designed for arrays |
| PostgreSQL (new `ChatMessage` model) | Correct home for relational/persistent data; queryable; bounded by API route | Requires new Prisma model + migration + new API routes |
| Both (Y.Doc for live session + DB for persistence) | Best UX | More complex; sync logic needed |

**Recommendation: PostgreSQL only.**
- Add `ChatMessage` model to Prisma schema (projectId, role, content, createdAt).
- New API routes in Next.js App Router: `GET /api/projects/[id]/chat` and `POST /api/projects/[id]/chat`.
- On `ChatSidebar` mount, fetch existing messages from the API and hydrate the Zustand store.
- On each new message (user + assistant), POST to the API.

**PeerManager idle teardown (30s) interaction:**
The 30s idle teardown destroys the AIPeer HocuspocusProvider connection when no streaming is active. This has no bearing on chat history persistence since:
1. Chat messages are now persisted to PostgreSQL, not Y.Doc.
2. The 30s timer only affects the server-side AIPeer Y.js connection, not the client-side Zustand store or the PostgreSQL API.

No conflict. PeerManager lifecycle is unchanged.

**Zustand hydration fix:** Load from API in a `useEffect` on mount (runs client-side only), bypassing the hydration error that `persist` middleware causes. This is the correct Next.js 15 App Router pattern.

**New API routes (Next.js App Router — apps/web/src/app/api):**
```
GET  /api/projects/[id]/chat        → returns ChatMessage[]
POST /api/projects/[id]/chat        → creates a ChatMessage, returns created record
```

**New Prisma model:**
```prisma
model ChatMessage {
  id        String   @id @default(cuid())
  projectId String
  role      String   // 'user' | 'assistant'
  content   String   @db.Text
  createdAt DateTime @default(now())
  project   Project  @relation(fields: [projectId], references: [id], onDelete: Cascade)
}
```

---

### 5. Project Rename and Delete

**Current state:**
- `ProjectCard` is a plain `<Link>` with no actions.
- `ProjectGrid` renders cards, no edit affordances.
- Prisma `Project` model exists with `id`, `name`, `ownerId`, `createdAt`.

**Required changes:**

**Dashboard:**
- `ProjectCard.tsx` — MODIFIED: add a `DropdownMenu` (shadcn) with "Rename" and "Delete" options.
- A `RenameProjectDialog.tsx` — NEW: controlled dialog with a text input, `PATCH /api/projects/[id]`.
- `DeleteProjectDialog.tsx` (or inline confirm) — NEW: confirm dialog, `DELETE /api/projects/[id]`.
- `ProjectGrid.tsx` — may need `'use client'` conversion if it currently relies on server-rendered data and mutation revalidation requires client state. Use Next.js `router.refresh()` after mutation to revalidate server component data without a full page reload.

**Editor (in-editor rename):**
- `EditorShell.tsx` — MODIFIED: the project name in the top bar (currently renders `{projectId}` — should render project name). Clicking it opens an inline rename input or dialog.
- Currently, the top bar shows `projectId` (cuid), not the human-readable project name. The `EditorLoader.tsx` fetches project data — pass `project.name` as a prop to EditorShell.

**New API routes (Next.js App Router):**
```
PATCH  /api/projects/[id]    → body: { name: string } → prisma.project.update
DELETE /api/projects/[id]    → prisma.project.delete (cascades to ChatMessage, via Prisma relation)
```

**Auth guard:** All API routes must verify session via `auth()` and confirm `project.ownerId === session.user.id` before mutating.

**No Express server changes required.** Project name is PostgreSQL metadata; the collaborative Y.Doc document name is the project ID (immutable). Renaming a project does not rename the Hocuspocus room.

---

### 6. File Rename and Delete in File Tree

**Current state:**
- `useFileTree.ts` already implements `renameFile(id, newName)` and `deleteFile(id)` as Y.Array mutations inside `ydoc.transact()`.
- `FileTree.tsx` and `FileTreeContextMenu.tsx` already exist.
- `EditorShell.tsx` already wires `onRenameFile={renameFile}` and `onDeleteFile`.

**What is missing:**
- Visual affordance for inline rename: `RenameInput.tsx` already exists in `apps/web/src/components/editor/RenameInput.tsx`. Verify it is wired to `FileTree`.
- Delete confirmation (optional for v2.0 — the delete is instant; a confirm dialog or toast undo could be added).

**No server changes needed.** File tree operations are pure Y.Doc mutations that propagate via Hocuspocus to all peers. The Express server has no awareness of file tree state.

**File rename mutation pattern (already in useFileTree.ts):**
```
ydoc.transact() {
  1. Delete old FileNode at index i from Y.Array('fileTree')
  2. Insert new FileNode (same id, new name, new path) at index i
  3. Copy Y.Text content: filesMap.delete(oldPath); filesMap.set(newPath, newText)
  4. For directories: update all descendant paths recursively
}
```

**Key observation:** The rename copies Y.Text content to a new key rather than moving it, because Y.Text instances are tied to their key identity in Y.Map. This means concurrent edits to the file during rename are NOT preserved — a known limitation documented in the existing code. Acceptable for v2.0.

---

## Component Responsibility Map (v2.0 Target)

| Component | Status | Changes |
|-----------|--------|---------|
| `EditorShell.tsx` | MODIFIED | Layout restructure (terminal → bottom); add right panel toggle; pass Monaco ref to AI panel; show project name from prop |
| `TerminalPanel.tsx` | NO CHANGE | Agnostic to container position |
| `AIPanelTabs.tsx` | MODIFIED | Expands to full height after terminal removed; receives Monaco editor ref prop |
| `ChatSidebar.tsx` | MODIFIED | Add fetch-on-mount for chat history from API; POST each message pair to API |
| `SuggestionPanel.tsx` | MODIFIED | Add insertion mode buttons; accept client-side Y.Text writes; receive Monaco editor ref |
| `CollaborativeEditor.tsx` | MODIFIED | Expose `editorRef` via forwarded ref or callback prop |
| `FileTree.tsx` | LIKELY NO CHANGE | Already has rename/delete wired |
| `ProjectCard.tsx` | MODIFIED | Add dropdown with rename/delete actions |
| `ProjectGrid.tsx` | MODIFIED | Client conversion if needed for mutation feedback |
| `DashboardHeader.tsx` | POSSIBLE MINOR | No structural change expected |
| `ZoomControls.tsx` | NEW | Buttons for zoom in/out/reset in top bar |
| `useZoom.ts` | NEW | Zustand slice for zoom level |
| `RenameProjectDialog.tsx` | NEW | Dialog component for project rename |
| `DeleteProjectDialog.tsx` | NEW | Confirm dialog for project delete |

---

## New API Routes Required

All routes live in `apps/web/src/app/api/` (Next.js App Router).

| Route | Method | Handler | Notes |
|-------|--------|---------|-------|
| `/api/projects/[id]` | PATCH | Update project name | Verify session + ownership |
| `/api/projects/[id]` | DELETE | Delete project + cascade | Verify session + ownership |
| `/api/projects/[id]/chat` | GET | Return ChatMessage[] for project | Verify session + ownership |
| `/api/projects/[id]/chat` | POST | Create new ChatMessage | Verify session + ownership |

**No new Express routes on port 3002.** All new routes are Next.js API routes touching PostgreSQL only.

---

## New Socket Events Required

**None.** All v2.0 features are either:
- Pure layout/CSS changes (zoom, terminal relocation).
- Y.Doc mutations via existing Hocuspocus connection (file operations).
- Next.js API routes to PostgreSQL (chat persistence, project management).
- Client-side Y.Text writes (AI insertion modes).

The existing `socket-events.ts` contract is unchanged.

---

## Data Flow Paths

### Chat Persistence Load Flow

```
ChatSidebar mounts (client-side)
  → useEffect: fetch GET /api/projects/[id]/chat
  → response: ChatMessage[]
  → useAIStore.setState({ chatMessages: [...existing] })
  → component re-renders with hydrated history
```

### Chat Persistence Save Flow

```
User submits prompt → addMessage(userMsg) to Zustand
  → POST /api/projects/[id]/chat { role: 'user', content }

AI stream completes → updateMessage(id, { status: 'done' })
  → POST /api/projects/[id]/chat { role: 'assistant', content: finalContent }
  (POST happens after status becomes 'done', not during streaming)
```

### AI Insert at Cursor Flow

```
User clicks "Insert at cursor" in SuggestionPanel
  → read cursorOffset from monacoEditorRef.current
  → ydoc.transact(() => {
      ytext.insert(cursorOffset, suggestion.code)
      suggestionsMap.set(id, { ...suggestion, status: 'accepted' })
    })
  → Hocuspocus broadcasts CRDT update to all peers
  → Monaco y-monaco binding auto-applies change
  → No server round-trip required
```

### Project Rename Flow (Dashboard)

```
User clicks "Rename" in ProjectCard dropdown
  → RenameProjectDialog opens with current name
  → User submits new name
  → PATCH /api/projects/[id] { name: newName }
  → Server: prisma.project.update + ownership check
  → router.refresh() to revalidate server component data
  → ProjectGrid re-renders with updated name
```

### Terminal Bottom Panel Resize Flow

```
User drags resize handle
  → onMouseMove: compute deltaY from drag start
  → setTerminalHeight(Math.max(80, Math.min(500, newHeight)))
  → bottom panel <div> height updates via inline style
  → TerminalPanel ResizeObserver fires fitAddon.fit()
  → terminal.emit('terminal:resize', cols, rows) to socket
```

---

## Build Order

This order respects compilation dependencies and minimizes integration risk.

**Phase A — Foundation (no UI impact, can be done first)**

1. **Prisma schema + migration** — Add `ChatMessage` model. Run migration. `apps/server/prisma/schema.prisma`.
2. **Chat API routes** — `GET/POST /api/projects/[id]/chat`. No frontend dependency.
3. **Project mutation API routes** — `PATCH/DELETE /api/projects/[id]`. No frontend dependency.

**Phase B — Layout restructure (high-impact, must precede AI insertion)**

4. **EditorShell layout restructure** — Move terminal to bottom panel with drag handle. This changes how `TerminalPanel` and `AIPanelTabs` are positioned. Do before anything else that modifies EditorShell.
5. **Sidebar toggles + zoom controls** — Add right panel toggle state and `ZoomControls` to the top bar. `useZoom` Zustand slice.

**Phase C — AI interaction improvements (depends on layout + Monaco ref)**

6. **CollaborativeEditor exposes Monaco ref** — Prerequisite for insertion modes.
7. **AI insertion modes in SuggestionPanel** — Add insertion mode buttons; wire Monaco ref. Depends on step 6.
8. **Chat history persistence in ChatSidebar** — Wire API routes from Phase A. Depends on steps 2 and layout from step 4.

**Phase D — Project and file management**

9. **ProjectCard dropdown + dialogs** — Rename/delete project. Wires PATCH/DELETE from step 3.
10. **File tree rename/delete verification** — Confirm `RenameInput` and context menu delete are fully wired. Likely already working; validate and add toast feedback.

**Phase E — Polish and bug fixes**

11. **Toast notifications audit** — Add `toast.success/error` for all mutation paths: project rename, project delete, file rename, file delete, chat save failure, AI insertion.
12. **UAT-4 fix** — sandbox timeout: ensure `sandbox:error` with "timed out" message displays in red in terminal (already happens per TerminalPanel code at line 114-118) AND container is released (bug in `sandbox-socket.ts` timeout handler — container not released after 30s SIGINT).

---

## Anti-Patterns to Avoid

### Anti-Pattern 1: Storing Chat History in Y.Doc metadata

**What people do:** Add an array to `Y.Map('metadata')` and push chat messages into it.
**Why it is wrong:** Y.Doc state in Hocuspocus SQLite is append-only in practice (deletions create tombstones in CRDT). Chat history is linear relational data, not collaborative. Metadata map is not designed for arrays. Unbounded growth corrupts the CRDT document over time.
**Do this instead:** PostgreSQL via the `ChatMessage` model. Load on mount via API route.

### Anti-Pattern 2: Calling POST /api/ai/accept for Cursor-Relative Insertion

**What people do:** Send cursor position to the server and have AIPeer apply the insert server-side.
**Why it is wrong:** The server has no concept of "cursor position" — that is Monaco editor state. The server would need to accept an arbitrary character offset with no validation. The accept logic in AIPeer.acceptSuggestion already computes offset from `lineStart`, which may not match the editor cursor.
**Do this instead:** Client-side `ydoc.transact()` with the cursor offset from Monaco. Server `POST /accept` is for status updates only.

### Anti-Pattern 3: Socket.io Persist Middleware for Chat State

**What people do:** Add `persist` middleware to `useAIStore` to localStorage.
**Why it is wrong:** This was already descoped in v1.2 (`No persist middleware in useAIStore` key decision). Next.js 15 App Router causes hydration mismatches because server-rendered HTML has no localStorage access. The server renders empty state, but persist middleware rehydrates from localStorage on the client, causing a mismatch.
**Do this instead:** Fetch from the chat API in a `useEffect` (client-only) and populate Zustand state without persist middleware.

### Anti-Pattern 4: Renaming the Hocuspocus Room When Renaming a Project

**What people do:** Try to rename the Hocuspocus document (the room) when the project name changes.
**Why it is wrong:** The Hocuspocus room name is the project `id` (a cuid), not the human-readable name. Renaming the room would break all active collaborator connections and orphan the SQLite persistence record.
**Do this instead:** Project name is PostgreSQL metadata only. The Hocuspocus room name (project id) never changes.

### Anti-Pattern 5: Blocking EditorShell Render on Chat History Fetch

**What people do:** Make ChatSidebar suspend or block render while fetching chat history from the API.
**Why it is wrong:** Chat history is non-critical path. Blocking the editor render to load chat history degrades perceived performance.
**Do this instead:** Render ChatSidebar immediately (possibly empty or with a skeleton). Fire the fetch in `useEffect`. Populate state when it resolves. The editor is usable immediately.

---

## Integration Boundaries Summary

| Boundary | Communication | Notes |
|----------|---------------|-------|
| EditorShell ↔ TerminalPanel | Props: `projectId`, `socket` (unchanged) | Terminal move is layout-only |
| EditorShell ↔ AIPanelTabs ↔ SuggestionPanel | Props: add `editorRef` thread-through | New prop for cursor insertion |
| ChatSidebar ↔ Next.js API | fetch GET/POST `/api/projects/[id]/chat` | No socket involvement |
| ProjectCard ↔ Next.js API | fetch PATCH/DELETE `/api/projects/[id]` | Session-guarded |
| FileTree ↔ Y.Doc | Direct `ydoc.transact()` via useFileTree hook (existing) | No server changes |
| AIPeer ↔ Hocuspocus | Unchanged — ws://localhost:3001 | Two-port constraint preserved |
| Socket.io ↔ Express (port 3002) | Unchanged — no new events for v2.0 | |

---

## Sources

Direct codebase inspection (confidence: HIGH):

- `/apps/web/src/components/editor/EditorShell.tsx` — current layout structure, socket wiring, sidebarCollapsed state pattern
- `/apps/web/src/components/editor/TerminalPanel.tsx` — component is container-agnostic, ResizeObserver drives fit
- `/apps/web/src/components/editor/AIPanelTabs.tsx` — thin wrapper; currently passes all props to ChatSidebar
- `/apps/web/src/components/editor/ChatSidebar.tsx` — Zustand state, no persist; streaming Y.Map observer pattern
- `/apps/web/src/components/editor/SuggestionPanel.tsx` — Y.Map observer; accept/reject calls POST /api/ai/accept|reject
- `/apps/web/src/lib/ai/useAIStore.ts` — no persist middleware; chatMessages and selectedModel
- `/apps/web/src/lib/editor/useFileTree.ts` — full CRUD: renameFile, deleteFile, addFile, duplicateFile all as ydoc.transact()
- `/apps/web/src/components/dashboard/ProjectCard.tsx` — plain Link with no actions; no dropdown
- `/apps/web/src/app/(dashboard)/dashboard/page.tsx` — server component; fetches projects with Prisma
- `/apps/server/src/routes/ai.router.ts` — POST /accept calls peer.acceptSuggestion server-side
- `/packages/ai-peer/src/AIPeer.ts` — acceptSuggestion inserts at lineStart offset via ytext.insert; server-side only
- `/apps/server/src/sandbox-socket.ts` — timeout at line 121-127: SIGINT sent, sandbox:error emitted, but container NOT released (UAT-4 bug confirmed)
- `/apps/server/prisma/schema.prisma` — Project model has id/name/ownerId/createdAt; no ChatMessage yet
- `/packages/shared/src/socket-events.ts` — confirmed: no new socket events needed for v2.0 features
- `/packages/shared/src/yjs-schema.ts` — YDOC_KEYS confirmed; AISuggestion has file/lineStart/lineEnd for server-side insertion

---

*Architecture research for: iTECify v2.0 UI/UX & Feature Polish*
*Researched: 2026-03-30*
