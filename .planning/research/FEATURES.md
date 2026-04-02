# Feature Research

**Domain:** UI/UX & Feature Polish for a collaborative AI-powered web IDE
**Milestone:** v2.0 — UI/UX & Feature Polish
**Researched:** 2026-03-30
**Confidence:** HIGH for layout/toast/project-management patterns (VS Code official docs + verified implementations); MEDIUM for inline diff (Monaco + y-monaco interaction is niche); MEDIUM for chat history persistence approach (multiple viable patterns, choice depends on consistency preference)

---

## Context: What Already Exists

Before categorizing features, the current state matters:

- Terminal is in the **right sidebar bottom half**, sharing space with the AI panel (which occupies the top half). This is the primary layout problem.
- The left sidebar (file tree) has a toggle button in the top bar but **no right-side AI panel toggle** — the right panel is always visible.
- Chat messages are stored in **Zustand with no persistence** — explicitly disabled because the `persist` middleware caused Next.js 15 App Router hydration errors.
- AI suggestions stored in `Y.Map("ai-suggestions")` — **accept currently replaces the entire file content** (see `/api/ai/accept`). The AI writes the full rewritten file; accept is a whole-file replacement.
- `sonner` is already imported in `EditorShell.tsx` (`toast.info`, `toast.success`) — the Toaster provider is **already wired in**.
- File rename and delete exist in the file tree via context menu — but **not in the dashboard** and not on the project name itself.
- The dashboard ProjectCard has no action buttons — it is a plain link to the editor.
- The `sandbox:error` event fires with the message "Execution timed out after 30s" but the container is **not released** after timeout (UAT-4 known bug: `sandbox:status` goes to `idle` but `pool.release()` is never called on timeout path).

---

## Feature Landscape

### Table Stakes (Users Expect These)

Features users assume exist in a code editor environment. Missing these makes the product feel unfinished.

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Terminal at bottom (VS Code layout) | Every developer tool since 2015 puts the terminal below the editor, not beside it. Side terminal is disorienting and wastes horizontal space. | MEDIUM | Requires replacing the current fixed flex layout with a vertical `ResizablePanelGroup` (react-resizable-panels, already in shadcn/ui). The xterm.js `FitAddon` + `ResizeObserver` already handles dynamic sizing — the panel just needs to be repositioned. |
| Resizable terminal/editor split | Users resize constantly. A fixed-height bottom panel is immediately frustrating. | LOW | `ResizableHandle` with `withHandle` from shadcn provides the drag handle. Must wire min/max sizes (terminal min ~100px, editor min ~200px). |
| Right sidebar (AI panel) toggle | The file tree has a toggle; the AI panel does not. Asymmetry is jarring. Users need the full editor width when writing. | LOW | Mirror the existing `sidebarCollapsed` pattern. Add `aiPanelCollapsed` state. Wire to a button in the top bar (right side). |
| Toast notifications for user actions | File created/renamed/deleted, link copied, project renamed — all need brief confirmation. Silence after an action creates doubt. | LOW | `sonner` is already imported and used in two places. Extend to cover all mutations systematically. No new dependency needed. |
| File rename confirmation flow | Right-click rename exists, but the UX is inline input already (via `RenameInput.tsx`). Expected pattern works; just needs to be wired for consistency. | LOW | Already implemented. Ensure it triggers a toast on completion. |
| File delete with confirmation dialog | Deleting a file is destructive. Users expect a "Are you sure?" confirm, especially for directories. | LOW | A `Dialog` confirmation is already used for directory delete in `FileTree.tsx`. Verify it covers all delete paths and is consistent. |
| Project rename | Users name projects hastily. Every project management tool allows rename. Missing this forces creating a new project. | MEDIUM | Requires a Prisma `project.update` call. Can be a dashboard-level action (inline edit on card or dialog) and an in-editor action (click the project name in the top bar). |
| Project delete | Users accumulate test projects. No delete = a cluttered dashboard they cannot manage. | MEDIUM | Requires Prisma `project.delete`. Must cascade-delete associated Y.doc (SQLite Hocuspocus persistence), all containers in the pool for that projectId, and chat history. Requires a confirmation dialog — this is irreversible. |
| AI chat code blocks with syntax highlighting | AI responses contain code. Rendering it as plain text is unreadable. Every AI chat UI (ChatGPT, Claude.ai, Cursor) renders code blocks with syntax highlighting. | MEDIUM | The chat currently uses `<p className="whitespace-pre-wrap">` for all content. Need to detect markdown code fences and render them with a syntax highlighter (react-syntax-highlighter is already installed for SuggestionPanel). Need streaming-safe rendering — code blocks should render even before the closing fence arrives. |
| Copy button on code blocks | Standard expectation in any AI chat UI since 2023. Users copy code into the editor. | LOW | Wraps code block component. Use `navigator.clipboard.writeText`. Show "Copied!" confirmation for 2 seconds. No new dependency. |
| Sandbox timeout error display (UAT-4) | Executing an infinite loop should show a clear red error in the terminal. This is already partially implemented (the error event fires) but the visual display in the terminal is not confirmed working per UAT-4 deferral notes. | LOW | The `sandbox:error` handler in `TerminalPanel.tsx` already writes `\x1b[31mError: ${message}\x1b[0m` in red ANSI. The bug is that the container is **not released** after timeout — `pool.release()` is never called in the timeout branch. Fix is in `sandbox-socket.ts`: add `pool.release(entry.containerId, entry.language)` + `sessions.delete(projectId)` in the timeout handler. |

### Differentiators (Competitive Advantage)

Features that elevate iTECify above a basic collaborative editor. These align with the core value proposition of AI as a first-class collaborator.

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| Inline diff view for AI suggestions | Cursor and GitHub Copilot show you exactly what the AI changed at the line level. Accept/reject is less scary when you can see the diff. Currently iTECify shows the full rewritten file in a card — users cannot see what changed. | HIGH | This is the hardest feature in the milestone. Monaco has a `DiffEditor` component but it conflicts with the existing `y-monaco` binding — you cannot have both active on the same model. The safe approach: use a **side-by-side or inline overlay diff without mounting a second Monaco instance on the live Y.Text model**. Use `monaco.editor.createDiffEditor` on a temporary unbound model for preview only. Accept/reject then applies changes to the Y.Text via the existing accept/reject API. Per-hunk accept/reject requires computing diff hunks (use `diff` npm package or `jsdiff`) and applying them selectively. |
| Per-hunk accept/reject | Surgical AI acceptance — accept the function body but reject the import change. This matches Cursor's inline suggestion UX. | HIGH | Depends on the inline diff view being implemented first. Compute diff hunks client-side, render each hunk with individual accept/reject controls. Apply accepted hunks to Y.Text via `Y.Text.applyDelta`. Rejecting means not applying that hunk. |
| AI code insertion modes (replace / insert at cursor / apply as diff) | Currently the only mode is "replace entire file" (what accept does). Insert at cursor places the code at the Monaco cursor position without replacing anything. Apply as diff shows the diff and lets the user decide. | HIGH | Three distinct behaviors. "Replace file" is the existing path. "Insert at cursor" requires reading Monaco's `editor.getPosition()` and applying a Y.Text delta insert at that offset. "Apply as diff" is the diff view feature above. These modes should be selectable on the suggestion card (radio buttons or dropdown). |
| Chat history persistence (survives refresh) | In-session chat is lost on every refresh. Cursor and Replit persist chat history per project. For a tool where users return to projects over time, losing context is a workflow problem. | MEDIUM | The `persist` middleware in Zustand is ruled out (caused hydration errors per the v1.2 key decisions). Alternatives: (1) store messages in `Y.Map("chat-history")` on the shared Y.Doc — survives refresh, syncs across collaborators, but adds real-time overhead for historical data; (2) store in PostgreSQL via a new `ChatMessage` model — survives refresh and is the cleanest approach, but requires a server endpoint; (3) localStorage keyed by `projectId` — simple, per-browser, no server round-trip. **Recommended:** localStorage keyed by projectId. Avoids hydration issues, works immediately, can be upgraded to server-side later. Do NOT use the Zustand `persist` middleware — write localStorage directly in the store's `addMessage` action, load on mount with `useEffect`. |
| In-app zoom control | VS Code has `Ctrl+=/−` zoom. Replit has a zoom control. For a collaborative tool used on monitors of different sizes, a zoom control that scales all text (editor font, terminal font, sidebar text) is a professional touch. | MEDIUM | Do not use `transform: scale()` on the root element — it breaks Monaco's internal hit-testing and xterm.js measurements. The correct approach: maintain a `zoom` state (steps: 0.8, 0.9, 1.0, 1.1, 1.25, 1.5), apply it as a CSS custom property (`--zoom-factor`), and apply it to: (a) Monaco `editor.updateOptions({ fontSize: BASE_FONT_SIZE * zoom })`, (b) xterm Terminal `terminal.options.fontSize = BASE_FONT_SIZE * zoom` + `fitAddon.fit()`, (c) sidebar/panel text via `font-size: calc(0.875rem * var(--zoom-factor))`. Store in localStorage for persistence across sessions. |
| Better AI chat message UI (typography and bubbles) | The current chat renders user messages in `bg-secondary` and assistant in `bg-card border`. This is functional but not polished. Cursor and Claude.ai have distinct visual treatments for user vs. assistant messages. | LOW | Visual polish only. User messages: right-aligned with a branded background. Assistant messages: left-aligned with avatar indicator. Add timestamps. Add subtle animation on new message arrival. This requires no new dependencies — just CSS and layout changes to `ChatSidebar.tsx`. |

### Anti-Features (Commonly Requested, Often Problematic)

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| Zustand `persist` middleware for chat history | Simplest way to persist Zustand state | Causes hydration errors in Next.js 15 App Router. Already validated as broken in v1.2. The `persist` middleware tries to read from localStorage during SSR and causes a mismatch between server and client render. | Write to localStorage directly in store actions; read on mount in a `useEffect`. |
| Monaco `DiffEditor` mounted on live Y.Text model | Natural choice for showing AI diffs — Monaco has a built-in diff editor | y-monaco binding owns the model. Mounting a second editor (DiffEditor) on the same Y.Text model will cause conflicting edit operations — both editors will fight over the content. This can corrupt the Y.Doc CRDT state. | Create a temporary unbound Monaco model for the "original" content. Use DiffEditor with that temporary model as original and the live model as modified, but in read-only mode for the diff view. Accept writes through the normal Y.Text API. |
| `transform: scale()` root zoom | Simple one-liner that scales everything visually | Breaks Monaco's internal coordinate system (hit testing for cursor placement, selection) and xterm.js's cell measurement (FitAddon calculates wrong terminal dimensions). Both editors use absolute pixel measurements internally. | Zoom each component independently: Monaco via `editor.updateOptions({ fontSize })`, xterm via `terminal.options.fontSize` + `fitAddon.fit()`, UI text via CSS custom property. |
| Soft delete for projects | Prevents accidental loss, easier to recover | Adds complexity (filter all queries, add `deletedAt` to schema, add a "trash" UI). For a v2 polish milestone, this is over-engineering — users expect the delete to be permanent with a confirmation dialog. | Show a confirmation dialog before delete. Make the delete hard. No soft delete for now. |
| Real-time chat broadcast to collaborators | Other users could see the AI chat in real time | Chat is currently per-user (stored in Zustand). Broadcasting it via Y.Doc would make everyone see everyone else's AI queries, which may not be desired. Adds significant complexity to the chat model. | Store chat in localStorage (per user, per project). If collaborative chat is later desired, it becomes a deliberate feature decision, not a side effect of persistence. |

---

## Feature Dependencies

```
[Terminal at bottom]
    └──requires──> [ResizablePanelGroup replacing flex layout]
                       └──depends on──> [react-resizable-panels (shadcn resizable already available)]

[Inline diff view]
    └──requires──> [Diff computation (jsdiff or similar)]
    └──requires──> [Temporary unbound Monaco model for original content]
    └──enables──> [Per-hunk accept/reject]
    └──enables──> [AI insertion mode: apply as diff]

[Per-hunk accept/reject]
    └──requires──> [Inline diff view]
    └──requires──> [Y.Text delta application knowledge (not trivial)]

[AI code insertion modes]
    └──requires──> [Inline diff view] (for "apply as diff" mode)
    └──requires──> [Monaco cursor position API] (for "insert at cursor" mode)
    └──"replace file" mode already works via existing /api/ai/accept endpoint

[Chat history persistence]
    └──independent──> (no other feature depends on it)
    └──enhances──> [Better chat UI] (history visible with better rendering)

[Better chat UI / code blocks]
    └──enhances──> [Chat history persistence] (more history → more code blocks)
    └──independent from all layout changes]

[Project rename + delete]
    └──requires──> [Server action or API endpoint + Prisma schema update]
    └──project delete requires──> [Cascade cleanup: Y.doc SQLite, container pool, chat history]

[In-app zoom]
    └──independent from all other features]
    └──conflicts with──> [transform: scale() approach] (breaks Monaco + xterm)

[Right sidebar toggle]
    └──enables──> [Terminal at bottom] (with sidebar hidden, terminal gets full width at bottom)
    └──independent implementation from terminal relayout]

[UAT-4 timeout fix]
    └──independent from UI features]
    └──fix location: sandbox-socket.ts timeout handler]
    └──fix: add pool.release() + sessions.delete() in the setTimeout callback]
```

### Dependency Notes

- **Inline diff requires careful Monaco model management:** The live Y.Text-bound model must never be the "original" in a DiffEditor. Only the "modified" slot can use the live model, and only in display/read-only mode. Accept must bypass the diff editor and go through the Y.Text API directly.

- **Terminal at bottom is a layout restructure, not a component change:** `TerminalPanel.tsx` itself does not need to change. The change is in `EditorShell.tsx` — replacing the `flex` layout with `ResizablePanelGroup`. The `ResizeObserver` inside `TerminalPanel.tsx` will automatically respond to the new container size.

- **Project delete requires cascade order:** (1) Release any active container for this projectId from the pool, (2) delete the Y.doc from Hocuspocus SQLite (or at minimum, disconnect all providers for this room), (3) delete ChatMessages from PostgreSQL (once persistence is added), (4) delete the Project row from PostgreSQL. If done out of order, orphaned containers or Y.doc state will accumulate.

- **Chat persistence must come before code blocks for full value:** Code blocks in AI responses are only meaningful to re-read if the history survives. Implement persistence before polishing the rendering, or the improved rendering only applies to the current session.

- **Zoom is independent but order matters for terminal:** If zoom is implemented before terminal relayout, the xterm `fitAddon.fit()` call that the zoom triggers will re-calculate based on the current (side) container size. After terminal relayout, the container changes. Ensure `fitAddon.fit()` is called after both zoom changes AND layout changes.

---

## MVP Definition

### Launch With (v2.0 — this milestone)

The non-negotiable items that move the product from "functional but rough" to "production-ready":

- [ ] Terminal at bottom with resizable drag handle — removes the biggest layout complaint
- [ ] Right sidebar (AI panel) toggle — completes the sidebar symmetry
- [ ] Toast notifications for all mutations — file operations, project operations, link copy
- [ ] AI chat code blocks with syntax highlighting and copy button — AI responses are unreadable without this
- [ ] Better chat message bubble UI — visual polish that matches the AI-first product positioning
- [ ] Project rename from dashboard — table stakes for any project management
- [ ] Project delete with confirmation — required for dashboard housekeeping
- [ ] UAT-4 fix: sandbox timeout red error + container release — known bug from v1.1, must not ship to v2.0 still broken

### Add After Core Layout Is Stable (v2.0 or v2.1)

- [ ] Chat history persistence via localStorage — requires layout to be stable first (hydration concerns are layout-adjacent)
- [ ] In-app zoom control — polish feature, implement after layout restructure settles
- [ ] AI insertion modes: replace / insert at cursor — builds on existing accept path, easier once layout is stable
- [ ] File rename / delete toast confirmation — low effort, add alongside project management

### Defer to v2.1+ (High Complexity, High Value)

- [ ] Inline diff view — HIGH complexity due to y-monaco conflict. Requires careful implementation and dedicated research phase
- [ ] Per-hunk accept/reject — depends on inline diff view
- [ ] Apply as diff insertion mode — depends on inline diff view

---

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| Terminal at bottom | HIGH | MEDIUM | P1 |
| Right sidebar toggle | HIGH | LOW | P1 |
| Toast notifications (systematic) | MEDIUM | LOW | P1 |
| AI chat code blocks + copy button | HIGH | MEDIUM | P1 |
| Project rename | HIGH | MEDIUM | P1 |
| Project delete | HIGH | MEDIUM | P1 |
| UAT-4 fix (container release + red error) | HIGH | LOW | P1 |
| Better chat bubble UI | MEDIUM | LOW | P2 |
| Chat history persistence | MEDIUM | MEDIUM | P2 |
| In-app zoom | MEDIUM | MEDIUM | P2 |
| AI insertion modes (replace/insert/diff) | HIGH | HIGH | P2 |
| File rename/delete toast | LOW | LOW | P2 |
| Inline diff view | HIGH | HIGH | P3 |
| Per-hunk accept/reject | HIGH | HIGH | P3 |

**Priority key:**
- P1: Must ship in v2.0
- P2: Should ship in v2.0 if time permits, otherwise v2.1
- P3: Future milestone — requires dedicated research and planning

---

## Competitor Feature Analysis

| Feature | VS Code | Cursor | Replit | Our Approach |
|---------|---------|--------|--------|--------------|
| Terminal position | Bottom panel, resizable via drag handle at top edge | Bottom panel (identical to VS Code) | Bottom panel with toggle button | Move to bottom with shadcn ResizableHandle |
| Sidebar toggle | Ctrl+B toggles left sidebar; secondary sidebar toggle is separate | Same as VS Code | Toggle buttons visible in toolbar | Buttons in top bar (already have left toggle, add right) |
| AI code blocks | N/A (extension-dependent) | Syntax highlighted with copy button, file path in header | Plain text in chat | react-syntax-highlighter (already installed) with copy button |
| AI diff view | GitHub Copilot shows inline diffs | Inline diff with accept/reject per hunk; "Apply" model handles integration | Not prominent in Replit chat | Whole-file diff first (DiffEditor), per-hunk deferred |
| Chat history | Per-workspace SQLite (Copilot) | Persisted per project in VS Code workspace state | Session-based with multi-session management | localStorage keyed by projectId |
| Project management | Rename/delete via OS file system | Same | Rename/delete in dashboard with confirmation | Dialog for rename, confirmation dialog for delete |
| Zoom | Ctrl+= / Ctrl+- / Ctrl+scroll; scales editor + UI | Same | Slider in settings | Per-component zoom via CSS custom property + Monaco/xterm API |
| Toast notifications | Native VS Code notifications (bottom-right toast) | Same | Toast at top of screen | sonner (already wired), bottom-right |

---

## Concrete Behavior Specifications

These describe the exact expected behavior, concrete enough to write requirements from.

### Terminal at Bottom

- The editor area splits horizontally: editor above, terminal below, draggable handle between them.
- Default split: editor 70%, terminal 30% of the content area height.
- Minimum terminal height: 80px (enough to see 3-4 lines). Maximum: 80% of content area.
- The right AI panel remains on the right side (full height, not split by the terminal).
- Layout: `[Left sidebar] | [ResizablePanelGroup vertical: [Editor top] [Handle] [Terminal bottom]] | [AI panel right]`
- The drag handle shows a visible grip (shadcn `withHandle`).
- Terminal height persists in localStorage across sessions.

### Sidebar Toggles

- Left toggle (file tree): already exists. Ensure it emits `toast.info("File tree hidden")` / `toast.info("File tree shown")` — actually, **no** — toggles should NOT toast. They are visual state changes the user can see immediately. No toast needed.
- Right toggle (AI panel): add a `ChevronLeft`/`ChevronRight` button to the top-right of the top bar. When collapsed, the full editor width is available. Transition: `transition-all duration-200 ease-in-out`, mirroring the left sidebar.
- State persists for the session (no need for localStorage on sidebar visibility).

### In-App Zoom

- Zoom levels: 80%, 90%, 100% (default), 110%, 125%, 150%.
- Controls: `+` and `−` buttons in the top bar, or keyboard shortcut `Ctrl+=` / `Ctrl+-`.
- Current zoom level shown as a label (e.g., "100%") between the buttons.
- Effect: Monaco `editor.updateOptions({ fontSize })`, xterm `terminal.options.fontSize` + `fitAddon.fit()`, UI text via `--zoom: <factor>` CSS custom property applied to the root `div` of `EditorShell`.
- Persists in localStorage under key `itecify:zoom`.

### AI Chat Code Blocks

- Detect markdown code fences in message content (``` ``` with optional language identifier).
- Render code blocks with `react-syntax-highlighter` (vscDarkPlus theme, already used in `SuggestionPanel.tsx`) inside the message bubble.
- Show a "Copy" button (clipboard icon) at the top-right of each code block.
- On copy: button label changes to "Copied!" for 1.5 seconds, then reverts. No toast for this — the inline feedback is sufficient.
- Streaming messages: render partial code blocks during streaming. If a code fence is open but not yet closed, render what's available as plain code without the fence syntax.
- Non-code content in messages: paragraphs with `whitespace-pre-wrap`, `break-words`.

### AI Code Insertion Modes

The suggestion card in `SuggestionPanel.tsx` gains a mode selector when a suggestion is in `done` or `pending` status:

- **Replace file** (current behavior): calls `POST /api/ai/accept` which calls `AIPeer.applyAccept()`. The AIPeer replaces the entire Y.Text content.
- **Insert at cursor**: does NOT call the server accept endpoint. Instead, reads `monacoEditor.getPosition()` for the active file, converts cursor position to a character offset in the Y.Text, and inserts the suggestion's code at that position via `yText.insert(offset, code)`. Marks the suggestion as `accepted` via `POST /api/ai/accept` (or a new endpoint).
- **Apply as diff**: opens the diff view for this suggestion (see inline diff section). Deferred to v2.1.

The default mode is "Replace file" (backward compatible).

### Chat History Persistence

- On `addMessage`: after adding to Zustand state, write the full `chatMessages` array to `localStorage` under key `itecify:chat:${projectId}`.
- On mount (in `ChatSidebar.tsx`): in a `useEffect` with `[projectId]` dependency, read from localStorage and hydrate the store via a new `loadMessages(projectId, messages)` action. Do this client-side only (never during SSR). This avoids the hydration error that Zustand `persist` caused.
- Maximum stored messages: 100 per project (trim oldest when exceeded).
- Messages stored: role, content, status, timestamp. Do not store `suggestionId` — it becomes stale after page reload.

### Project Rename

- Dashboard: each `ProjectCard` gets a dropdown menu (three-dot icon, appears on hover). "Rename" opens an inline edit on the card title, or a small Dialog with a text input pre-filled with the current name.
- In-editor: clicking the project name in the top bar (`<span className="text-base font-semibold truncate">{projectId}</span>`) transitions it to an inline text input. On Enter or blur: `POST /api/projects/:id` with `{ name }`.
- Currently the top bar shows `{projectId}` (the UUID). After rename, it should show `{project.name}`. This requires fetching the project name on editor load (currently it is not fetched — fix needed alongside rename).
- On success: `toast.success("Project renamed")`.
- On error: `toast.error("Failed to rename project")`.

### Project Delete

- Dashboard: dropdown menu on `ProjectCard` includes "Delete". Clicking opens a confirmation `Dialog`: "Delete [project name]? This cannot be undone." with a red "Delete" button.
- On confirm: `DELETE /api/projects/:id`. Server must: release any active container for this projectId from the pool (send event via Socket.io or directly), delete Y.doc persistence from Hocuspocus SQLite (Hocuspocus stores docs in SQLite by room name = projectId), delete the Prisma `Project` row (cascades to any relations).
- On success: remove the card from the dashboard grid. `toast.success("Project deleted")`.
- Do NOT redirect to dashboard from within the editor on delete — the user would have already navigated from the dashboard to confirm.

### Sandbox Timeout Fix (UAT-4)

Current bug in `sandbox-socket.ts` timeout handler (line 121-127):
```
entry.timeoutHandle = setTimeout(() => {
  const current = sessions.get(projectId)
  if (current?.version !== version) return
  current.bashStream?.write('\x03')   // sends SIGINT
  io.to(room).emit('sandbox:error', projectId, 'Execution timed out after 30s')
  io.to(room).emit('sandbox:status', projectId, 'idle')
  // BUG: pool.release() and sessions.delete() are never called here
}, SANDBOX.EXEC_TIMEOUT_MS)
```

Fix: after emitting `sandbox:status` idle, also call `pool.release(entry.containerId, entry.language)` and `sessions.delete(projectId)`. Change status from `idle` to `error` on timeout (red dot in terminal status bar).

The terminal's existing `sandbox:error` handler already writes the red ANSI error. No frontend changes needed — just verify the message appears correctly after the backend fix.

### Toast Notification Coverage

All mutations that currently happen silently should emit toasts. Current coverage (already in EditorShell):
- Link copied: `toast.success('Link copied')` ✓
- File deleted by another user: `toast.info(...)` ✓

Missing coverage (add in v2.0):
- File created: `toast.success('File created')`
- File renamed: `toast.success('Renamed to [name]')`
- File deleted (by self): `toast.success('[name] deleted')`
- Project renamed: `toast.success('Project renamed')`
- Project deleted: `toast.success('Project deleted')`
- AI suggestion accepted: `toast.success('Applied to [filename]')`
- AI suggestion rejected: `toast.info('Suggestion dismissed')`
- Connection lost: `toast.warning('Disconnected — reconnecting...')` (tie to socket disconnect event)
- Connection restored: `toast.success('Reconnected')`

---

## Sources

- [VS Code Custom Layout docs](https://code.visualstudio.com/docs/configure/custom-layout) — terminal panel positioning and resizable behavior
- [VS Code User Interface docs](https://code.visualstudio.com/docs/getstarted/userinterface) — sidebar toggle behavior (Ctrl+B)
- [shadcn/ui Resizable component](https://ui.shadcn.com/docs/components/radix/resizable) — react-resizable-panels v4, ResizablePanelGroup/Panel/Handle API
- [react-resizable-panels npm](https://www.npmjs.com/package/react-resizable-panels) — persistence support, min/max size constraints
- [shadcn/ai code block component](https://www.shadcn.io/ai/code-block) — Shiki-powered code blocks with copy button pattern for AI chat
- [Vercel AI SDK markdown chatbot with memoization](https://ai-sdk.dev/cookbook/next/markdown-chatbot-with-memoization) — streaming-safe markdown rendering pattern
- [Monaco inline diff with accept/reject (GitHub)](https://github.com/Dimitri-WEI-Lingfeng/monaco-inline-diff-editor-with-accept-reject-undo) — reference implementation for Monaco diff with accept/reject
- [Monaco IDiffEditorBaseOptions](https://microsoft.github.io/monaco-editor/typedoc/interfaces/editor.IDiffEditorBaseOptions.html) — DiffEditor API
- [y-monaco GitHub](https://github.com/yjs/y-monaco) — MonacoBinding constraints and known issues
- [sonner GitHub](https://github.com/emilkowalski/sonner) — already-installed toast library, API reference
- [shadcn/ui Sonner docs](https://www.shadcn.io/ui/sonner) — Toaster provider wiring
- [MDN CSS zoom property](https://developer.mozilla.org/en-US/docs/Web/CSS/zoom) — zoom vs transform:scale cross-browser behavior
- [Cursor features page](https://cursor.com/features) — AI diff view, inline suggestion patterns
- [Replit 2025 in review](https://blog.replit.com/2025-replit-in-review) — chat persistence, project management patterns
- [Next.js Server Actions with Prisma](https://www.hashbuilds.com/articles/next-js-server-actions-with-prisma-complete-crud-tutorial) — rename/delete CRUD pattern

---
*Feature research for: v2.0 UI/UX & Feature Polish — iTECify collaborative web IDE*
*Researched: 2026-03-30*
