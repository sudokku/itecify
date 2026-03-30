# Stack Research

**Domain:** UI/UX & Feature Polish for collaborative coding sandbox (v2.0 milestone)
**Researched:** 2026-03-30
**Confidence:** HIGH (all libraries verified against current npm registry, shadcn docs, and GitHub)

---

## Scope

This file covers ONLY the new packages and patterns required for the v2.0 milestone.
It does not re-document the validated v1.x baseline (Next.js, Hocuspocus, Monaco, y-monaco,
xterm, NextAuth, Prisma, Socket.io, OpenRouter, Zustand).

**Already installed in `apps/web` — do NOT reinstall:**

| Package | Version | Used By |
|---------|---------|---------|
| `sonner` | `^2.0.7` | Toast notifications — already present, needs wiring only |
| `zustand` | `^5.0.12` | AI chat store — already present |
| `@monaco-editor/react` | `^4.7.0` | Monaco editor — diff view builds on this |
| `react-syntax-highlighter` | `^16.1.1` | Code blocks in chat |
| `lucide-react` | `^1.7.0` | Icons including sidebar toggle icons |
| `tailwindcss` | `^4` | Design system |

---

## Recommended Stack (New Additions Only)

### Core Technologies

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| `react-resizable-panels` | `^4.8.0` | Editor/terminal split, sidebar widths | shadcn/ui's official backing library; v4.8.0 is current (npm, March 2026); React 19 + Next.js 15/16 confirmed compatible; shadcn's `<ResizablePanelGroup>` wrappers absorb all v4 API changes |
| `react-diff-view` | `^3.x` | Standalone per-hunk diff rendering for AI inline diff view | Actively maintained; hunk-level architecture with per-hunk `customEvents` callbacks; does NOT require a second Monaco instance, safe alongside the existing y-monaco binding |
| `diff` | `^5.x` | Compute unified diff strings from old/new content | Pure JS, no peer deps; feeds into `react-diff-view`'s `parseDiff()`; standard, well-maintained |

### Supporting Libraries

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `@types/diff` | `^5.x` | TypeScript declarations for `diff` | Always — `diff` does not ship its own types |

### Development Tools

No new dev tooling required. TypeScript strict mode and existing ESLint config cover all additions.

---

## Feature-by-Feature Decisions

### 1. Resizable Panels (editor/terminal split, sidebar widths)

**Use:** `react-resizable-panels` v4 via shadcn/ui's component wrappers.

Install the npm package and generate the shadcn component file:

```bash
npm install react-resizable-panels --workspace=apps/web
npx shadcn add resizable --cwd apps/web
# generates: apps/web/src/components/ui/resizable.tsx
```

The generated file exports `<ResizablePanelGroup>`, `<ResizablePanel>`, `<ResizableHandle>`. Use
these wrappers — not the raw library primitives — so that future v4 API changes (rename exports,
aria attribute changes) are isolated to the generated file.

**SSR / layout flicker:** On first render the server does not know panel sizes. Pass `defaultSize`
from a server-read cookie to avoid flicker when navigating. The library documents this pattern
explicitly for Next.js App Router SSR.

**Collapsible sidebar panels:** Use `collapsible` prop on `<ResizablePanel>` plus the imperative
`panelRef.current.collapse()` / `expand()` API (added in v4) for the sidebar toggle buttons.
No additional library needed for toggle behavior.

**Compatibility confirmed:** Listed as "Works with React 19 using npm" on the shadcn React 19
compatibility page. shadcn updated to v4 on February 2, 2025. v4.8.0 is the current npm release.

---

### 2. Toast Notifications

**No new packages.** `sonner@^2.0.7` is already installed in `apps/web`.

shadcn deprecated its own Radix-based `<Toast>` component in favor of Sonner. Sonner is the
official shadcn toast. v2.0.7 was released August 2, 2025; 518,000+ npm projects use it.

**All that is needed:** Add `<Toaster />` once to the root layout:

```tsx
// apps/web/src/app/layout.tsx
import { Toaster } from 'sonner';
// inside <body>:
<Toaster richColors position="bottom-right" />
```

Then call `toast.success()`, `toast.error()`, `toast.loading()` from any `'use client'` component.
No import from shadcn required — import directly from `'sonner'`.

---

### 3. AI Inline Diff View with Per-Hunk Accept/Reject

**Use:** `react-diff-view` (standalone React diff renderer) + `diff` (diff computation).

**Why NOT Monaco `DiffEditor`:**
Monaco's built-in diff editor (`IDiffEditor`) requires two separate model instances. Mounting
a `<DiffEditor>` component while `y-monaco` has a binding on the same file's `Y.Text` creates
conflicting model ownership — the Y.Doc binding and the diff editor both want to own the model.
This causes unpredictable CRDT desync. The safe architectural boundary is: render diffs outside
Monaco entirely, then apply accepted hunks back to the Y.Text explicitly.

**Why NOT the `monaco-inline-diff-editor-with-accept-reject-undo` repo:**
Not an npm package. Requires copy-paste of ~500 lines depending on Monaco internals at version
0.54 (current is higher). No y-monaco compatibility stated. Maintenance risk is high.

**How to implement per-hunk accept/reject with `react-diff-view`:**

```tsx
import { parseDiff, Diff, Hunk } from 'react-diff-view';
import { createTwoFilesPatch } from 'diff';

// 1. Compute diff string (outside Monaco)
const diffText = createTwoFilesPatch(
  filename, filename, oldContent, newContent
);

// 2. Parse into hunk data
const [file] = parseDiff(diffText);

// 3. Render with per-hunk buttons
file.hunks.map((hunk) => (
  <div key={hunk.content}>
    <Hunk hunk={hunk} />
    <button onClick={() => applyHunk(hunk)}>Accept</button>
    <button onClick={() => rejectHunk(hunk)}>Reject</button>
  </div>
));

// 4. Apply accepted hunk back to Y.Text
function applyHunk(hunk) {
  const yText = ydoc.getText(filename);
  // apply change lines to yText using Y.Text insert/delete
}
```

The `react-diff-view` library exposes `customEvents` per hunk and a widget system for inline
overlays — both are valid integration points for the accept/reject UI.

```bash
npm install react-diff-view diff --workspace=apps/web
npm install -D @types/diff --workspace=apps/web
```

---

### 4. In-App Zoom / Font Scale

**No new packages.** Use CSS custom property + Monaco's `updateOptions` API.

**Pattern (10 lines of code, no library):**

```ts
// In Zustand UIStore (new slice, same store pattern as useAIStore)
interface UIStore {
  fontSize: number;           // 12–24, default 14
  setFontSize: (n: number) => void;
}

// On setFontSize:
document.documentElement.style.setProperty('--editor-font-size', `${n}px`);
monacoEditorRef.current?.updateOptions({ fontSize: n });
localStorage.setItem('itecify-font-size', String(n));
```

**CSS side:** Tailwind `text-[var(--editor-font-size)]` on sidebar/chat text. Monaco handles
its own font via `updateOptions`; no CSS needed for the editor area.

**Persistence:** Store in `localStorage` (user preference, not project data). Read on mount with
`useEffect` to avoid SSR hydration mismatch:

```ts
useEffect(() => {
  const saved = localStorage.getItem('itecify-font-size');
  if (saved) setFontSize(Number(saved));
}, []);
```

Do NOT use Zustand `persist` middleware for zoom. PROJECT.md documents that `persist` causes
Next.js 15 App Router hydration errors (validated in v1.2). Manual `localStorage` read in
`useEffect` is the safe pattern.

Monaco `editor.updateOptions({ fontSize })` is the only API for programmatic font change without
remounting the editor instance. Verified in Monaco Editor docs.

---

### 5. Chat History Persistence

**Use:** PostgreSQL via Prisma. New `ChatMessage` model. Fetch on editor mount; save after
each AI response completes.

**Why NOT localStorage:**
- Chat is project-scoped and user-scoped — switching devices or browsers loses history
- `useAIStore` explicitly has no `persist` middleware (documented v1.2 decision: causes
  App Router hydration errors)
- localStorage is appropriate for UI preferences (zoom), not relational project data

**Why NOT Y.Doc (`ai-suggestions` Y.Map):**
- Y.Doc is the live CRDT collaboration layer; chat history is an append-only log
- Hocuspocus SQLite persistence is for Y.Doc state, not queryable chat records
- Loading the full Y.Doc state to hydrate chat history is expensive and semantically wrong

**Why PostgreSQL:**
- Already in the stack; `Project` model with cuid PK already exists
- A single Prisma migration adds the `ChatMessage` model
- `GET /projects/:id/messages?limit=50` is a simple indexed query

**Prisma schema addition (append to `apps/server/prisma/schema.prisma`):**

```prisma
model ChatMessage {
  id        String   @id @default(cuid())
  projectId String
  role      String   // "user" | "assistant"
  content   String   @db.Text
  model     String?  // which AI model was used (e.g. "openai/gpt-4o-mini")
  createdAt DateTime @default(now())

  project Project @relation(fields: [projectId], references: [id], onDelete: Cascade)
}

// Also add to Project model:
// chatMessages ChatMessage[]
```

**API surface (Express routes, `apps/server/src/routes/`):**

```
GET  /api/projects/:id/messages?limit=50  — load history on editor mount
POST /api/projects/:id/messages           — save after each AI response completes (fire-and-forget)
```

Load is triggered once in `ChatSidebar` on mount (after the socket and ydoc are ready). Save is
fire-and-forget from the same location that currently emits `ai:suggest` — after the full
streaming response is assembled in the Zustand store.

---

### 6. Sidebar Toggle Buttons

**No new packages.** Use `lucide-react` (`PanelLeft`, `PanelRight` icons) + React `useState` +
`react-resizable-panels` imperative API (`panelRef.current.collapse()` / `expand()`).

Collapsing a `<ResizablePanel collapsible>` via its imperative handle animates the resize handle
out of view correctly. No CSS hacks needed.

---

## Installation Summary

```bash
# New library: resizable panels (shadcn component + underlying library)
npm install react-resizable-panels --workspace=apps/web
npx shadcn add resizable --cwd apps/web

# New libraries: standalone diff view + diff computation
npm install react-diff-view diff --workspace=apps/web
npm install -D @types/diff --workspace=apps/web

# No new installs for:
#   - Toast (sonner already at ^2.0.7)
#   - Zoom/font scale (CSS var + updateOptions, no library)
#   - Sidebar toggles (lucide-react already installed)
#   - Chat persistence (Prisma migration only, no new npm dep)
```

---

## Alternatives Considered

| Recommended | Alternative | Why Not |
|-------------|-------------|---------|
| `react-resizable-panels` v4 | `allotment` | Less actively maintained; no shadcn wrapper; more integration work for no benefit |
| `react-resizable-panels` v4 | `re-resizable` | Element-level, not layout-level; doesn't handle panel group percentages or cookie persistence patterns |
| `react-diff-view` | Monaco `DiffEditor` | Conflicts with y-monaco binding on the same Y.Text model; two Monaco instances per file is too expensive; CRDT desync risk |
| `react-diff-view` | `diff2html` | Generates raw HTML strings; harder to attach React `onClick` handlers per hunk for accept/reject |
| `react-diff-view` | `react-diff-viewer` (praneshr) | Abandoned — last published 6 years ago; no React 18+ support |
| PostgreSQL (Prisma) | Y.Doc / `ai-suggestions` | Chat is append-only log, not CRDT; wrong abstraction; Hocuspocus SQLite is for Y.Doc state |
| PostgreSQL (Prisma) | localStorage | Project-scoped data must survive device changes; hydration errors with Zustand persist in App Router |
| CSS var + `updateOptions` | `react-zoom-pan-pinch` | That library is for canvas/image zoom, not font size scaling in a text editor |
| Sonner (already installed) | `react-hot-toast` | Sonner is shadcn's official toast; already installed; adding a second toast library is wasteful |
| Sonner (already installed) | shadcn legacy `<Toast>` | Deprecated by shadcn in favor of Sonner |

---

## What NOT to Use

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| Monaco `<DiffEditor>` for inline diff | Conflicts with y-monaco binding on the same file model; CRDT desync | `react-diff-view` — renders outside Monaco, applies hunks back to Y.Text |
| shadcn legacy `<Toast>` (Radix-based) | Deprecated; adds Radix Toast peer dep for no benefit | `sonner` — already installed |
| `react-diff-viewer` (praneshr) | Abandoned 6 years ago; no React 18+ compatibility | `react-diff-view` (otakustay) |
| Zustand `persist` for chat messages | Documented decision in PROJECT.md: causes App Router hydration errors | PostgreSQL via Prisma REST API + manual `useEffect` load |
| Zustand `persist` for font size | Same App Router hydration error risk | Manual `localStorage.getItem` in `useEffect` |
| `allotment` | Less actively maintained than react-resizable-panels; no shadcn support | `react-resizable-panels` v4 via shadcn wrappers |

---

## Version Compatibility

| Package | Version | Compatible With | Notes |
|---------|---------|-----------------|-------|
| `react-resizable-panels` | `^4.8.0` | React 19.2.4, Next.js 16.2.1 | Confirmed on shadcn React 19 compat page; use shadcn wrappers, not raw library exports |
| `react-diff-view` | `^3.x` | React 18+, React 19 | No deprecated React APIs; pure rendering |
| `diff` | `^5.x` | Node 22, browser | Pure JS, zero deps; `createTwoFilesPatch` for unified diff strings |
| `sonner` | `^2.0.7` | React 18+, React 19.2.4 | Already installed; v2.0.7 released Aug 2025 |
| `y-monaco` | `^0.1.6` | `yjs@^13.x` | Existing binding — diff view must NOT mount a second DiffEditor against the same Y.Text |

---

## Sources

- [react-resizable-panels CHANGELOG (main branch)](https://github.com/bvaughn/react-resizable-panels/blob/main/CHANGELOG.md) — v4.8.0 latest confirmed HIGH confidence
- [shadcn/ui Resizable docs](https://ui.shadcn.com/docs/components/resizable) — updated to v4 February 2025; wrapper API unchanged HIGH confidence
- [shadcn/ui React 19 compat page](https://ui.shadcn.com/docs/react-19) — react-resizable-panels listed "Works with React 19 using npm" HIGH confidence
- [shadcn/ui Sonner docs](https://ui.shadcn.com/docs/components/sonner) — Sonner is official shadcn toast; legacy Toast deprecated HIGH confidence
- [sonner GitHub (emilkowalski/sonner)](https://github.com/emilkowalski/sonner) — v2.0.7 released August 2, 2025; 518k dependents HIGH confidence
- [react-diff-view GitHub (otakustay)](https://github.com/otakustay/react-diff-view) — hunk API, customEvents per hunk MEDIUM confidence
- [Yjs Monaco bindings docs](https://docs.yjs.dev/ecosystem/editor-bindings/monaco) — y-monaco binding model ownership MEDIUM confidence
- [Monaco Editor IStandaloneEditorConstructionOptions](https://microsoft.github.io/monaco-editor/typedoc/interfaces/editor.IStandaloneEditorConstructionOptions.html) — fontSize via updateOptions MEDIUM confidence
- `apps/web/package.json` inspection — sonner, zustand, lucide-react, @monaco-editor/react already present HIGH confidence
- `apps/server/prisma/schema.prisma` inspection — ChatMessage model absent; Project model available for relation HIGH confidence

---

*Stack research for: iTECify v2.0 — UI/UX & Feature Polish*
*Researched: 2026-03-30*
