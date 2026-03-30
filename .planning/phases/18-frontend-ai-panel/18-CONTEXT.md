# Phase 18: Frontend AI Panel - Context

**Gathered:** 2026-03-30
**Status:** Ready for planning

<domain>
## Phase Boundary

Build three React components in `apps/web/src/components/editor/`:
- `AIPanelTabs` — tab container (Suggestions | Chat) replacing the "AI Peer (coming soon)" placeholder in `EditorShell.tsx`
- `SuggestionPanel` — observes `Y.Map("ai-suggestions")`, renders suggestion cards with syntax-highlighted code previews, accept/reject actions, and a history section for resolved suggestions
- `ChatSidebar` — streaming chat UI that submits via `ai:suggest` Socket.io event, observes the returned Y.Map entry for token-by-token display, and supports an abort button
- `ModelSelector` — embedded in the Chat tab, shows provider availability via 30s polling of `GET /api/ai/status`, updates the selected model in Zustand

Also in scope:
- Zustand store (`apps/web/src/lib/ai/useAIStore.ts`) — `selectedModel` + `chatMessages[]`
- `ai:abort` Socket.io handler in `apps/server/src/ai-socket.ts` (small addition to Phase 17's `registerAISocket`)
- Wire into `EditorShell.tsx` — replace the "AI Peer (coming soon)" `div` with `<AIPanelTabs>`

Not in scope: standalone `/ai-test` page (Phase 19). No new Hocuspocus or Y.Doc changes.

</domain>

<decisions>
## Implementation Decisions

### Right Panel Layout
- **D-01:** Two-tab layout at the top of the AI section: **Suggestions** tab and **Chat** tab. The entire AI section in the right panel becomes a tabbed pane. No stacking, no toggles.
- **D-02:** The **Suggestions tab** renders `SuggestionPanel` — full height, scrollable card list.
- **D-03:** The **Chat tab** renders `ModelSelector` at the top (compact, shows model name + availability indicator), then a scrollable messages area, then a fixed input row at the bottom with a Send button. `ModelSelector` lives inside the Chat tab, not in the top bar.

### EditorShell Wiring
- **D-04:** Phase 18 modifies `EditorShell.tsx` to replace the "AI Peer (coming soon)" placeholder `div` with `<AIPanelTabs>`. This is the only way to validate Phase 18's success criteria in the real editor. The `ydoc` instance and `socket` prop (already available in `EditorShell`) are passed down to the AI components.

### Syntax Highlighting
- **D-05:** Install `react-syntax-highlighter` (and `@types/react-syntax-highlighter`). Use VS Dark theme (`vsDark` from `react-syntax-highlighter/dist/esm/styles/prism`). Each suggestion card renders code in a `<SyntaxHighlighter language="typescript" style={vsDark}>` block. Read-only, no interactivity.

### Chat Streaming via Y.Map
- **D-06:** ChatSidebar submits via `socket.emit('ai:suggest', { projectId, prompt, fileKey })`. It receives the `suggestionId` back via the `ai:status` Socket.io event payload (when status is `'streaming'` or `'done'`, the event should include the suggestionId — verify exact shape in Phase 17 implementation; if not present, use the HTTP route instead to get `{ suggestionId }` from the response).
- **D-07:** Once the `suggestionId` is known, ChatSidebar observes `ydoc.getMap('ai-suggestions').get(suggestionId)` for token-by-token streaming. The `code` field grows incrementally as `AIPeer` appends tokens. ChatSidebar displays this as the "AI response" in the messages list.
- **D-08:** `fileKey` for chat requests defaults to the currently active file path in the editor. If no file is open, use an empty string or a sentinel value — Claude's discretion.

### Abort Mechanism
- **D-09:** Phase 18 adds an `ai:abort` handler to `apps/server/src/ai-socket.ts` inside `registerAISocket`. Payload: `{ projectId: string; suggestionId: string }`. The handler calls `PeerManager` to signal cancellation. PeerManager's destroy-while-streaming policy (Phase 17 D-01) handles the rest — partial suggestion is flushed to Y.Map with `status: 'done'`.
- **D-10:** Add `'ai:abort': (payload: { projectId: string; suggestionId: string }) => void` to `ClientToServerEvents` in `packages/shared/src/socket-events.ts`.
- **D-11:** The abort button in ChatSidebar is only visible while a response is streaming (status `'streaming'`). It disappears when streaming completes or is aborted.

### Zustand Store
- **D-12:** Install `zustand`. Create `apps/web/src/lib/ai/useAIStore.ts`. Store shape:
  ```ts
  interface AIStore {
    selectedModel: AIModel
    setSelectedModel: (model: AIModel) => void
    chatMessages: ChatMessage[]
    addMessage: (msg: ChatMessage) => void
    clearMessages: () => void
  }
  interface ChatMessage {
    id: string
    role: 'user' | 'assistant'
    content: string
    status: 'streaming' | 'done' | 'error'
  }
  ```
  No `persist` middleware — session-ephemeral only (resets on page reload). Default `selectedModel`: `'claude-sonnet-4-6'`.
- **D-13:** All other state (active tab, streaming progress per suggestion, Y.Map observer refs) stays in local React state within each component.

### SuggestionPanel Card Structure
- **D-14:** Each suggestion card (for `status: 'streaming' | 'done'`) shows: status badge, `react-syntax-highlighter` code preview (max ~20 lines visible, scrollable within the card), explanation text (if non-empty), model name, and Accept/Reject buttons. Accepted/rejected suggestions collapse into a "History" section below the active cards. The history section is a separate scrollable list showing collapsed cards with just the status badge and a truncated code preview.

### Claude's Discretion
- Exact tab component implementation (shadcn/ui has no Tabs in the installed set — use a simple button-based tab bar consistent with the existing Zinc style)
- Whether `AIPanelTabs` is a wrapper component or the tab logic lives directly in `EditorShell.tsx`
- `fileKey` fallback when no file is active (empty string or `'untitled'`)
- How the abort button visually indicates cancellation (spinner while streaming, then clears)
- Height split between AIPanelTabs (top) and TerminalPanel (bottom) in the right panel (currently both `flex-1` — keep as-is)
- Exact `ai:status` event payload shape verification (check Phase 17 implementation to see if `suggestionId` is included)

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Editor Shell (integration point)
- `apps/web/src/components/editor/EditorShell.tsx` — the `ydoc`, `socket`, and `projectId` are already available; the AI placeholder `div` is at line ~195 in the right panel section

### Phase 17 Outputs (read before adding abort handler)
- `apps/server/src/ai-socket.ts` — `registerAISocket` structure; add `ai:abort` handler here
- `apps/server/src/routes/ai.router.ts` — existing `POST /api/ai/suggest` and `POST /api/ai/accept|reject` routes

### Shared Types (update for ai:abort)
- `packages/shared/src/socket-events.ts` — add `ai:abort` to `ClientToServerEvents`
- `packages/shared/src/yjs-schema.ts` — `AISuggestion` shape (status values, code, explanation fields)
- `packages/shared/src/ai-types.ts` — `AIModel` union for Zustand store default

### Existing UI Components
- `apps/web/src/components/ui/` — button, card, input, skeleton, badge (check if badge exists; if not, implement inline)
- `apps/web/src/components/editor/TerminalPanel.tsx` — pattern reference for browser-only `'use client'` component with socket prop

### Requirements
- `.planning/REQUIREMENTS.md` §UI-01 — SuggestionPanel exact acceptance criteria
- `.planning/REQUIREMENTS.md` §UI-02 — ChatSidebar exact acceptance criteria (streaming, abort, Zustand, no persist)
- `.planning/REQUIREMENTS.md` §UI-03 — ModelSelector exact acceptance criteria (30s polling, green/red indicator)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `apps/web/src/components/ui/button.tsx` — Button component, use for Accept/Reject/Send/Abort actions
- `apps/web/src/components/ui/card.tsx` — Card component with shadow/rounded variants; use as suggestion card container
- `apps/web/src/components/ui/input.tsx` — Input for chat message entry
- `apps/web/src/components/ui/skeleton.tsx` — Skeleton for loading states while streaming begins
- `apps/web/src/lib/utils.ts` — `cn()` utility for Tailwind class merging

### Established Patterns
- `'use client'` + `useRef` for browser-only instances (TerminalPanel pattern)
- Socket.io client owned in EditorShell, passed as prop — do NOT call `io()` inside AI components
- `ydoc` instance already available in EditorShell; pass it down to components that observe Y.Map
- Dynamic import with `{ ssr: false }` for any component that uses browser-only APIs at render time

### Integration Points
- `EditorShell.tsx` right panel: replace the "AI Peer (coming soon)" flex-1 div with `<AIPanelTabs ydoc={ydoc} socket={socket} projectId={projectId} />`
- Socket.io connection: `socket` already typed as `Socket<ServerToClientEvents, ClientToServerEvents>`
- Y.Doc: `ydoc.getMap(YDOC_KEYS.AI_SUGGESTIONS)` — use the `YDOC_KEYS` constant from `@itecify/shared`

</code_context>

<specifics>
## Specific Decisions

- Two-tab layout (Suggestions | Chat) inside the existing right panel AI section
- ModelSelector lives inside Chat tab (not in top bar)
- `react-syntax-highlighter` with `vsDark` style for code previews
- ChatSidebar observes Y.Map for streaming — no new server streaming events
- `ai:abort` added to server in this phase (small addition to ai-socket.ts)
- Zustand store: `selectedModel` + `chatMessages[]` only — no persist middleware
- Phase 18 DOES touch `EditorShell.tsx` to replace the placeholder

</specifics>

<deferred>
## Deferred Ideas

- **Suggestion card edit flow** — UI for editing AI-suggested code before accepting (inline Monaco diff). Deferred to v2+.
- **Per-hunk accept/reject** — Granular suggestion application. Deferred to v2+.
- **Chat history persistence** — Persist to Y.Doc or PostgreSQL. Deferred to v2+ (Zustand store is session-ephemeral by design).
- **AI "thinking" awareness broadcast** — `isThinking: true` in awareness state. Deferred to v2+.
- **sandbox:error → auto-fix pre-population** — Deferred to Milestone 2 (requires Dev 2 coordination).

</deferred>

---

*Phase: 18-frontend-ai-panel*
*Context gathered: 2026-03-30*
