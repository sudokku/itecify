# Pitfalls Research

**Domain:** UI/UX & Feature Polish — adding resizable panels, AI code insertion, chat persistence, inline diff, zoom control, project/file management to an existing Monaco+Y.js+Hocuspocus+xterm.js collaborative sandbox.
**Researched:** 2026-03-30
**Confidence:** HIGH (based on direct codebase inspection + verified external sources)

---

## Critical Pitfalls

### Pitfall 1: terminal:resize Socket Event Fires Before fitAddon Knows the New Dimensions

**What goes wrong:**
When the terminal panel is moved to a resizable drag-handle layout (bottom panel), the `ResizeObserver` fires and calls `fitAddon.fit()` — but `fitAddon.fit()` computes `cols/rows` based on the container's `offsetWidth/offsetHeight` at call time. If the container is still mid-animation or the drag handle releases asynchronously, `fit()` reads the old dimensions, emits `terminal:resize` with stale `cols/rows`, and the PTY server-side gets a resize that does not match what the user sees. Text wraps incorrectly; the cursor jumps to wrong columns.

**Why it happens:**
`ResizeObserver` callbacks fire before CSS transitions finish. The current `TerminalPanel` already guards for `offsetWidth === 0` but does not debounce the fit+emit sequence. When a drag-handle library animates the panel height, the observer fires on every animation frame.

**How to avoid:**
Debounce the `fitAddon.fit()` + `socket.emit('terminal:resize', cols, rows)` sequence — 150 ms is enough to clear CSS transition frames without feeling laggy. Emit `terminal:resize` only after `fit()`, and only if the new `cols/rows` differ from the previously emitted values (use a ref to track). The `terminal:resize` handler in `sandbox-socket.ts` currently logs but does not act — implement actual PTY resize (`exec.resize({ h: rows, w: cols })`) at the same time as the drag handle lands.

**Warning signs:**
- Bash prompt truncated mid-line after panel resize.
- `\r` characters appear in output when the column count drops.
- `stty size` inside the terminal reports `0 0` or wrong values.

**Phase to address:**
The resizable panels phase. The PTY resize implementation in `sandbox-socket.ts` must land in the same phase as the drag handle — a phase that only moves the panel without also fixing the resize protocol leaves users with corrupt output on every drag.

---

### Pitfall 2: Direct Y.Text Insert for AI Acceptance Inserts at Wrong Position When Remote Changes Are In-Flight

**What goes wrong:**
`AIPeer.acceptSuggestion()` computes `charOffset` from `ytext.toString()` at the moment the HTTP POST to `/api/ai/accept` arrives at the Express server. Between the POST arriving and `ydoc.transact()` executing, other peers may have already inserted or deleted characters — shifting the insertion point. The `ytext.insert(charOffset, suggestion.code)` then lands at the wrong line.

**Why it happens:**
The `lineStart` stored in `AISuggestion` is hardcoded to `0` during streaming (see `AIPeer.ts` lines 162-163: `lineStart: 0, lineEnd: 0`). The accept path computes offset from `lineStart=0`, which always inserts at the very beginning of the file for every suggestion regardless of prompt context. For any "insert at cursor" feature, the cursor position is captured client-side, sent over HTTP, and applied server-side after a round trip during which the document may have changed.

**How to avoid:**
For "replace file" semantics (correct for v2.0): call `ytext.delete(0, ytext.length)` then `ytext.insert(0, code)` inside a single `ydoc.transact()`. This is safe regardless of offset. For "insert at cursor" semantics: the cursor position must be sent as part of the accept payload and the insert must happen through the AIPeer's own ydoc — but that ydoc may lag behind the frontend's ydoc by a sync round-trip. The safest design for v2.0 is replace-file only. Never compute a character offset from `ytext.toString()` on the server side for a position captured on the client.

**Warning signs:**
- Accepted suggestion always appears at line 1 regardless of cursor position.
- Two rapid accepts produce one clobbering the other.
- `console.error: Target file not found` logged when a file was renamed after the suggestion was generated (the `suggestion.file` key no longer exists in the `files` Y.Map).

**Phase to address:**
The AI code insertion phase. Write a test that fires accept while a second peer is actively typing — verify the insertion lands in the correct semantic location and does not corrupt the second peer's content.

---

### Pitfall 3: Chat History Persistence via Zustand persist Middleware Causes Next.js 15 App Router Hydration Error

**What goes wrong:**
The existing `useAIStore` (Zustand, no persist) was deliberately kept ephemeral after a hydration error was discovered in v1.2 (documented in `PROJECT.md` key decisions). Adding `persist` middleware that writes to `localStorage` causes server-rendered HTML (empty chat) to differ from client-rehydrated HTML (messages from storage), triggering React's hydration bailout. In development this is a console error; in production the entire `ChatSidebar` may flash or render incorrectly on first load.

**Why it happens:**
Next.js 15 App Router renders components on the server with no access to `localStorage`. When Zustand's persist middleware hydrates from `localStorage` on the client, the first client render differs from what the server produced — React treats this as a hydration mismatch.

**How to avoid:**
Option A (Y.Doc persistence — recommended): Store chat messages in a new `ydoc.getArray('chat-history')` key added to `YDOC_KEYS`. Messages survive refresh because Hocuspocus persists the Y.Doc to SQLite. No `localStorage`, no hydration mismatch. The Y.Map observer pattern already used in `ChatSidebar` extends naturally. Downside: chat messages replicate to all peers in the room (acceptable for this product). Option B (PostgreSQL): Persist via a new `/api/chat/history` Express route loaded by `useEffect` on mount — initial render always shows empty state; messages load after hydration completes. Do not use Zustand persist with `localStorage` under any circumstances on this codebase.

**Warning signs:**
- Console error: `Text content does not match server-rendered HTML`.
- `ChatSidebar` flickers on hard refresh.
- Chat messages appear, disappear, then reappear on initial page load.

**Phase to address:**
The chat history persistence phase. The Y.Doc approach requires adding a new key to `YDOC_KEYS` in `@itecify/shared` before the phase starts — coordinate the contract change with any phase that touches `useYjsProvider` or the Hocuspocus server.

---

### Pitfall 4: Monaco Inline Diff Editor Conflicts With Active y-monaco MonacoBinding

**What goes wrong:**
Monaco's `createDiffEditor()` creates a separate editor instance with its own "original" and "modified" models. If a diff editor is mounted using the same Monaco model that has an active `MonacoBinding`, or if the modified model is backed by the Y.Text-linked model, Y.js fires change events on the underlying `Y.Text` that the binding is observing — causing the live editor to receive those changes as remote edits for all peers while one user is previewing a diff. Accepting or rejecting a hunk becomes undefined behavior: the Y.Text was already mutated by the diff editor, the binding has already propagated those mutations to all peers, and there is no undo scope.

**Why it happens:**
`y-monaco`'s `MonacoBinding` attaches change listeners to both the Monaco model and the `Y.Text`. When a diff editor modifies the same Monaco model (even the "modified" copy), those modifications flow through the binding. The binding has no "read-only mode" that can be toggled without destroying it.

**How to avoid:**
Do not share the Y.Text-backed Monaco model with a diff editor. Protocol: (1) call `bindingRef.current.destroy()` (the `patchBindingDestroy` guard in `CollaborativeEditor.tsx` makes this idempotent); (2) create a plain (non-Y.Text-backed) Monaco model for the diff editor containing a snapshot of the current content; (3) when the user accepts, apply the diff result back to the original `Y.Text` via a fresh `ydoc.transact()`; (4) recreate the `MonacoBinding`. The diff preview is inherently local-only — other peers do not see the overlay.

**Warning signs:**
- Other peers see partial code insertion while one user is in diff-preview mode.
- The binding emits `Tried to remove event handler that doesn't exist` on the second destroy call (the `patchBindingDestroy` guard catches this — but a new code path that bypasses the guard will not be protected).
- `ydoc.transact()` calls appear in the browser's Yjs debug output during diff navigation clicks.

**Phase to address:**
The inline diff / AI code insertion phase. This is the highest-complexity feature of v2.0 — plan a dedicated phase that includes explicit teardown/recreate binding protocol and multi-peer acceptance tests.

---

### Pitfall 5: File Rename Leaves Stale MonacoBinding If Remote Rename Arrives Before Y.Map Propagation Completes

**What goes wrong:**
`useFileTree.renameFile()` correctly copies `Y.Text` content from old path to new path in the `files` Y.Map inside a `ydoc.transact()`. The `yFileTree.observe` handler in `EditorShell` calls `renameTab` when it fires. `renameTab` disposes the old Monaco model and updates `activeFilePath`. The `CollaborativeEditor` effect then runs for the new path. For a local rename this is safe because the transaction applies locally before the observer fires. For a remote rename arriving from another peer, the `fileTree` update and the `files` map update are two separate Y.js operations that may propagate in separate network messages — the `fileTree` observer may fire (triggering `renameTab` and changing `activeFilePath`) before the `files` map has the new key. The editor effect finds `filesMap.has(newPath) === false` and creates a fresh empty `Y.Text`, silently discarding the file content.

**Why it happens:**
Y.js sync over WebSocket is not atomic across multiple top-level keys. A remote peer's `ydoc.transact()` that touches both `fileTree` and `files` applies as a single local transaction locally but arrives as a serialized update that the receiving peer may partially apply if the WebSocket buffer is chunked.

**How to avoid:**
Add an explicit guard in `CollaborativeEditor.tsx`: if `filesMap.has(activeFilePath) === false` and `synced === true`, display a "file not found — waiting for sync" state instead of creating a new `Y.Text`. Only create a new `Y.Text` if `synced === true` AND the file was added locally in the current session (track local-creates in a ref, similar to `localDeletesRef` in `EditorShell`). This prevents the silent empty-file creation from a remote rename race.

**Warning signs:**
- File content disappears after a remote rename and the editor shows an empty file.
- `filesMap.has(path)` returns false momentarily then true after ~200ms (observable in Yjs debug logging).
- Two users simultaneously rename the same file and one sees empty content after the rename settles.

**Phase to address:**
File rename/delete phase. Include a multi-peer rename test: User A renames while User B is actively editing the same file.

---

### Pitfall 6: In-App Zoom via CSS Transform Breaks xterm.js Character Cell Geometry

**What goes wrong:**
If zoom is implemented by applying `transform: scale(factor)` to the app root or the editor container, xterm.js character cell dimension computation breaks. xterm.js measures character cell dimensions using `getBoundingClientRect()` — this returns dimensions in the visual (scaled) space. The canvas renderer uses those values for character cell geometry, causing misalignment between rendered glyphs and cursor position. Click-to-position mapping is also affected: clicking on a terminal character selects the wrong position. This is a documented, unresolved xterm.js limitation (issue #2488, #3242).

If zoom is implemented via `rem` scaling on `html`/`body`, xterm.js is partially insulated because it uses its own `fontSize` option — but `fitAddon.fit()` will recalculate `cols/rows` based on the new container pixel size, which changes if the panel uses `rem`-based dimensions.

**Why it happens:**
xterm.js measures character size in CSS pixel space and is not transform-agnostic. The FitAddon also reads `offsetWidth/offsetHeight`, which are affected by CSS transforms in some browsers.

**How to avoid:**
Implement zoom as a discrete font-size change applied directly to xterm.js options (`terminal.options.fontSize = newSize`) and to Monaco's `editor.updateOptions({ fontSize: newSize })`. Do not use CSS `transform: scale()` or `rem`-based scaling that would affect the container dimensions seen by either editor. After changing xterm's `fontSize`, call `fitAddon.fit()` then emit `terminal:resize` with the updated `cols/rows`. Store the zoom level in a React context (not Zustand persist — see Pitfall 3) so all panels subscribe consistently.

**Warning signs:**
- After zoom change, terminal cursor appears to the right of the actual character.
- Mouse selection in terminal selects wrong characters.
- `fitAddon.fit()` reports `cols=1` or `rows=1` (container reads as zero-width when a CSS transform is applied to a hidden or animating element).

**Phase to address:**
The zoom control phase. Test at 0.8×, 1×, 1.2× zoom — verify terminal cursor click-to-position accuracy at each level before shipping.

---

### Pitfall 7: Project Delete Leaves Hocuspocus Room Alive and SQLite State Orphaned

**What goes wrong:**
Deleting a project from the dashboard fires a Prisma delete on PostgreSQL. The Hocuspocus room for that project continues to exist in SQLite (`@hocuspocus/extension-sqlite`) and in server memory — any open browser tabs remain connected and continue syncing to the now-deleted project. If the SQLite row is not removed, the project document reappears in Hocuspocus on next server restart, and navigating directly to `/editor/{id}` loads stale content.

**Why it happens:**
There is no Hocuspocus API to force-close a room from outside the server process. `HocuspocusProvider.destroy()` on the client triggers a reconnect attempt in some versions (issue #803). The SQLite extension persists every document independently of the PostgreSQL `Project` table — there is no foreign key relationship.

**How to avoid:**
Project delete must be a two-step server operation: (1) broadcast a `project:deleted` Socket.io event over port 3002 to all sockets in room `project:{id}` — the frontend handles this by redirecting to `/dashboard`; (2) call the Hocuspocus server's extension API to remove the SQLite document (or implement a `beforeLoadDocument` hook that checks PostgreSQL existence and rejects the load if the project row is missing). Step 2 prevents orphaned SQLite state. Do not call Hocuspocus internals from a Next.js server action — use an internal Express endpoint.

**Warning signs:**
- After project delete, navigating directly to `/editor/{id}` loads the old document.
- Hocuspocus SQLite file grows unbounded as projects are deleted.
- Deleted project's room still appears in Hocuspocus server logs after restart.

**Phase to address:**
The project management (rename/delete) phase. The Socket.io broadcast and the Hocuspocus SQLite cleanup must be implemented together — a phase that only handles the PostgreSQL delete is functionally incomplete.

---

### Pitfall 8: PeerManager 30s Idle Teardown Races With Any Y.Doc Write via the Server-Side AIPeer

**What goes wrong:**
`PeerManager` destroys the `AIPeer` after 30 seconds of idle time. If chat history is written to the Y.Doc through the AIPeer's server-side ydoc reference, and the 30s teardown fires while a write is in progress, `provider.destroy()` is called mid-transaction. Any Y.js transaction that is open when the provider is destroyed may not flush its pending update to Hocuspocus, silently dropping the last write.

**Why it happens:**
The 30s idle timer in `PeerManager` was designed for suggestion streaming which has a clear start and end. Chat message persistence writes are small and fast but do not reset the idle timer in the current design.

**How to avoid:**
Chat history writes must go through the frontend ydoc (connected directly to Hocuspocus via the browser's `useYjsProvider`), not through the server-side AIPeer ydoc. The AIPeer ydoc should only write `ai-suggestions` entries. Alternatively, reset the PeerManager idle timer on any Y.Doc write operation, not only on `streamSuggestion()` calls.

**Warning signs:**
- The last chat message before a 30s idle period disappears after refresh.
- Hocuspocus server log shows `onDisconnect` for the AI peer shortly after a chat message was sent.
- Chat messages are present immediately after sending but missing after a page reload.

**Phase to address:**
The chat history persistence phase. Decide the write path (frontend ydoc vs. server AIPeer ydoc) before implementation starts — this architectural choice affects the Hocuspocus persistence guarantee.

---

## Technical Debt Patterns

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| `lineStart: 0, lineEnd: 0` stub in AISuggestion | Unblocked streaming MVP | Every accept inserts at file start; cursor-aware insertion requires a full protocol redesign | Never — fix in v2.0 AI insertion phase |
| `terminal:resize` handler logs only | Unblocked terminal MVP | Terminal output wraps incorrectly after any panel resize | Never — must be fixed in the resizable panels phase |
| Chat messages ephemeral (Zustand, no persist) | Avoids hydration errors | Messages lost on refresh; no persistence guarantee | Acceptable until the chat persistence phase |
| Hardcoded `http://localhost:3002` in ChatSidebar and SuggestionPanel | Simple for local dev | Breaks in any non-localhost deployment | Acceptable for dev; must move to env var before production |
| No rate-limit feedback in ChatSidebar on 429 | Simplifies error handling | Users see generic `Failed to send request.` with no actionable information | Fix in AI UX polish phase |

---

## Integration Gotchas

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| xterm.js + drag-handle panel resize | Call `fitAddon.fit()` synchronously in the drag callback | Debounce 150ms; guard `offsetWidth > 0`; emit `terminal:resize` only if cols/rows changed |
| Monaco + Y.Text insert from server | Read cursor position client-side, send via HTTP, apply server-side | For v2.0: replace-whole-file via single `ydoc.transact()`; defer cursor-aware insert |
| Zustand + Next.js 15 App Router | Add `persist` middleware for chat history | Y.Doc array OR `useEffect` load from Postgres — never `persist` middleware |
| Hocuspocus project delete | Only delete from PostgreSQL | Also remove from SQLite via extension API; broadcast Socket.io disconnect event |
| Monaco diff editor + MonacoBinding | Mount diff editor over the same Y.Text-backed model | Destroy binding before diff preview; recreate after accept/reject |
| CSS zoom + xterm.js | Apply `transform: scale()` to the container | Change `terminal.options.fontSize` directly; call `fitAddon.fit()` after |
| File rename + open Monaco tab (remote peer) | Trust that `renameTab` always fires before the editor effect reads the new path | Guard for `filesMap.has(path) === false` to avoid creating a silent empty Y.Text |

---

## Performance Traps

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| ResizeObserver fires on every drag-handle animation frame | Terminal flickers; excessive `terminal:resize` Socket.io events | Debounce fit+emit; emit only on delta | Immediate — every resize interaction |
| Storing full chat history in Y.Doc without a cap | Y.Doc grows unbounded; Hocuspocus SQLite row grows per session | Cap at last N messages (e.g., 100) or persist to PostgreSQL instead | At ~500 messages or multi-hour sessions |
| `SuggestionPanel` re-renders on every Y.Map observe event | UI jank during AI streaming | Acceptable for a handful of suggestions; problematic if history is never pruned | At ~50+ accumulated suggestions |
| Monaco model cache never invalidated after remote file delete | Memory leak | `closeTabByPath` already disposes models — verify all delete paths (including remote peer delete) call it | Continuous editing sessions with frequent file churn |

---

## Security Mistakes

| Mistake | Risk | Prevention |
|---------|------|------------|
| No auth check on `/api/ai/accept` and `/api/ai/reject` | Any unauthenticated HTTP caller can accept/reject AI suggestions for any project | Add session verification to Express AI routes |
| Project ID used directly as Hocuspocus room name | Enumerable room names — any authenticated user can join any project's room by guessing the UUID | Validate project membership in Hocuspocus `onAuthenticate` hook (check PostgreSQL) |
| Socket.io `terminal:input` accepted from any socket in the project room | Any user in the room can send arbitrary shell commands | Intentional design for collaborative sandbox; document explicitly |

---

## UX Pitfalls

| Pitfall | User Impact | Better Approach |
|---------|-------------|-----------------|
| "Sandbox: stopped" status during AI generation | Confusing — user thinks sandbox is not ready | Status dot is for sandbox only; add a separate AI streaming indicator |
| Toast fires for every remote file delete during a folder or project delete | Notification spam when deleting a folder with many files | Suppress individual file delete toasts when a batch operation is in progress |
| Sidebar collapse/expand animates through zero-width — Monaco may not reflow | Editor appears clipped until next interaction | Monaco's `automaticLayout: true` uses ResizeObserver; confirm the sidebar transition does not pass through `width: 0` which suppresses observer callbacks |
| Inline diff preview blocks collaborative editing for other peers | Peer B cannot edit while Peer A reviews a diff | Make diff preview a local-only overlay; never write to shared Y.Text until the user explicitly accepts |

---

## "Looks Done But Isn't" Checklist

- [ ] **Resizable terminal panel:** `terminal:resize` Socket.io event wired AND PTY `exec.resize()` called server-side — not just the frontend debounce.
- [ ] **AI code insertion:** "Replace file" applies as a single `ydoc.transact()` delete+insert — not two separate operations that peers can observe mid-replacement.
- [ ] **Chat persistence:** Messages visible after hard refresh AND after the AIPeer 30s idle teardown.
- [ ] **Project delete:** Hocuspocus SQLite row removed AND all connected sockets redirected — not just the PostgreSQL row.
- [ ] **File rename:** Remote rename (another peer) correctly migrates the open Monaco tab without creating an empty Y.Text.
- [ ] **Inline diff:** Binding teardown and recreate cycle tested with two simultaneous users — not just single-user.
- [ ] **Zoom control:** Terminal cursor click-to-position correct at all zoom levels — not just visual text scaling.
- [ ] **Toast notifications:** Batch delete operations fire a single summary toast — not one per file.

---

## Recovery Strategies

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| Wrong charOffset on AI accept | MEDIUM | Use replace-whole-file as fallback; clear the AISuggestion from Y.Map; user re-requests |
| Stale Y.Text after remote rename | HIGH | Hard refresh; Hocuspocus SQLite state is authoritative and restores correct content |
| Orphaned Hocuspocus room after project delete | LOW | Delete the SQLite rows and restart the Hocuspocus server; or implement a one-time admin endpoint |
| Hydration mismatch from persist middleware | MEDIUM | Remove persist middleware; clear localStorage; redeploy |
| Terminal cols/rows mismatch after panel resize | LOW | Disconnect/reconnect Socket.io or hard-refresh; bash session restarts with correct dimensions |
| Binding not recreated after diff preview dismiss | HIGH | Hard refresh; Y.Doc state recovers from Hocuspocus but the editor loses all unsaved view state |

---

## Pitfall-to-Phase Mapping

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| terminal:resize debounce + PTY resize | Resizable panels phase | `stty size` inside terminal matches visible terminal dimensions at multiple panel heights |
| AI accept charOffset / replace-whole-file | AI code insertion phase | Accept suggestion while second peer is typing; content is correct for both |
| Chat persistence hydration mismatch | Chat history persistence phase | Hard-refresh after sending 3 messages; all 3 visible; no hydration console error |
| Monaco diff editor / MonacoBinding conflict | Inline diff phase | Two users open same file; User A enters diff preview; User B continues typing; no corruption for either |
| File rename stale Y.Text (remote peer) | File rename/delete phase | Remote rename while User B is editing; content survives; no empty-file regression |
| Project delete Y.Doc orphan | Project management phase | Delete project; navigate to `/editor/{id}` directly; server returns 404 (not stale content) |
| PeerManager teardown vs. chat write | Chat persistence phase | Send message; wait 31s idle; hard-refresh; message persists |
| CSS zoom + xterm.js character cell misalignment | Zoom control phase | Click terminal character at zoom 1.2x; cursor lands on clicked character |

---

## Sources

- Direct codebase inspection: `CollaborativeEditor.tsx`, `EditorShell.tsx`, `ChatSidebar.tsx`, `SuggestionPanel.tsx`, `TerminalPanel.tsx`, `AIPeer.ts`, `PeerManager.ts`, `useFileTree.ts`, `useMonacoTabs.ts`, `useYjsProvider.ts`, `sandbox-socket.ts`, `useAIStore.ts`
- [PROJECT.md](../../.planning/PROJECT.md) — documented key decisions (no Zustand persist, two-port architecture, cancelStream vs destroy)
- [xterm.js: Character size computation affected by CSS transforms — Issue #2488](https://github.com/xtermjs/xterm.js/issues/2488) — confirmed unresolved
- [xterm.js: Character selection affected by CSS scaling — Issue #3242](https://github.com/xtermjs/xterm.js/issues/3242)
- [xterm.js: Set fontSize causes abnormal display — Issue #4886](https://github.com/xtermjs/xterm.js/issues/4886)
- [xterm.js: FitAddon resizes incorrectly — Issue #4841](https://github.com/xtermjs/xterm.js/issues/4841)
- [xterm.js: Fit addon width=1 bug — Issue #5320](https://github.com/xtermjs/xterm.js/issues/5320)
- [xterm.js: FitAddon does not fit exactly to parent element dimensions — Discussion #5299](https://github.com/xtermjs/xterm.js/discussions/5299)
- [Hocuspocus: provider.destroy() reopens connection — Issue #803](https://github.com/ueberdosis/hocuspocus/issues/803)
- [Liveblocks: Why you can't delete Yjs documents](https://liveblocks.io/docs/guides/why-you-cant-delete-yjs-documents)
- [Zustand + Next.js hydration — pmndrs/zustand Discussion #1382](https://github.com/pmndrs/zustand/discussions/1382)
- [Monaco: Diff editor does not dispose correctly — Issue #672](https://github.com/microsoft/monaco-editor/issues/672)
- [y-monaco: Multiple files pattern — Yjs Community](https://discuss.yjs.dev/t/y-monaco-multiple-files/289)

---
*Pitfalls research for: v2.0 UI/UX & Feature Polish milestone — Monaco+Y.js+Hocuspocus+xterm.js collaborative sandbox*
*Researched: 2026-03-30*
