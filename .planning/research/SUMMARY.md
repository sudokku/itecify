# Project Research Summary

**Project:** iTECify v2.0 — UI/UX & Feature Polish
**Domain:** Real-time collaborative AI-powered web IDE — polish milestone
**Researched:** 2026-03-30
**Confidence:** HIGH

## Executive Summary

iTECify v2.0 is a UI/UX polish milestone on top of a fully-functioning v1.2 collaborative sandbox. The product already has Monaco + y-monaco + Hocuspocus + xterm.js + Socket.io + Auth.js + Prisma all working in production. This milestone does NOT require new architectural invention — it requires careful integration work that respects hard-won constraints (two-port architecture, no Zustand persist middleware, y-monaco model ownership). The research confirms that the vast majority of features are achievable with minimal or zero new npm dependencies; the three new packages needed are `react-resizable-panels`, `react-diff-view`, and `diff`. Everything else builds on what is already installed.

The recommended approach is to structure work as five sequential layers: (1) database and API foundation first, (2) layout restructure second because it is the most disruptive change and must happen before any other EditorShell modifications, (3) AI interaction improvements third because they require the Monaco ref threading that the layout restructure establishes, (4) project and file management fourth, and (5) polish and bug fixes last. The inline diff / per-hunk accept-reject feature is the only high-complexity feature; it is correctly deferred to v2.1 because it requires destroying and recreating the y-monaco MonacoBinding, which carries multi-peer CRDT risk.

The top risks are: (a) the terminal:resize socket event firing with stale dimensions during panel drag — mitigated by a 150ms debounce; (b) y-monaco binding conflict if a Monaco DiffEditor is mounted over the same Y.Text model — mitigated by using `react-diff-view` outside Monaco entirely; (c) Hocuspocus SQLite orphaning on project delete — mitigated by a two-step delete that removes the SQLite document before the PostgreSQL row. All three risks are well-understood and have clear prevention strategies documented in the research.

---

## Key Findings

### Recommended Stack

The baseline (Next.js 15, Hocuspocus, Monaco, y-monaco, xterm.js, NextAuth, Prisma, Socket.io, OpenRouter, Zustand) is fully validated and does not change. Three new npm packages are needed: `react-resizable-panels@^4.8.0` (shadcn's official backing library, React 19 compatible), `react-diff-view@^3.x` (standalone hunk-level diff renderer that avoids the y-monaco conflict), and `diff@^5.x` (pure-JS unified diff string computation that feeds `react-diff-view`). `sonner` for toasts, `lucide-react` for icons, and `react-syntax-highlighter` for chat code blocks are already installed and need wiring only.

Two critical "do not use" decisions from the research: do not mount Monaco's built-in `<DiffEditor>` against the live Y.Text-backed model (CRDT desync risk); do not add Zustand `persist` middleware to any store (Next.js 15 App Router hydration error — validated broken in v1.2). Both have safe alternatives documented in STACK.md.

**Core technologies (new additions only):**
- `react-resizable-panels@^4.8.0`: layout-level resizable panels for editor/terminal split and sidebar widths — shadcn/ui official backing library, React 19 confirmed
- `react-diff-view@^3.x`: per-hunk diff rendering outside Monaco — avoids y-monaco model ownership conflict
- `diff@^5.x`: unified diff string computation — pure JS, feeds `react-diff-view`'s `parseDiff()`
- CSS custom property + Monaco `updateOptions`: in-app zoom — zero new dependencies, correct approach for xterm.js and Monaco

### Expected Features

The feature research distinguishes between P1 (must ship v2.0), P2 (should ship or defer to v2.1), and P3 (future milestone). The research is opinionated: inline diff and per-hunk accept/reject are explicitly P3 because the y-monaco conflict makes them disproportionately risky for a polish milestone.

**Must have (P1 — table stakes):**
- Terminal at bottom with resizable drag handle — removes the biggest layout complaint; users expect this from every dev tool
- Right sidebar (AI panel) toggle — mirrors existing left sidebar toggle; asymmetry is jarring
- Toast notifications for all mutations — file operations, project operations, connection state
- AI chat code blocks with syntax highlighting and copy button — AI responses are unreadable without this
- Project rename from dashboard — table stakes for any project management tool
- Project delete with confirmation dialog — required for dashboard housekeeping
- UAT-4 fix: sandbox timeout container release — known bug from v1.1 (`pool.release()` and `sessions.delete()` never called in the timeout branch of `sandbox-socket.ts`)

**Should have (P2 — differentiators, ship in v2.0 or v2.1):**
- Chat history persistence via PostgreSQL — project-scoped chat must survive refresh and device changes
- In-app zoom control via per-component font-size API — professional touch for multi-monitor workflows
- AI insertion modes: replace file / insert at cursor — surgical AI acceptance beyond whole-file replace
- Better chat message bubble UI — visual polish to match AI-first product positioning

**Defer to v2.1+ (P3 — high complexity):**
- Inline diff view for AI suggestions — requires y-monaco binding teardown/recreate cycle; multi-peer CRDT risk
- Per-hunk accept/reject — depends on inline diff view
- Apply-as-diff AI insertion mode — depends on inline diff view

### Architecture Approach

All v2.0 features map cleanly to the existing architecture without new services, new socket events, or new ports. The layout restructure is confined to `EditorShell.tsx` JSX only — `TerminalPanel.tsx` is container-agnostic. Chat persistence and project management use new Next.js App Router API routes hitting PostgreSQL. AI insertion modes become client-side `ydoc.transact()` writes — no Express changes needed. The `POST /api/ai/accept` endpoint becomes a status-only update; the Y.Text write moves to the client where the Monaco cursor position is actually known.

**Components that change:**
1. `EditorShell.tsx` — layout restructure (terminal bottom), right panel toggle, Monaco ref threading, project name display
2. `ChatSidebar.tsx` — fetch chat history on mount, POST each message pair to API
3. `SuggestionPanel.tsx` — insertion mode buttons, client-side Y.Text writes, receives Monaco ref
4. `CollaborativeEditor.tsx` — exposes `editorRef` via forwarded ref or callback
5. `ProjectCard.tsx` — adds DropdownMenu with rename and delete actions

**New components:**
- `ZoomControls.tsx` — +/- buttons in top bar
- `RenameProjectDialog.tsx` — controlled dialog for project rename
- `DeleteProjectDialog.tsx` — confirm dialog for project delete

**New API routes (Next.js App Router, all PostgreSQL):**
- `PATCH /api/projects/[id]` — rename with ownership check
- `DELETE /api/projects/[id]` — delete with cascade (PostgreSQL + Hocuspocus SQLite + Socket.io redirect)
- `GET /api/projects/[id]/chat` — load chat history on editor mount
- `POST /api/projects/[id]/chat` — save message after AI response completes

**No new socket events. No new Express routes. UAT-4 fix is the only change to existing Express code.**

### Critical Pitfalls

1. **terminal:resize fires with stale dimensions during drag** — `ResizeObserver` fires on every animation frame of a CSS transition. Debounce `fitAddon.fit()` + `socket.emit('terminal:resize')` by 150ms; emit only when `cols/rows` actually change; implement PTY `exec.resize()` server-side in the same phase as the drag handle.

2. **y-monaco MonacoBinding conflict with Monaco DiffEditor** — Mounting a DiffEditor on or near the Y.Text-backed model pushes mutations through the binding to all peers. For v2.0: use `react-diff-view` outside Monaco entirely. For future inline diff (v2.1): destroy the binding before the diff preview and recreate it after accept/reject.

3. **Project delete leaves Hocuspocus SQLite orphaned** — Deleting the PostgreSQL row does not remove the Hocuspocus SQLite document. Fix: (1) broadcast `project:deleted` via Socket.io to redirect open browser tabs; (2) remove the SQLite document via Hocuspocus extension API or a `beforeLoadDocument` hook that rejects missing projects.

4. **Chat persistence via Zustand persist middleware causes hydration errors** — Validated broken in v1.2. Never add `persist` middleware. Use `useEffect` to fetch from the PostgreSQL API on mount (client-side only).

5. **CSS zoom via `transform: scale()` breaks xterm.js character cell geometry** — xterm.js uses `getBoundingClientRect()` for character measurement; CSS transforms corrupt this. Implement zoom as discrete font-size changes: `terminal.options.fontSize = BASE * zoom` + `fitAddon.fit()` for xterm, `editor.updateOptions({ fontSize })` for Monaco.

---

## Implications for Roadmap

Based on the architecture build order identified in ARCHITECTURE.md, the following phase structure is recommended. The order respects compilation dependencies, minimizes integration risk, and ensures each phase is independently shippable.

### Phase 1: Database & API Foundation

**Rationale:** All persistence features (chat history, project rename, project delete) require Prisma models and API routes. These have no frontend dependencies and can be built and tested in isolation before any UI changes. Building them first means every subsequent phase can wire to a live API immediately.
**Delivers:** `ChatMessage` Prisma model + migration; `GET/POST /api/projects/[id]/chat`; `PATCH/DELETE /api/projects/[id]`; auth-guarded ownership checks on all routes.
**Addresses:** Chat history persistence (P2); Project rename/delete (P1)
**Avoids:** Pitfall 3 (hydration from persist middleware) — correct persistence architecture established before any frontend work

### Phase 2: Layout Restructure

**Rationale:** Moving the terminal to the bottom is the highest-impact, most disruptive change. It modifies `EditorShell.tsx` which is touched by almost every other phase. Doing it first ensures all subsequent phases integrate against the final layout. The xterm.js FitAddon / ResizeObserver interaction must be validated here before zoom is added.
**Delivers:** Terminal at bottom with resizable drag handle (`react-resizable-panels`); right sidebar AI panel toggle; PTY `exec.resize()` wired server-side; debounced `terminal:resize` protocol.
**Uses:** `react-resizable-panels@^4.8.0` via `npx shadcn add resizable`
**Avoids:** Pitfall 1 (terminal:resize stale dimensions) — debounce and PTY resize land together; Pitfall 6 (xterm CSS zoom) — terminal fit behavior validated in this phase before zoom is added

### Phase 3: AI Chat Improvements

**Rationale:** After layout is stable, the AI panel is in its final position. Chat improvements (code blocks, better UI, history persistence) should be built against the settled layout. Chat persistence depends on Phase 1 API routes. Code block rendering requires no new dependencies.
**Delivers:** Chat message code blocks with syntax highlighting and copy button; distinct user/assistant bubble UI with timestamps; chat history load-on-mount from PostgreSQL via `useEffect`; save-after-response to PostgreSQL.
**Uses:** `react-syntax-highlighter` (already installed); Phase 1 chat API routes
**Avoids:** Pitfall 3 (Zustand persist hydration error) — `useEffect` load pattern confirmed; Pitfall 8 (PeerManager teardown race) — writes go through PostgreSQL API, not server-side AIPeer ydoc

### Phase 4: AI Code Insertion Modes

**Rationale:** Requires the Monaco editor ref thread-through established during the layout restructure (`CollaborativeEditor` exposes ref → `EditorShell` holds it → `AIPanelTabs` passes it → `SuggestionPanel` consumes it). Must follow Phase 2 so the ref prop chain exists. Moves accept logic to the client for cursor-aware insertion.
**Delivers:** Three insertion modes on the suggestion card (Replace file, Insert at cursor, Apply as diff placeholder); client-side `ydoc.transact()` for all Y.Text writes; `POST /api/ai/accept` demoted to status-only update.
**Avoids:** Pitfall 2 (charOffset computed server-side on stale document) — cursor offset read from Monaco on the client, applied immediately via `ydoc.transact()`

### Phase 5: Project & File Management

**Rationale:** Dashboard-level project rename and delete require Phase 1 API routes. The cascade delete (PostgreSQL + Hocuspocus SQLite + Socket.io redirect) is the most operationally complex piece. File tree rename/delete is largely already implemented — this phase verifies, guards edge cases, and polishes it.
**Delivers:** `ProjectCard` dropdown with Rename/Delete; `RenameProjectDialog`; `DeleteProjectDialog` with Hocuspocus SQLite cleanup + Socket.io `project:deleted` broadcast; in-editor project name display; file tree rename/delete toast confirmation; `CollaborativeEditor` guard for stale Y.Text on remote rename.
**Avoids:** Pitfall 7 (Hocuspocus SQLite orphan on project delete) — two-step delete is the explicit deliverable; Pitfall 5 (stale Y.Text on remote rename) — `filesMap.has(path)` guard added before creating empty Y.Text

### Phase 6: Polish & Bug Fixes

**Rationale:** All structural changes are complete. This phase covers the remaining P1/P2 items: in-app zoom (safe now that layout is final and terminal fit behavior is validated), comprehensive toast coverage, and UAT-4 bug fix. Low-risk changes are easier to ship cleanly as a final sweep without disturbing the structural phases.
**Delivers:** In-app zoom control (`ZoomControls.tsx` + `useZoom` Zustand slice); comprehensive toast notifications for all mutations; UAT-4 fix (`pool.release()` + `sessions.delete()` in `sandbox-socket.ts` timeout handler); hardcoded `localhost:3002` replaced with env var.
**Avoids:** Pitfall 6 (CSS zoom breaks xterm) — zoom implemented via `terminal.options.fontSize` and `editor.updateOptions`, not `transform: scale()`

### Phase Ordering Rationale

- Foundation before UI (Phase 1 before all others) prevents phase rework where UI is built with no backend to connect to.
- Layout before features (Phase 2 before 3/4/5) ensures all subsequent phases integrate against the final `EditorShell` structure; ref threading established once.
- AI chat before AI insertion (Phase 3 before 4) because chat code blocks are simpler and validate the AI panel render pipeline in the new layout before adding insertion complexity.
- Project management after AI insertion (Phase 5 after 4) because the cascade delete is operationally complex and should not be combined with the Monaco ref plumbing work.
- Polish last (Phase 6) because zoom interacts with the terminal container, which must be finalized before zoom correctness can be tested.

### Research Flags

Phases likely needing deeper research during planning:
- **Phase 4 (AI insertion modes):** The `ydoc.transact()` cursor offset application has an edge case when the AIPeer server-side ydoc lags behind the frontend ydoc. A test plan for concurrent edits should be written before implementation begins.
- **Phase 5 (project delete cascade):** Hocuspocus extension API for programmatic SQLite document deletion is not confirmed against the installed version. A spike to confirm the correct API call (or `beforeLoadDocument` hook pattern) should precede implementation.

Phases with standard patterns (skip research-phase):
- **Phase 1 (DB/API):** Prisma model + Next.js App Router API route is a well-documented pattern.
- **Phase 2 (layout):** `react-resizable-panels` v4 with shadcn wrappers is fully documented; terminal ResizeObserver pattern already exists in the codebase.
- **Phase 3 (chat UI):** `react-syntax-highlighter` usage pattern already exists in `SuggestionPanel.tsx`; PostgreSQL fetch-on-mount pattern is standard.
- **Phase 6 (polish/UAT-4):** Bug fix location confirmed (`sandbox-socket.ts` lines 121-127); zoom API verified (Monaco `updateOptions`, xterm `options.fontSize`).

---

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | All packages verified against npm registry, shadcn docs, and GitHub as of March 2026; version compatibility confirmed for React 19 / Next.js 15 |
| Features | HIGH | Derived from direct codebase inspection of current state + competitor analysis; P1/P2/P3 classification is well-grounded in implementation cost |
| Architecture | HIGH | All findings from direct codebase file inspection — actual component structure, prop interfaces, and bug locations confirmed in source |
| Pitfalls | HIGH | Critical pitfalls backed by specific GitHub issues (xterm #2488, #3242, Hocuspocus #803) and direct code inspection confirming UAT-4 bug location in `sandbox-socket.ts` |

**Overall confidence:** HIGH

### Gaps to Address

- **Hocuspocus document deletion API:** The exact server-side call to remove a SQLite document when a project is deleted is not confirmed. `@hocuspocus/extension-sqlite` programmatic document removal was not verified against the installed version. Spike required in Phase 5 planning.
- **react-diff-view per-hunk customEvents integration:** The accept/reject widget pattern with `customEvents` is documented but only at MEDIUM confidence — no verified working integration in a y-monaco context exists. Acceptable since inline diff is deferred to v2.1.
- **Chat API route placement disagreement:** STACK.md recommends Express routes; ARCHITECTURE.md recommends Next.js App Router routes. Resolution: use Next.js App Router routes — they benefit from Auth.js session checking via `auth()` without an extra network hop, and all chat persistence is PostgreSQL-only with no real-time requirements.

---

## Sources

### Primary (HIGH confidence)
- Direct codebase inspection: `EditorShell.tsx`, `TerminalPanel.tsx`, `AIPanelTabs.tsx`, `ChatSidebar.tsx`, `SuggestionPanel.tsx`, `CollaborativeEditor.tsx`, `AIPeer.ts`, `PeerManager.ts`, `useFileTree.ts`, `useAIStore.ts`, `sandbox-socket.ts`, `schema.prisma`, `socket-events.ts`, `yjs-schema.ts`, `apps/web/package.json`
- [shadcn/ui Resizable docs](https://ui.shadcn.com/docs/components/resizable) — react-resizable-panels v4 wrapper API, updated February 2025
- [shadcn/ui React 19 compat page](https://ui.shadcn.com/docs/react-19) — react-resizable-panels "Works with React 19 using npm" confirmed
- [shadcn/ui Sonner docs](https://ui.shadcn.com/docs/components/sonner) — Sonner is official shadcn toast; legacy Radix Toast deprecated
- [sonner GitHub (emilkowalski/sonner)](https://github.com/emilkowalski/sonner) — v2.0.7 released August 2, 2025; 518k dependents
- [react-resizable-panels CHANGELOG](https://github.com/bvaughn/react-resizable-panels/blob/main/CHANGELOG.md) — v4.8.0 current as of March 2026
- `.planning/PROJECT.md` — documented key decisions: no Zustand persist, two-port architecture, cancelStream vs destroy

### Secondary (MEDIUM confidence)
- [react-diff-view GitHub (otakustay)](https://github.com/otakustay/react-diff-view) — hunk API, customEvents per hunk
- [Yjs Monaco bindings docs](https://docs.yjs.dev/ecosystem/editor-bindings/monaco) — y-monaco model ownership constraints
- [Monaco Editor IStandaloneEditorConstructionOptions](https://microsoft.github.io/monaco-editor/typedoc/interfaces/editor.IStandaloneEditorConstructionOptions.html) — fontSize via updateOptions
- [Cursor features page](https://cursor.com/features) — AI diff view, inline suggestion UX patterns
- [Vercel AI SDK markdown chatbot with memoization](https://ai-sdk.dev/cookbook/next/markdown-chatbot-with-memoization) — streaming-safe markdown rendering pattern

### Tertiary (confirming known pitfalls)
- [xterm.js Issue #2488](https://github.com/xtermjs/xterm.js/issues/2488) — CSS transform breaks character cell geometry (confirmed unresolved)
- [xterm.js Issue #3242](https://github.com/xtermjs/xterm.js/issues/3242) — character selection affected by CSS scaling
- [Hocuspocus Issue #803](https://github.com/ueberdosis/hocuspocus/issues/803) — provider.destroy() reopens connection
- [Liveblocks: Why you can't delete Yjs documents](https://liveblocks.io/docs/guides/why-you-cant-delete-yjs-documents) — Y.Doc orphan risk on project delete
- [Zustand + Next.js hydration Discussion #1382](https://github.com/pmndrs/zustand/discussions/1382) — persist middleware hydration error pattern

---
*Research completed: 2026-03-30*
*Ready for roadmap: yes*
