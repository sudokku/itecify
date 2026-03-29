# Phase 7: Collaborative Editor, File System, and Presence - Research

**Researched:** 2026-03-29
**Domain:** Monaco Editor + Y.js collaborative editing, file tree CRDT, Y.js awareness / presence
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Editor Layout & Panels**
- Fixed sidebar + flex editor layout: file tree (240px fixed), Monaco editor (flex-1), right panel (280px fixed placeholder)
- Right panel contains two stacked placeholders: "AI Peer (coming soon)" on top, "Terminal (coming soon)" on bottom
- File tree sidebar is collapsible via a toggle button
- Presence bar (connected user avatars) displayed in the top bar, right-aligned — standard pattern (Google Docs, Figma)
- Dark mode only, Zinc theme, shadcn/ui New York variant (carried from Phase 5)

**File Tree Interactions**
- File/folder creation: toolbar icons ('+' for file, '+' for folder) at top of file tree, plus right-click context menu
- Full nested folder support — folders can contain folders, expand/collapse with arrow icons (matches FileNode.parentId)
- Rename: inline editing — context menu or F2 triggers editable text field in-place, Enter to confirm, Escape to cancel
- Delete: confirmation dialog before removing — prevents accidental data loss in collaborative sessions
- Context menu items: New File, New Folder, Rename, Delete
- All file tree changes propagate to peers via Y.Array("fileTree") transactions

**Tab Bar & Multi-File UX**
- Tab overflow: horizontal scroll with arrow buttons at edges (VS Code pattern)
- No unsaved/modified indicators — Y.js CRDT syncs all changes in real-time, no concept of "unsaved"
- Clicking a file in the tree always opens a new tab (no preview tab pattern — simple and predictable)
- File deleted by another user while open: auto-close the tab with a toast notification "[filename] was deleted by another user", switch to next available tab
- Each tab close button (x) on the tab — standard pattern
- Switching tabs swaps the Monaco Y.Text binding without data loss (known edge case: MonacoBinding destroy on rapid tab switching — needs stress testing)

**Presence & Cursor Display**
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

### Deferred Ideas (OUT OF SCOPE)
None — discussion stayed within phase scope.
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| COLLAB-01 | Multiple users can open the same project and edit code simultaneously in a shared Monaco Editor | MonacoBinding + HocuspocusProvider on Y.Text from Y.Map("files") |
| COLLAB-06 | User can create, rename, and delete files within the editor; changes propagate to all peers via Y.Doc | Y.Array("fileTree") observe pattern + Y.Map("files") keyed by path |
| PRES-01 | Each connected user's cursor position and selection is visible to all other users in the editor | MonacoBinding awareness param + CSS class injection per clientId |
| PRES-02 | Each user's presence is displayed with a name label and distinct color | provider.setAwarenessField("user", {name, color}) + yRemoteSelectionHead-${clientId} CSS |
| PRES-03 | User presence is cleaned up (awareness state set to null) on tab close or disconnect | window "unload" event + provider.awareness.setLocalState(null) + useEffect cleanup |
| UI-02 | Monaco Editor is loaded via dynamic(..., { ssr: false }) inside a 'use client' component | next/dynamic with ssr:false, 'use client' wrapper component |
| UI-04 | Editor layout renders three panels: file tree (left), Monaco editor (center), AI panel + terminal (right/bottom) | CSS flex layout with fixed widths per CONTEXT.md decisions |
| UI-05 | File tabs across editor top — open multiple files, active tab highlighted, close per tab | Single editor instance + model-per-file + setModel() on switch, saveViewState/restoreViewState |
| UI-06 | File tree context menu with rename, delete, duplicate | shadcn/ui Radix-based context menu (right-click), inline rename input |
| INTG-01 | getCurrentFileContent(ydoc, filePath) utility exported for Dev 2 sandbox integration | Pure Y.Doc function in @itecify/shared — no Monaco dependency |
</phase_requirements>

---

## Summary

Phase 7 implements the collaborative editor core: a Monaco editor synchronized via Y.js CRDT, a Y.Doc-backed file tree with full CRUD, multi-file tabs, and live user presence with cursors. The stack is well-established: `@monaco-editor/react` wraps Monaco for React/Next.js, `y-monaco`'s `MonacoBinding` bridges a `Y.Text` entry to the Monaco model, and `@hocuspocus/provider`'s `HocuspocusProvider` connects to the Phase 6 Hocuspocus server with JWT token authentication.

The most important integration nuance is that **`@hocuspocus/provider` is the correct client provider** — not the generic `y-websocket` `WebsocketProvider` — because the Phase 6 server is Hocuspocus-specific (uses binary protocol extensions, authentication hooks, and `onAuthenticate`). The `HocuspocusProvider` sends the JWT token automatically and exposes `provider.awareness` for presence. For cursor display, `y-monaco` injects dynamic CSS classes (`yRemoteSelectionHead-${clientId}`) that must be styled via JavaScript-managed stylesheets based on awareness state.

Multi-file tabs require a single Monaco editor instance whose active model is swapped via `editor.setModel()`. Each file tab corresponds to a Monaco model created at a URI derived from the file path; view state (cursor, scroll) is saved and restored per model on switch. The `MonacoBinding` must be destroyed before switching and recreated on the new model. The known edge case documented in STATE.md (rapid tab switch stress) is addressed by a debounce guard in the binding swap path.

**Primary recommendation:** Use `HocuspocusProvider` (not `WebsocketProvider`) for all Y.doc/awareness communication; use a single `MonacoEditor` instance with imperative model management for tabs; and inject per-user cursor CSS from a single dynamically updated `<style>` element.

---

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@monaco-editor/react` | 4.7.0 | React wrapper for Monaco that handles SSR, worker config, loader | Avoids webpack worker config; compatible with Next.js; React 19 supported |
| `y-monaco` | 0.1.6 | `MonacoBinding` connecting `Y.Text` to Monaco model with awareness cursor injection | Official Yjs Monaco binding |
| `@hocuspocus/provider` | 3.4.4 | `HocuspocusProvider` client connecting to Hocuspocus server with JWT auth + awareness | Required for Hocuspocus v3 server protocol — not generic y-websocket |
| `yjs` | 13.6.30 | Y.Doc, Y.Text, Y.Array, Y.Map CRDT types | Already a peer dependency of all Y.js libs |
| `y-protocols` | 1.0.7 | Awareness protocol (used internally by provider and MonacoBinding) | Peer dependency; provides `Awareness` type import |
| `sonner` | 2.0.7 | Toast notifications (tab deleted by peer, etc.) | shadcn/ui official toast solution; replaces deprecated shadcn toast |

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `lucide-react` | 1.7.0 (already installed) | File tree icons, toolbar buttons (ChevronRight, File, Folder, X, Plus) | Already in project — use for all iconography |
| `monaco-editor` | 0.55.1 (auto-installed as peer dep) | The actual Monaco engine | Installed implicitly by `@monaco-editor/react`; version range >= 0.25.0 < 1 |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `@hocuspocus/provider` | `y-websocket` `WebsocketProvider` | y-websocket works for generic Y.js servers; Hocuspocus server uses proprietary auth protocol — must use `@hocuspocus/provider` |
| Custom file tree (hand-rolled) | `shadcn-tree-view` library | shadcn-tree-view exists but adds external dependency; the file tree here is tightly coupled to Y.Array and FileNode — hand-roll is appropriate |
| `sonner` toast | shadcn `<Toast>` component | shadcn has deprecated its own Toast in favor of Sonner; Sonner is the current recommendation |

**Installation:**

```bash
# In apps/web
npm install @monaco-editor/react y-monaco @hocuspocus/provider sonner

# yjs and y-protocols are already peer deps — verify they are in apps/web/package.json
# If not already present:
npm install yjs y-protocols
```

**Version verification (confirmed 2026-03-29 via npm registry):**

| Package | Published Latest |
|---------|-----------------|
| `@monaco-editor/react` | 4.7.0 |
| `y-monaco` | 0.1.6 (July 2024) |
| `@hocuspocus/provider` | 3.4.4 |
| `yjs` | 13.6.30 |
| `y-protocols` | 1.0.7 |
| `sonner` | 2.0.7 |
| `monaco-editor` | 0.55.1 (auto peer dep) |

---

## Architecture Patterns

### Recommended Project Structure

```
apps/web/src/
├── app/
│   └── editor/
│       └── [id]/
│           └── page.tsx              # Server component — resolves params, passes to client shell
├── components/
│   ├── editor/
│   │   ├── EditorShell.tsx           # 'use client' — top-level layout, Y.doc lifecycle, provider
│   │   ├── CollaborativeEditor.tsx   # Monaco + MonacoBinding, model management, tab switching
│   │   ├── FileTree.tsx              # Y.Array("fileTree") observe, tree render, CRUD ops
│   │   ├── TabBar.tsx                # Open tabs state, overflow scroll, close handlers
│   │   ├── PresenceBar.tsx           # Awareness state display, avatars, color rings
│   │   ├── FileTreeContextMenu.tsx   # Radix/shadcn context menu for file ops
│   │   ├── RenameInput.tsx           # Inline rename field component
│   │   └── EditorCursorStyles.tsx    # Dynamically injected <style> for yRemoteSelectionHead-* CSS
│   └── ui/
│       └── (existing shadcn components)
└── lib/
    └── editor/
        ├── useYjsProvider.ts         # Hook: HocuspocusProvider lifecycle, token fetch, awareness setup
        ├── useFileTree.ts            # Hook: Y.Array("fileTree") observe → React state
        ├── useMonacoTabs.ts          # Hook: open tabs state, model create/destroy, view state cache
        └── colors.ts                 # Cursor color palette + clientId → color assignment

packages/shared/src/
└── yjs-utils.ts                      # getCurrentFileContent(ydoc, filePath) + export from index.ts
```

### Pattern 1: HocuspocusProvider Lifecycle in React

**What:** Create provider in `useEffect`, fetch WS token from `/api/auth/ws-token` first, pass token to provider, destroy on unmount.

**When to use:** Top-level `EditorShell` component that owns the Y.Doc for the session.

```typescript
// Source: https://tiptap.dev/docs/hocuspocus/provider/install
// apps/web/src/lib/editor/useYjsProvider.ts
import * as Y from 'yjs'
import { HocuspocusProvider } from '@hocuspocus/provider'
import { useEffect, useRef } from 'react'

export function useYjsProvider(projectId: string, userName: string, userColor: string, userImage?: string) {
  const ydocRef = useRef(new Y.Doc())
  const providerRef = useRef<HocuspocusProvider | null>(null)

  useEffect(() => {
    let provider: HocuspocusProvider | null = null

    async function init() {
      // Fetch short-lived WS token from Phase 5 endpoint
      const { token } = await fetch('/api/auth/ws-token').then(r => r.json())

      provider = new HocuspocusProvider({
        url: `ws://localhost:3001`,
        name: projectId,
        document: ydocRef.current,
        token,
        onAuthenticated: () => {
          // Set awareness after authentication succeeds
          provider!.setAwarenessField('user', {
            name: userName,
            color: userColor,
            image: userImage,
          })
        },
        onAuthenticationFailed: () => {
          console.error('[editor] WS auth failed')
        },
      })
      providerRef.current = provider
    }

    init()

    // PRES-03: clear awareness state on tab close (unload, not beforeunload)
    const handleUnload = () => {
      providerRef.current?.awareness?.setLocalState(null)
    }
    window.addEventListener('unload', handleUnload)

    return () => {
      window.removeEventListener('unload', handleUnload)
      provider?.awareness?.setLocalState(null)
      provider?.destroy()
      providerRef.current = null
    }
  }, [projectId, userName, userColor, userImage])

  return { ydoc: ydocRef.current, providerRef }
}
```

**Token refresh:** The WS token has a 5-minute TTL. Hocuspocus will close the connection when the token expires only if the server re-validates on reconnect. Current Phase 6 server validates on `onUpgrade` and `onAuthenticate`. Reconnects trigger a new `onAuthenticate` call. To support this, fetch a fresh token using HocuspocusProvider's `token` callback form:

```typescript
// Token as a function — called on every (re)connect
token: async () => {
  const { token } = await fetch('/api/auth/ws-token').then(r => r.json())
  return token
},
```

**Confidence:** HIGH — verified against Hocuspocus v3.4.4 docs and GitHub issue #755.

---

### Pattern 2: Monaco + MonacoBinding for Collaborative Editing

**What:** Single `<Editor>` instance from `@monaco-editor/react`. On mount (`onMount` prop), obtain the editor and monaco instances. For each open file, create a Monaco text model at a URI and bind a `Y.Text` to it via `MonacoBinding`.

**When to use:** `CollaborativeEditor.tsx` — the component that renders the Monaco editor.

```typescript
// Source: https://github.com/yjs/y-monaco README + https://docs.yjs.dev/ecosystem/editor-bindings/monaco
// apps/web/src/components/editor/CollaborativeEditor.tsx
'use client'
import Editor, { type Monaco } from '@monaco-editor/react'
import { MonacoBinding } from 'y-monaco'
import type { Awareness } from 'y-protocols/awareness'
import type * as Y from 'yjs'
import type * as MonacoType from 'monaco-editor'

interface Props {
  ydoc: Y.Doc
  awareness: Awareness
  activeFilePath: string | null
}

// Refs held outside render to avoid closure stale state
let editorRef: MonacoType.editor.IStandaloneCodeEditor | null = null
let monacoRef: Monaco | null = null
let activeBinding: MonacoBinding | null = null
// Map of filePath → ITextModel
const modelCache = new Map<string, MonacoType.editor.ITextModel>()
// Map of filePath → editor view state
const viewStateCache = new Map<string, MonacoType.editor.ICodeEditorViewState | null>()

function getOrCreateModel(monaco: Monaco, ydoc: Y.Doc, filePath: string): MonacoType.editor.ITextModel {
  const uri = monaco.Uri.parse(`file:///${filePath}`)
  let model = monaco.editor.getModel(uri)
  if (!model) {
    // Initialize model value from Y.Text current content
    const ytext = ydoc.getMap('files').get(filePath) as Y.Text | undefined
    const initialValue = ytext?.toString() ?? ''
    model = monaco.editor.createModel(initialValue, undefined, uri)
    modelCache.set(filePath, model)
  }
  return model
}

function switchToFile(ydoc: Y.Doc, awareness: Awareness, filePath: string) {
  if (!editorRef || !monacoRef) return

  // Save view state of current file before switching
  const currentUri = editorRef.getModel()?.uri.path.slice(1)
  if (currentUri) {
    viewStateCache.set(currentUri, editorRef.saveViewState())
  }

  // Destroy existing binding to unregister Y.Text listeners
  if (activeBinding) {
    activeBinding.destroy()
    activeBinding = null
  }

  // Ensure Y.Text entry exists in Y.Map("files")
  if (!ydoc.getMap('files').has(filePath)) {
    ydoc.transact(() => {
      ydoc.getMap('files').set(filePath, new (require('yjs').Text)())
    })
  }
  const ytext = ydoc.getMap('files').get(filePath) as Y.Text

  const model = getOrCreateModel(monacoRef, ydoc, filePath)
  editorRef.setModel(model)

  // Restore view state if cached
  const savedState = viewStateCache.get(filePath)
  if (savedState) editorRef.restoreViewState(savedState)

  // Create fresh binding
  activeBinding = new MonacoBinding(
    ytext,
    model,
    new Set([editorRef]),
    awareness
  )
}
```

**Critical notes:**
- Always call `activeBinding.destroy()` before `editor.setModel()` — skipping this leaves orphaned Y.Text event listeners and produces duplicate content on next keystroke.
- `@monaco-editor/react` must be loaded with `dynamic(..., { ssr: false })` in Next.js because Monaco accesses `window` and `document` during initialization.
- The `onMount` callback receives `(editor, monaco)` — store both in refs.

```typescript
// In the page or parent component — SSR safety
import dynamic from 'next/dynamic'
const CollaborativeEditor = dynamic(
  () => import('@/components/editor/CollaborativeEditor'),
  { ssr: false }
)
```

---

### Pattern 3: Cursor Color CSS Injection (PRES-01 / PRES-02)

**What:** `y-monaco` injects `.yRemoteSelection-${clientId}` (selection highlight) and `.yRemoteSelectionHead-${clientId}` (cursor line) CSS classes per remote user. Colors and name labels are NOT injected automatically — you must add CSS rules via JavaScript.

**When to use:** `EditorCursorStyles.tsx` — a component that renders a `<style>` tag updated whenever awareness changes.

```typescript
// Source: https://discuss.yjs.dev/t/unable-to-get-live-cursors-with-specified-colors-and-username-using-y-monaco/2485
// Source: https://github.com/yjs/y-monaco README
// apps/web/src/components/editor/EditorCursorStyles.tsx
'use client'
import { useEffect, useRef } from 'react'
import type { Awareness } from 'y-protocols/awareness'

interface AwarenessUser {
  name: string
  color: string
}

export function EditorCursorStyles({ awareness }: { awareness: Awareness }) {
  const styleRef = useRef<HTMLStyleElement | null>(null)

  useEffect(() => {
    if (!styleRef.current) {
      styleRef.current = document.createElement('style')
      document.head.appendChild(styleRef.current)
    }

    function updateStyles() {
      const rules: string[] = []
      awareness.getStates().forEach((state, clientId) => {
        if (clientId === awareness.clientID) return // skip self
        const user = state.user as AwarenessUser | undefined
        if (!user) return
        const color = user.color
        const name = CSS.escape(user.name)
        rules.push(`
          .yRemoteSelection-${clientId} {
            background-color: ${color}33;
          }
          .yRemoteSelectionHead-${clientId} {
            position: relative;
            border-left: 2px solid ${color};
            border-bottom: 2px solid ${color};
            height: 100%;
          }
          .yRemoteSelectionHead-${clientId}::after {
            content: "${name}";
            background-color: ${color};
            color: #fff;
            font-size: 11px;
            font-family: sans-serif;
            padding: 1px 4px;
            border-radius: 2px;
            position: absolute;
            top: -18px;
            left: -2px;
            white-space: nowrap;
            pointer-events: none;
          }
        `)
      })
      styleRef.current!.textContent = rules.join('\n')
    }

    awareness.on('change', updateStyles)
    updateStyles()

    return () => {
      awareness.off('change', updateStyles)
      styleRef.current?.remove()
      styleRef.current = null
    }
  }, [awareness])

  return null
}
```

**Confidence:** HIGH — CSS class names verified against y-monaco v0.1.6 README and community discussion.

---

### Pattern 4: Y.Array File Tree — CRUD Operations

**What:** File tree state lives in `Y.Array("fileTree")`. All CRUD is done via `ydoc.transact()`. React state is synced from the Y.Array via `observe`.

**When to use:** `useFileTree.ts` hook and `FileTree.tsx` component.

```typescript
// Source: https://docs.yjs.dev/api/shared-types/y.array
// apps/web/src/lib/editor/useFileTree.ts
import { useEffect, useState } from 'react'
import * as Y from 'yjs'
import { YDOC_KEYS, type FileNode } from '@itecify/shared'

export function useFileTree(ydoc: Y.Doc) {
  const yFileTree = ydoc.getArray<FileNode>(YDOC_KEYS.FILE_TREE)
  const [nodes, setNodes] = useState<FileNode[]>(() => yFileTree.toArray())

  useEffect(() => {
    const handler = () => setNodes(yFileTree.toArray())
    yFileTree.observe(handler)
    return () => yFileTree.unobserve(handler)
  }, [yFileTree])

  function addFile(name: string, parentId: string | null, type: FileNode['type'] = 'file') {
    const path = buildPath(name, parentId, yFileTree.toArray())
    const node: FileNode = {
      id: crypto.randomUUID(),
      name,
      type,
      parentId,
      path,
    }
    ydoc.transact(() => {
      yFileTree.push([node])
      if (type === 'file') {
        ydoc.getMap(YDOC_KEYS.FILES).set(path, new Y.Text())
      }
    })
  }

  function renameFile(id: string, newName: string) {
    ydoc.transact(() => {
      const index = yFileTree.toArray().findIndex(n => n.id === id)
      if (index === -1) return
      const node = yFileTree.get(index) as FileNode
      const oldPath = node.path
      const newPath = oldPath.replace(/[^/]+$/, newName)
      // Replace node at index (delete + insert)
      yFileTree.delete(index, 1)
      yFileTree.insert(index, [{ ...node, name: newName, path: newPath }])
      // Rename Y.Text entry in files map
      const filesMap = ydoc.getMap(YDOC_KEYS.FILES)
      const text = filesMap.get(oldPath) as Y.Text | undefined
      if (text) {
        filesMap.delete(oldPath)
        filesMap.set(newPath, text)
      }
    })
  }

  function deleteFile(id: string) {
    ydoc.transact(() => {
      const all = yFileTree.toArray()
      const index = all.findIndex(n => n.id === id)
      if (index === -1) return
      const node = all[index]
      yFileTree.delete(index, 1)
      // Remove Y.Text entry
      if (node.type === 'file') {
        ydoc.getMap(YDOC_KEYS.FILES).delete(node.path)
      }
    })
  }

  return { nodes, addFile, renameFile, deleteFile }
}
```

**Confidence:** HIGH — Y.Array API verified against official Yjs docs.

---

### Pattern 5: `getCurrentFileContent` Utility (INTG-01)

**What:** Pure function that reads current text from Y.Map("files") without any Monaco dependency. Dev 2 imports this from `@itecify/shared`.

```typescript
// packages/shared/src/yjs-utils.ts
import * as Y from 'yjs'
import { YDOC_KEYS } from './yjs-schema'

/**
 * Returns the current text content of an open file in the Y.Doc.
 * Returns null if the file is not present in the files map.
 * Safe to call from any context — no Monaco dependency.
 */
export function getCurrentFileContent(ydoc: Y.Doc, filePath: string): string | null {
  const filesMap = ydoc.getMap<Y.Text>(YDOC_KEYS.FILES)
  const ytext = filesMap.get(filePath)
  return ytext ? ytext.toString() : null
}
```

Add export to `packages/shared/src/index.ts`:
```typescript
export * from './yjs-utils'
```

**Note:** `yjs` must be added as a dependency in `packages/shared/package.json` since `Y.Doc` is now referenced in its type signature.

**Confidence:** HIGH — verified against Y.Text API docs.

---

### Anti-Patterns to Avoid

- **Never use `WebsocketProvider` from `y-websocket` with the Hocuspocus server.** The Hocuspocus server uses a proprietary auth protocol that `WebsocketProvider` does not support. Use `HocuspocusProvider` from `@hocuspocus/provider`.
- **Never create a new Monaco editor per file tab.** Each Monaco editor instance is heavyweight (~2MB). One editor, N models.
- **Never call `model.dispose()` when closing a tab while the file is still in the Y.Doc.** Only dispose the model if the file is deleted. Closing a tab should only remove it from the tab bar — the model stays alive for fast re-open.
- **Never append a new `<style>` element on each awareness update.** This leaks style nodes. Use a single `<style>` element with `textContent` replacement.
- **Never use `beforeunload` for awareness cleanup.** The `unload` event is correct for presence cleanup (confirmed in y-websocket issue #119).

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Monaco ↔ Y.Text synchronization | Custom `onDidChangeModelContent` + Y.Text transaction | `MonacoBinding` from `y-monaco` | CRDT position mapping under concurrent edits is extremely complex — y-monaco handles cursor offset translation across remote inserts/deletes |
| User presence awareness over WebSocket | Custom WebSocket message layer | `HocuspocusProvider.awareness` (y-protocols) | Awareness has its own CRDT-like protocol with automatic peer removal on disconnect |
| Monaco SSR/worker config in Next.js | Custom webpack loader config, `MonacoEnvironment` | `@monaco-editor/react` | The wrapper handles workers via CDN or local bundling without webpack config changes |
| Toast notifications | Custom notification state machine | `sonner` | Zero-dependency, shadcn's official choice, dark mode built-in |
| CSS.escape polyfill | Hand-rolled character escape | Native `CSS.escape()` | Available in all modern browsers; no polyfill needed |

**Key insight:** The Y.js ecosystem (y-monaco, y-protocols, y-websocket) exists precisely because building correct CRDT-aware editor bindings is much harder than it looks — concurrent inserts change character offsets in ways that break naive cursor tracking.

---

## Common Pitfalls

### Pitfall 1: MonacoBinding Destroy Race on Rapid Tab Switch

**What goes wrong:** If the user switches tabs faster than a microtask frame, a second `switchToFile` call begins before the first `activeBinding.destroy()` completes (particularly during React re-render batching), resulting in two `MonacoBinding` instances attached to the same model. Both listen to Y.Text events and produce duplicate edits.

**Why it happens:** `MonacoBinding` constructor registers sync handlers synchronously but also subscribes to `awareness` changes asynchronously. If `.destroy()` is called and a new binding is created in the same tick, the old awareness listener may fire once more.

**How to avoid:** Use a `switching` ref flag:
```typescript
const switchingRef = useRef(false)
async function switchToFile(path: string) {
  if (switchingRef.current) return
  switchingRef.current = true
  // ... destroy old binding, setModel, create new binding
  switchingRef.current = false
}
```

**Warning signs:** Keystrokes produce doubled characters for other users; or `MonacoBinding` constructor called while editor model already has a binding (no error thrown — silent corruption).

---

### Pitfall 2: Y.Text Not Initialized Before MonacoBinding

**What goes wrong:** Opening a file whose path does not yet have a `Y.Text` entry in `Y.Map("files")` results in `undefined` being passed to `MonacoBinding`, throwing a silent error and producing an unsynced local model.

**Why it happens:** `Y.Map.get()` returns `undefined` for keys that haven't been set. Hocuspocus seeds the doc on first room load (Phase 6), but only creates the Map structure — individual file entries are not pre-seeded.

**How to avoid:** Always ensure the `Y.Text` entry exists before creating `MonacoBinding`. Use `ydoc.transact()` to create it if missing (see Pattern 4 `switchToFile`).

**Warning signs:** New files work for the creating user but appear blank and unsynced for peers.

---

### Pitfall 3: `@monaco-editor/react` Loaded Without `ssr: false`

**What goes wrong:** Next.js App Router server-renders the component tree. Monaco accesses `window`, `document`, and `navigator` at import time, causing a `ReferenceError: window is not defined` build error or hydration mismatch.

**Why it happens:** Even with `'use client'`, if the file is imported statically in a server component parent, Next.js will attempt to evaluate its module graph server-side.

**How to avoid:** Always wrap the editor in `next/dynamic` with `{ ssr: false }` at the import point:
```typescript
const CollaborativeEditor = dynamic(
  () => import('@/components/editor/CollaborativeEditor'),
  { ssr: false, loading: () => <EditorSkeleton /> }
)
```

**Warning signs:** Build fails with `ReferenceError` or `TypeError` referencing browser globals; or hydration warnings in the console.

---

### Pitfall 4: Awareness State Not Cleared on Disconnect

**What goes wrong:** When a user closes the tab, their cursor remains visible to other users indefinitely. The Hocuspocus server removes the awareness state after a disconnect timeout (typically ~30s), but during that window peers see ghost cursors.

**Why it happens:** The browser fires `beforeunload` before the WebSocket close handshake, giving the disconnect mechanism a race window. Using `unload` instead allows the provider's cleanup to complete.

**How to avoid:**
1. Add `window.addEventListener('unload', () => provider.awareness?.setLocalState(null))` — fires after user has committed to leaving.
2. Also call `provider.awareness?.setLocalState(null)` in the `useEffect` cleanup function (for component unmounts within the SPA).

**Warning signs:** Remote users see cursors for disconnected peers lasting longer than ~5 seconds.

---

### Pitfall 5: HocuspocusProvider Token Expiry on Long Sessions

**What goes wrong:** The WS token has a 5-minute TTL. After expiry, Hocuspocus's `onAuthenticate` will reject the token on the next reconnect, returning close code 4401. The user's session appears frozen.

**Why it happens:** The initial token is minted at provider construction time. If the connection drops and reconnects after 5 minutes, the provider re-sends the original (expired) token.

**How to avoid:** Pass `token` as a **function** to `HocuspocusProvider`, not a static string. The provider will call the function on every (re)connect, fetching a fresh token:
```typescript
new HocuspocusProvider({
  token: async () => {
    const res = await fetch('/api/auth/ws-token')
    const { token } = await res.json()
    return token
  },
  // ...
})
```

**Warning signs:** After a network interruption, the user cannot type and the console shows close code 4401.

---

## Code Examples

### Dynamic Import of Monaco in Next.js App Router

```typescript
// Source: https://nextjs.org/docs/app/guides/lazy-loading + @monaco-editor/react README
// apps/web/src/app/editor/[id]/page.tsx (server component shell)
import { Suspense } from 'react'
import dynamic from 'next/dynamic'

const EditorShell = dynamic(
  () => import('@/components/editor/EditorShell'),
  { ssr: false }
)

export default async function EditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return (
    <Suspense fallback={<div className="flex h-screen items-center justify-center">Loading editor…</div>}>
      <EditorShell projectId={id} />
    </Suspense>
  )
}
```

---

### HocuspocusProvider with Token Function

```typescript
// Source: https://tiptap.dev/docs/hocuspocus/provider/install
import * as Y from 'yjs'
import { HocuspocusProvider } from '@hocuspocus/provider'

const ydoc = new Y.Doc()
const provider = new HocuspocusProvider({
  url: 'ws://localhost:3001',
  name: 'project-abc123',  // room = project ID
  document: ydoc,
  token: async () => {
    const res = await fetch('/api/auth/ws-token')
    const { token } = await res.json()
    return token
  },
})
```

---

### Awareness Set / Listen

```typescript
// Source: https://tiptap.dev/docs/hocuspocus/guides/awareness
provider.setAwarenessField('user', {
  name: session.user.name,
  color: assignedColor,  // from fixed palette by join order
  image: session.user.image,
})

provider.on('awarenessUpdate', ({ states }) => {
  // states: Map<clientId, { user: { name, color, image } }>
  setConnectedUsers(Array.from(states.values()).map(s => s.user))
})
```

---

### Y.Array Observe Pattern

```typescript
// Source: https://docs.yjs.dev/api/shared-types/y.array
const yFileTree = ydoc.getArray<FileNode>('fileTree')

yFileTree.observe((event) => {
  // event.delta — array of { insert, delete, retain } ops
  // Rebuild React state from source of truth:
  setNodes(yFileTree.toArray())
})
```

---

### getCurrentFileContent Utility

```typescript
// Source: Yjs Y.Text API — https://docs.yjs.dev/api/shared-types/y.text
// packages/shared/src/yjs-utils.ts
import * as Y from 'yjs'
import { YDOC_KEYS } from './yjs-schema'

export function getCurrentFileContent(ydoc: Y.Doc, filePath: string): string | null {
  const filesMap = ydoc.getMap<Y.Text>(YDOC_KEYS.FILES)
  const ytext = filesMap.get(filePath)
  return ytext ? ytext.toString() : null
}
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `WebsocketProvider` from y-websocket | `HocuspocusProvider` from `@hocuspocus/provider` | Hocuspocus v1 stable (2024) | Must use `@hocuspocus/provider` for Hocuspocus servers — not interchangeable |
| `beforeunload` for awareness cleanup | `unload` event | y-websocket issue #119 (2022) | `unload` is the correct event; `beforeunload` creates a race window |
| shadcn `<Toast>` component | `sonner` | shadcn deprecated built-in Toast (2024) | Sonner is the official shadcn toast solution |
| Multiple Monaco editor instances for tabs | Single editor + `editor.setModel()` per tab | Monaco Editor multi-model API (stable) | Critical for performance — each Monaco instance is ~2MB |
| Awareness `setLocalStateField` after reconnect fails | Keep awareness state across disconnect (y-websocket 1.3.8) | Fixed in y-websocket 1.3.8 | `HocuspocusProvider` maintains local state across reconnects correctly |

**Deprecated/outdated:**
- `new Y.Text()` created outside a transaction: always create Y types inside `ydoc.transact()` when used in a shared map to avoid conflicting creation events across peers.
- `@next/dynamic` in pages router: Phase 7 uses App Router — use `next/dynamic` from the root `next/dynamic` path.

---

## Open Questions

1. **`@hocuspocus/provider` v4 release candidate**
   - What we know: npm shows `next: '4.0.0-rc.0'` — a major RC exists
   - What's unclear: Breaking changes vs 3.4.4; whether auth API changes
   - Recommendation: Pin to stable 3.4.4 for this phase; do not use the RC

2. **Monaco + Turbopack compatibility**
   - What we know: Next.js 16.2.1 is installed; open GitHub issue #72613 tracks Turbopack + Monaco dynamic import compatibility
   - What's unclear: Whether `next dev` in this project uses Turbopack by default
   - Recommendation: If Monaco fails to load in dev, add `--no-turbopack` to the dev script, or configure `experimental.turbo` exclusions in `next.config.ts`

3. **Y.Text typing in `Y.Map<Y.Text>` via TypeScript**
   - What we know: `ydoc.getMap(YDOC_KEYS.FILES)` returns `Y.Map<unknown>` by default
   - What's unclear: Whether `ydoc.getMap<Y.Text>(YDOC_KEYS.FILES).get(path)` provides correct type inference
   - Recommendation: Cast as `Y.Text` after null-check; wrap in a typed helper function

---

## Sources

### Primary (HIGH confidence)
- `@hocuspocus/provider` npm registry (verified 2026-03-29): version 3.4.4
- `y-monaco` npm registry (verified 2026-03-29): version 0.1.6
- `@monaco-editor/react` npm registry (verified 2026-03-29): version 4.7.0
- `yjs` npm registry (verified 2026-03-29): version 13.6.30
- https://tiptap.dev/docs/hocuspocus/guides/awareness — `setAwarenessField` API
- https://tiptap.dev/docs/hocuspocus/provider/install — HocuspocusProvider constructor
- https://docs.yjs.dev/api/shared-types/y.array — Y.Array insert/delete/observe API
- https://github.com/yjs/y-websocket/issues/119 — `unload` vs `beforeunload` for awareness cleanup (confirmed fix)
- https://github.com/yjs/y-protocols/issues/7 — `setLocalStateField` after reconnect fix in y-websocket 1.3.8
- Project files: `apps/server/src/hocuspocus.ts`, `packages/shared/src/yjs-schema.ts`, `apps/web/src/app/api/auth/ws-token/route.ts`

### Secondary (MEDIUM confidence)
- https://discuss.yjs.dev/t/unable-to-get-live-cursors-with-specified-colors-and-username-using-y-monaco/2485 — CSS class names for yRemoteSelectionHead-${clientId} (verified against y-monaco README)
- https://github.com/suren-atoyan/monaco-react/issues/148 — multi-file tab pattern with `setModel` (consistent with official Monaco multi-model API docs)
- https://liveblocks.io/docs/guides/how-to-create-a-collaborative-code-editor-with-monaco-yjs-nextjs-and-liveblocks — cleanup pattern for MonacoBinding destroy in useEffect
- https://ui.shadcn.com/docs/components/radix/sonner — Sonner as official shadcn toast replacement

### Tertiary (LOW confidence)
- GitHub issue #72613 vercel/next.js — Turbopack + Monaco dynamic import compatibility (open issue, resolution unknown)

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all package versions verified against npm registry 2026-03-29
- Architecture: HIGH — patterns verified against official Hocuspocus, Yjs, and Monaco docs
- Pitfalls: HIGH — each pitfall sourced from official issue trackers or documented behavior

**Research date:** 2026-03-29
**Valid until:** 2026-04-29 (stable libraries; y-monaco hasn't published since July 2024 — low volatility)
