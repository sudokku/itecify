# Phase 18: Frontend AI Panel - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-03-30
**Phase:** 18-frontend-ai-panel
**Areas discussed:** Right panel layout, EditorShell wiring, Code syntax highlighting, Chat streaming & abort, Abort server-side, Zustand scope

---

## Right Panel Layout

| Option | Description | Selected |
|--------|-------------|----------|
| Tabs: Suggestions \| Chat | Two tabs at top of AI section; ModelSelector inside Chat tab | ✓ |
| ModelSelector in top bar | Model selector next to RunButton; SuggestionPanel + ChatSidebar stack vertically | |
| Single scrollable column | No tabs; everything stacks in one pane | |

**User's choice:** Tabs: Suggestions | Chat (Recommended)
**Notes:** ModelSelector lives inside Chat tab, above the messages. The tabs replace the existing "AI Peer (coming soon)" placeholder in the right panel.

---

## EditorShell Wiring

| Option | Description | Selected |
|--------|-------------|----------|
| Yes — replace the placeholder | Phase 18 modifies EditorShell.tsx to wire in real components | ✓ |
| No — standalone only | Components built but not wired; validation via Phase 19 /ai-test only | |

**User's choice:** Yes — replace the placeholder
**Notes:** The placeholder was always a stub for Dev 3. The success criteria for Phase 18 require visible panels in the real editor.

---

## Code Syntax Highlighting

| Option | Description | Selected |
|--------|-------------|----------|
| Install react-syntax-highlighter | Lightweight, VS Dark theme, simple API | ✓ |
| Reuse Monaco Editor | Already installed but heavy — overkill for read-only previews | |
| Plain `<pre>` with CSS only | Zero deps but doesn't meet UI-01 "syntax-highlighted" requirement | |

**User's choice:** Install react-syntax-highlighter (Recommended)
**Notes:** Use `vsDark` style from `react-syntax-highlighter/dist/esm/styles/prism`.

---

## Chat Streaming & Abort

| Option | Description | Selected |
|--------|-------------|----------|
| Observe Y.Map('ai-suggestions') | Submit ai:suggest → get suggestionId → observe Y.Map entry for tokens | ✓ |
| New streaming Socket.io events | New ai:chat:token events pushing tokens directly — requires new server work | |

**User's choice:** Observe Y.Map('ai-suggestions') (Recommended)
**Notes:** Abort emits `ai:abort` Socket.io event. Y.Map observation reuses the existing Hocuspocus channel — no new server streaming infrastructure needed.

---

## Abort Server-Side Handler

| Option | Description | Selected |
|--------|-------------|----------|
| Yes — Phase 18 adds ai:abort handler | Small addition to ai-socket.ts; PeerManager handles destroy-while-streaming | ✓ |
| No — abort is UI-only | Client stops observing; server continues generating | |

**User's choice:** Yes — Phase 18 adds ai:abort server handler
**Notes:** Adds `ai:abort` to `ClientToServerEvents` in socket-events.ts and a handler in `registerAISocket`.

---

## Zustand Store Scope

| Option | Description | Selected |
|--------|-------------|----------|
| selectedModel + chatMessages only | Minimal store matching UI-02/UI-03 requirements exactly | ✓ |
| selectedModel + chatMessages + active tab | Also persists tab selection across remounts | |
| Global: everything AI-related | Suggestion cards, streaming state, model, messages all in store | |

**User's choice:** Global: selectedModel + chatMessages only (Recommended)
**Notes:** No `persist` middleware — session-ephemeral. All other state (tab, streaming progress, Y.Map observers) stays local in components.

---

## Claude's Discretion

- Tab component implementation (no shadcn/ui Tabs in installed set — button-based tab bar)
- Whether `AIPanelTabs` is a wrapper or logic lives in EditorShell
- `fileKey` fallback when no file is active
- Abort button visual state during streaming
- Height split between AIPanelTabs and TerminalPanel (keep flex-1 as-is)

## Deferred Ideas

- Suggestion card edit flow (inline Monaco diff) — v2+
- Per-hunk accept/reject — v2+
- Chat history persistence (Y.Doc or Postgres) — v2+
- AI thinking awareness broadcast — v2+
- sandbox:error → auto-fix pre-population — Milestone 2
