# Phase 13: Frontend Terminal Components - Research

**Researched:** 2026-03-29
**Domain:** xterm.js v6, socket.io-client v4, Next.js 16 SSR safety, React ResizeObserver
**Confidence:** HIGH

## Summary

Phase 13 builds two self-contained React client components: `TerminalPanel` (xterm.js v6 terminal connected to the container's bash session) and `RunButton` (language-aware file runner). The socket connection lifecycle is owned by the editor shell — both components receive the typed `Socket` instance as a prop.

The primary technical challenge is SSR safety in Next.js 16. `@xterm/xterm` and `socket.io-client` both access browser globals (`window`, `document`) that do not exist during server-side rendering. The correct pattern is `'use client'` on both components plus `dynamic(() => import(...), { ssr: false })` at the page level for `TerminalPanel`. The xterm.js instance must be created inside `useEffect`, not at module scope.

The second key challenge is keeping the xterm.js instance alive across show/hide cycles (TERM-04). CSS `display: none` / `display: block` keeps the DOM node intact; calling `fitAddon.fit()` on transition to visible corrects dimensions. A `ResizeObserver` on the container div drives `fitAddon.fit()` and `terminal:resize` emission for TERM-04/TERM-05.

**Primary recommendation:** Install `@xterm/xterm@6.0.0`, `@xterm/addon-fit@0.11.0`, `@xterm/addon-web-links@0.12.0`, and `socket.io-client@4.8.3` into `apps/web`. Build `TerminalPanel` and `RunButton` as `'use client'` components following the patterns documented below.

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-01:** Socket.io connection to port 3002 is created on editor mount and torn down on editor unmount. No global singleton, no React context provider for now — co-located with the editor view.
- **D-02:** Both `TerminalPanel` and `RunButton` receive the `socket` instance as a prop. No direct `io()` calls inside the terminal or run button components.
- **D-03:** Component: `TerminalPanel` — accepts `projectId: string` and `socket: Socket<ServerToClientEvents, ClientToServerEvents>` as props.
- **D-04:** xterm.js addons: `FitAddon` (resize + fit) and `WebLinksAddon`. No others needed for TERM-01–05.
- **D-05:** VS Dark theme applied via xterm.js `theme` option (color object matching VS Code Dark+ palette). Locked.
- **D-06:** The xterm.js `Terminal` instance is created once and attached to a stable DOM ref. It is **never disposed** during show/hide cycles.
- **D-07:** Show/hide via CSS `display: none` / `display: block`. xterm instance stays mounted. `fitAddon.fit()` called after transition to visible.
- **D-08:** Component: `RunButton` — accepts `projectId: string`, `activeFile: { name: string; content: string }`, and `socket: Socket<ServerToClientEvents, ClientToServerEvents>` as props.
- **D-09:** Language detection: `.ts` / `.tsx` / `.mjs` / `.js` → `tsx` runner (language: `'node'`); `.py` → `python3` (language: `'python'`). Unrecognized extensions disable button.
- **D-10:** Run button disabled while `sandbox:status` is `'creating'` or `'running'`; re-enabled on `'idle'`, `'stopped'`, or `'error'`.
- **D-11:** `sandbox:run` payload: `{ projectId, files: { [activeFile.name]: activeFile.content }, entrypoint: activeFile.name, language }`.
- **D-12:** Both components are `'use client'`. `TerminalPanel` uses `dynamic(..., { ssr: false })` at the page level.
- **D-13:** `ResizeObserver` on terminal container triggers `fitAddon.fit()` and emits `terminal:resize` with updated `cols` / `rows`.

### Claude's Discretion

- Status bar content (text/icons showing sandbox state) — minimal, New York/Zinc shadcn/ui style.
- Error display — write error text directly to xterm using `terminal.write()` with red ANSI escape.
- Terminal initial greeting / placeholder text — keep minimal.

### Deferred Ideas (OUT OF SCOPE)

- Global socket context / provider pattern.
- Multi-file sync on Run.
- Visual terminal placement, split-pane resizing, show/hide toggle affordance (Dev 1).
- Dev 3 AI event socket wiring.

</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| TERM-01 | Editor view includes an xterm.js terminal panel connected to the active Docker container | `@xterm/xterm` v6 Terminal API, `useEffect` init pattern, `open()` on DOM ref |
| TERM-02 | Terminal input (keystrokes) sent via `terminal:input` Socket.io event | `terminal.onData(data => socket.emit('terminal:input', data))` pattern |
| TERM-03 | Terminal output received via `terminal:output` and rendered in xterm.js | `socket.on('terminal:output', data => terminal.write(data))` pattern |
| TERM-04 | Terminal panel can be shown/hidden without destroying the xterm.js instance | CSS `display` toggle + `fitAddon.fit()` after show; ResizeObserver for continuous resize |
| TERM-05 | Run button detects language from extension; syncs file via `sandbox:run`; disabled during execution | Extension-to-runner map, `sandbox:status` listener for disabled state |

</phase_requirements>

---

## Project Constraints (from CLAUDE.md)

| Directive | Implication for Phase 13 |
|-----------|--------------------------|
| Port 3002 is Express + Socket.io only | `io('http://localhost:3002')` — never port 3001 |
| Port 3001 is Hocuspocus-only (Y.js binary) | Do not connect xterm to 3001 |
| TypeScript strict mode, ES2022 target | No `any` casts; use `@itecify/shared` types for socket events |
| `@itecify/shared` for all shared types | Import `ClientToServerEvents`, `ServerToClientEvents`, `SandboxStatus` from `@itecify/shared` |
| `apps/web/AGENTS.md` (= AGENTS.md): read `node_modules/next/dist/docs/` before writing Next.js code | Dynamic import with `ssr: false` must be used in a Client Component; verified against Next.js 16 docs |
| Node 22 LTS | N/A for frontend packages |
| `apps/web/package.json` — no xterm or socket.io-client yet | Both must be installed as part of this phase |

---

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@xterm/xterm` | 6.0.0 | Browser terminal emulator | Official scoped package (old `xterm` deprecated); v6 is current stable |
| `@xterm/addon-fit` | 0.11.0 | Resize terminal to fill container | Required for TERM-04; companion to v6 |
| `@xterm/addon-web-links` | 0.12.0 | Clickable hyperlinks in terminal output | Locked in D-04 |
| `socket.io-client` | 4.8.3 | Typed Socket.io client for port 3002 | Already in server; same version ecosystem |

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `lucide-react` | already in web | Icons for Run button, status indicator | Already installed |
| `shadcn/ui Button` | already in web | Run button chrome | Already installed at `components/ui/button.tsx` |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `@xterm/xterm` (direct) | `react-xtermjs` wrapper | Wrapper adds abstraction but hides `Terminal` ref needed for `fitAddon`; direct usage gives full control |
| `ResizeObserver` (manual) | `use-resize-observer` npm | Adds a dependency for something with 3 lines of native code |

**Installation (into `apps/web`):**
```bash
cd apps/web && npm install @xterm/xterm@6.0.0 @xterm/addon-fit@0.11.0 @xterm/addon-web-links@0.12.0 socket.io-client@4.8.3
```

**Version verification (confirmed 2026-03-29):**
- `@xterm/xterm`: 6.0.0 (latest stable; beta 6.1.0-beta.195 exists but not production-ready)
- `@xterm/addon-fit`: 0.11.0 (latest)
- `@xterm/addon-web-links`: 0.12.0 (latest)
- `socket.io-client`: 4.8.3 (latest stable)

---

## Architecture Patterns

### Recommended File Structure

```
apps/web/src/
├── app/
│   └── editor/
│       └── [id]/
│           └── page.tsx           # Server component — awaits params, renders EditorShell
├── components/
│   └── editor/
│       ├── EditorShell.tsx        # 'use client' — owns socket, renders TerminalPanel + RunButton
│       ├── TerminalPanel.tsx      # 'use client' — xterm.js instance
│       ├── RunButton.tsx          # 'use client' — language detection + sandbox:run
│       └── StatusBar.tsx          # 'use client' — sandbox status display (Claude's discretion)
└── hooks/
    └── useSandboxSocket.ts        # optional: extract socket lifecycle if editor shell grows complex
```

### Pattern 1: SSR-Safe xterm.js Initialization

**What:** xterm.js accesses `document` and `window` on import. Must be kept out of the server bundle entirely.

**When to use:** Any component importing from `@xterm/xterm`.

**Two-layer defense:**

Layer 1 — `EditorShell` (or `page.tsx` dynamic wrapper) uses `next/dynamic` with `ssr: false`:
```typescript
// Source: Next.js 16 docs — node_modules/next/dist/docs/01-app/02-guides/lazy-loading.md
// ssr: false must be called inside a Client Component
'use client'
import dynamic from 'next/dynamic'

const TerminalPanel = dynamic(() => import('./TerminalPanel'), { ssr: false })
```

Layer 2 — `TerminalPanel` creates the `Terminal` instance inside `useEffect` (not at module scope):
```typescript
'use client'
import { useEffect, useRef } from 'react'

export function TerminalPanel({ projectId, socket }: TerminalPanelProps) {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    // Safe: this only runs in browser
    const { Terminal } = await import('@xterm/xterm') // or static import is fine since dynamic wrapper guards SSR
    const term = new Terminal({ ... })
    term.open(containerRef.current!)
    // ...
    return () => {
      term.dispose()
    }
  }, [])

  return <div ref={containerRef} className="h-full w-full" />
}
```

**Note:** Because `TerminalPanel` itself is `'use client'` AND loaded via `dynamic(..., { ssr: false })`, static imports of `@xterm/xterm` at the top of the file are safe — the module is never bundled for server execution.

**CSS must be imported** inside the `'use client'` component (not in a Server Component):
```typescript
import '@xterm/xterm/css/xterm.css'
```

### Pattern 2: xterm.js Addon Loading Order

**What:** Addons must be loaded (via `terminal.loadAddon()`) BEFORE `terminal.open()`.

**Example:**
```typescript
// Source: https://xtermjs.org/docs/guides/using-addons/
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import { WebLinksAddon } from '@xterm/addon-web-links'

const terminal = new Terminal({ theme: vsDarkTheme, cursorBlink: true, fontFamily: 'Geist Mono, monospace' })
const fitAddon = new FitAddon()
const webLinksAddon = new WebLinksAddon()

terminal.loadAddon(fitAddon)
terminal.loadAddon(webLinksAddon)
terminal.open(containerRef.current!)  // attach to DOM AFTER loadAddon
fitAddon.fit()                         // fit AFTER open
```

### Pattern 3: Show/Hide Without Disposal (TERM-04)

**What:** Toggle `display` via CSS. xterm DOM node stays mounted. Call `fitAddon.fit()` after making visible.

```typescript
// Parent controls visibility:
<div style={{ display: isVisible ? 'block' : 'none' }}>
  <TerminalPanel ... />
</div>

// In TerminalPanel: a useEffect that fires when display transitions to visible
// Use ResizeObserver — it fires when the element becomes visible and gains dimensions
useEffect(() => {
  if (!containerRef.current) return
  const ro = new ResizeObserver(() => {
    if (containerRef.current && containerRef.current.offsetWidth > 0) {
      fitAddon.fit()
      socket.emit('terminal:resize', terminal.cols, terminal.rows)
    }
  })
  ro.observe(containerRef.current)
  return () => ro.disconnect()
}, [fitAddon, terminal, socket])
```

**Why ResizeObserver covers both resize (TERM-04) and window resize (TERM-05):** The observer fires on any dimension change — browser window resize, panel show, or container resize.

### Pattern 4: Bidirectional Terminal I/O (TERM-02 / TERM-03)

```typescript
// TERM-02: user keystrokes → server
const onData = terminal.onData((data) => {
  socket.emit('terminal:input', data)
})

// TERM-03: server output → terminal
const handleOutput = (data: string) => terminal.write(data)
socket.on('terminal:output', handleOutput)

// Cleanup:
return () => {
  onData.dispose()
  socket.off('terminal:output', handleOutput)
}
```

**Key:** `terminal.onData` returns an `IDisposable` — call `.dispose()` in the effect cleanup. Do NOT use `terminal.off()` (removed in v6).

### Pattern 5: Socket Lifecycle in Editor Shell (D-01 / D-02)

```typescript
'use client'
import { useEffect, useRef } from 'react'
import { io, Socket } from 'socket.io-client'
import type { ServerToClientEvents, ClientToServerEvents } from '@itecify/shared'

export function EditorShell({ projectId }: { projectId: string }) {
  const socketRef = useRef<Socket<ServerToClientEvents, ClientToServerEvents> | null>(null)

  useEffect(() => {
    const socket = io('http://localhost:3002') as Socket<ServerToClientEvents, ClientToServerEvents>
    socketRef.current = socket

    return () => {
      socket.disconnect()
      socketRef.current = null
    }
  }, [])

  // Pass socketRef.current to children once connected
  // ...
}
```

**Important:** Initialize `isConnected` state with `false` (not `socket.connected`) to prevent hydration mismatch. Pass socket to children after connection event.

### Pattern 6: Language Detection (TERM-05 / D-09)

```typescript
type Language = 'node' | 'python'

function detectLanguage(filename: string): Language | null {
  const ext = filename.split('.').pop()?.toLowerCase()
  if (ext === 'ts' || ext === 'tsx' || ext === 'js' || ext === 'mjs') return 'node'
  if (ext === 'py') return 'python'
  return null
}
```

**Run button disabled condition:**
```typescript
const language = detectLanguage(activeFile.name)
const isDisabled = !language || sandboxStatus === 'creating' || sandboxStatus === 'running'
```

### Pattern 7: VS Dark Theme Color Object (D-05)

```typescript
// VS Code Dark+ terminal color palette — matches the success criterion
const VS_DARK_THEME = {
  background: '#1e1e1e',
  foreground: '#d4d4d4',
  cursor: '#aeafad',
  cursorAccent: '#1e1e1e',
  selectionBackground: '#264f78',
  black: '#1e1e1e',
  red: '#f44747',
  green: '#608b4e',
  yellow: '#dcdcaa',
  blue: '#569cd6',
  magenta: '#c678dd',
  cyan: '#4ec9b0',
  white: '#d4d4d4',
  brightBlack: '#808080',
  brightRed: '#f44747',
  brightGreen: '#b5cea8',
  brightYellow: '#d7ba7d',
  brightBlue: '#9cdcfe',
  brightMagenta: '#c678dd',
  brightCyan: '#4ec9b0',
  brightWhite: '#ffffff',
}
```

### Pattern 8: sandbox:error Display (Claude's Discretion)

```typescript
// Write error to terminal with red ANSI escape (decided by Claude per CONTEXT.md)
socket.on('sandbox:error', (_projectId: string, message: string) => {
  terminal.write(`\r\n\x1b[31mError: ${message}\x1b[0m\r\n`)
})
```

### Anti-Patterns to Avoid

- **Instantiating Terminal at module scope:** `const terminal = new Terminal()` at the top of a `.tsx` file will crash Next.js SSR. Always create inside `useEffect`.
- **Calling `fitAddon.fit()` before `terminal.open()`:** FitAddon measures DOM; calling before open returns 0x0 dimensions and garbles the terminal.
- **Using `terminal.off()` for event cleanup:** The `onData()` and `on*()` APIs return `IDisposable`; call `.dispose()` on the returned object. `off()` was removed in xterm.js v5+.
- **Importing `socket.io-client` at module scope in a Server Component:** Will throw `window is not defined` during build.
- **Calling `io()` inside `TerminalPanel` or `RunButton`:** Violates D-02. Socket is a prop only.
- **Creating new `Terminal` on every re-render:** Must use `useRef` to store the instance; create only once.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Terminal resize-to-fit | Custom column/row calculation | `@xterm/addon-fit` `fitAddon.fit()` | FitAddon measures computed pixel size, font metrics, and line height — manual math will be off by fractions |
| Clickable URLs in output | Custom regex URL detection | `@xterm/addon-web-links` | Handles edge cases: trailing punctuation, IPv6, paths with query strings |
| ANSI color parsing | Custom escape sequence parser | xterm.js handles natively | Full VT100/VT220 emulation — hundreds of sequences |
| Terminal character encoding | Manual UTF-8 handling | xterm.js handles natively | Surrogate pairs, wide characters (CJK), combining characters |

**Key insight:** xterm.js is a full VT emulator. The only custom code needed is the React lifecycle wrapper, event wiring, and theming.

---

## Common Pitfalls

### Pitfall 1: `window is not defined` during Next.js SSR build

**What goes wrong:** Build fails with `ReferenceError: window is not defined`. The Next.js build log shows the error originating from the `@xterm/xterm` or `socket.io-client` bundle.

**Why it happens:** Static imports at the top of a file are evaluated at build time for the server bundle, even in `'use client'` components, unless `dynamic(..., { ssr: false })` is used.

**How to avoid:** Load `TerminalPanel` via `dynamic(() => import('./TerminalPanel'), { ssr: false })` from the parent. The `dynamic()` call must itself be inside a `'use client'` component (Next.js 16 enforces this; it cannot be in a Server Component).

**Warning signs:** Success criterion 1 explicitly checks for no SSR crash. Test with `npm run build` in `apps/web`.

### Pitfall 2: `fitAddon.fit()` returns incorrect dimensions after show

**What goes wrong:** Terminal appears clipped — text runs off the right edge or bottom. Columns/rows are wrong.

**Why it happens:** `fitAddon.fit()` was called while the container was hidden (`display: none`), so `offsetWidth`/`offsetHeight` were 0 and xterm sized to 0 columns. The `ResizeObserver` callback fires with `contentRect.width === 0` when hidden.

**How to avoid:** In the `ResizeObserver` callback, guard with `if (containerRef.current.offsetWidth > 0)` before calling `fitAddon.fit()`. This prevents a 0-dimension fit when the panel is hidden.

**Warning signs:** Terminal text wraps incorrectly or `terminal.cols` is 80 (the default) after the container renders at a different width.

### Pitfall 3: Duplicate socket event listeners accumulating

**What goes wrong:** Each re-render of the parent or re-mount of `TerminalPanel` registers a new `terminal:output` listener without removing the old one. Terminal output appears 2×, 4×, 8× the correct count.

**Why it happens:** `socket.on('terminal:output', handler)` is called in `useEffect` without a cleanup that calls `socket.off('terminal:output', handler)`.

**How to avoid:** Always return a cleanup function from the `useEffect` that calls `socket.off(event, handler)` with the exact same handler reference. Store handler as a named variable, not an inline arrow function.

### Pitfall 4: React StrictMode double-invocation disposing the terminal prematurely

**What goes wrong:** In development mode with React 18/19 StrictMode, `useEffect` runs twice (mount → unmount → mount). The cleanup from the first run calls `terminal.dispose()`. The second run finds a disposed terminal and fails silently or throws.

**Why it happens:** StrictMode intentionally double-invokes effects to surface cleanup bugs.

**How to avoid:** Store the terminal in a `useRef`. In the cleanup, call `terminal.dispose()` AND set `terminalRef.current = null`. In the setup, guard with `if (terminalRef.current) return` (for React 19 strict mode compatibility: check ref is null before creating). Alternatively, do not call `terminal.dispose()` in cleanup at all (per D-06: instance is never disposed during show/hide). Only dispose on final unmount — use a separate "isUnmounted" ref flag.

### Pitfall 5: `sandbox:status` listener not scoped to projectId

**What goes wrong:** In a multi-tab scenario, a status event for a different project changes the Run button state.

**Why it happens:** `socket.on('sandbox:status', (projectId, status) => setStatus(status))` does not filter by `projectId`.

**How to avoid:** Always filter: `socket.on('sandbox:status', (id, status) => { if (id === projectId) setStatus(status) })`.

### Pitfall 6: xterm.js CSS not imported — terminal renders as invisible/unstyled

**What goes wrong:** Terminal container mounts but text is invisible or layout is broken.

**Why it happens:** `@xterm/xterm` requires `@xterm/xterm/css/xterm.css` to be imported. Without it, the canvas/DOM renderer elements have no sizing rules.

**How to avoid:** Add `import '@xterm/xterm/css/xterm.css'` inside the `TerminalPanel.tsx` file (a `'use client'` component). Next.js handles CSS imports from client components correctly.

---

## Code Examples

### Full TerminalPanel skeleton (verified patterns)

```typescript
// Source: xtermjs.org/docs/guides/using-addons/ + xterm ITheme API + Next.js lazy-loading.md
'use client'
import { useEffect, useRef } from 'react'
import type { Socket } from 'socket.io-client'
import type { ServerToClientEvents, ClientToServerEvents, SandboxStatus } from '@itecify/shared'
import '@xterm/xterm/css/xterm.css'

interface TerminalPanelProps {
  projectId: string
  socket: Socket<ServerToClientEvents, ClientToServerEvents>
}

export function TerminalPanel({ projectId, socket }: TerminalPanelProps) {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!containerRef.current) return

    // Lazy import avoids top-level SSR evaluation (belt-and-suspenders with ssr:false)
    let disposed = false

    async function init() {
      const { Terminal } = await import('@xterm/xterm')
      const { FitAddon } = await import('@xterm/addon-fit')
      const { WebLinksAddon } = await import('@xterm/addon-web-links')

      if (disposed || !containerRef.current) return

      const terminal = new Terminal({
        theme: VS_DARK_THEME,
        cursorBlink: true,
        fontFamily: '"Geist Mono", "Fira Code", monospace',
        fontSize: 13,
      })
      const fitAddon = new FitAddon()
      terminal.loadAddon(fitAddon)
      terminal.loadAddon(new WebLinksAddon())
      terminal.open(containerRef.current)
      fitAddon.fit()

      terminal.writeln('iTECify sandbox ready.')

      // TERM-02: input → server
      const inputDisposable = terminal.onData((data) => {
        socket.emit('terminal:input', data)
      })

      // TERM-03: output → terminal
      const handleOutput = (data: string) => terminal.write(data)
      socket.on('terminal:output', handleOutput)

      // Error display (Claude's discretion)
      const handleError = (_id: string, message: string) => {
        terminal.write(`\r\n\x1b[31mError: ${message}\x1b[0m\r\n`)
      }
      socket.on('sandbox:error', handleError)

      // TERM-04 / TERM-05: resize
      const ro = new ResizeObserver(() => {
        if (!containerRef.current || containerRef.current.offsetWidth === 0) return
        fitAddon.fit()
        socket.emit('terminal:resize', terminal.cols, terminal.rows)
      })
      ro.observe(containerRef.current)

      // Cleanup
      return () => {
        inputDisposable.dispose()
        socket.off('terminal:output', handleOutput)
        socket.off('sandbox:error', handleError)
        ro.disconnect()
        terminal.dispose()
      }
    }

    let cleanup: (() => void) | undefined
    init().then((fn) => { cleanup = fn })

    return () => {
      disposed = true
      cleanup?.()
    }
  }, [socket, projectId])

  return <div ref={containerRef} className="h-full w-full" />
}
```

### Full RunButton skeleton

```typescript
// Source: socket-events.ts contract + D-08 through D-11
'use client'
import { useEffect, useState } from 'react'
import type { Socket } from 'socket.io-client'
import type { ServerToClientEvents, ClientToServerEvents, SandboxStatus } from '@itecify/shared'
import { Button } from '@/components/ui/button'

interface RunButtonProps {
  projectId: string
  activeFile: { name: string; content: string }
  socket: Socket<ServerToClientEvents, ClientToServerEvents>
}

type Language = 'node' | 'python'

function detectLanguage(filename: string): Language | null {
  const ext = filename.split('.').pop()?.toLowerCase()
  if (ext === 'ts' || ext === 'tsx' || ext === 'js' || ext === 'mjs') return 'node'
  if (ext === 'py') return 'python'
  return null
}

export function RunButton({ projectId, activeFile, socket }: RunButtonProps) {
  const [status, setStatus] = useState<SandboxStatus | null>(null)

  useEffect(() => {
    const handleStatus = (id: string, s: SandboxStatus) => {
      if (id === projectId) setStatus(s)
    }
    socket.on('sandbox:status', handleStatus)
    return () => { socket.off('sandbox:status', handleStatus) }
  }, [socket, projectId])

  const language = detectLanguage(activeFile.name)
  const isDisabled = !language || status === 'creating' || status === 'running'

  const handleRun = () => {
    if (!language) return
    socket.emit('sandbox:run', projectId, { [activeFile.name]: activeFile.content }, activeFile.name, language)
  }

  return (
    <Button onClick={handleRun} disabled={isDisabled} size="sm">
      Run
    </Button>
  )
}
```

### Dynamic import at page level (SSR safety)

```typescript
// apps/web/src/app/editor/[id]/page.tsx
// This is a Server Component — awaits params per Next.js 15+ convention
export default async function EditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <EditorShell projectId={id} />
}

// apps/web/src/components/editor/EditorShell.tsx
'use client'
import dynamic from 'next/dynamic'
// ssr: false must be inside a 'use client' component (Next.js 16 enforced)
const TerminalPanel = dynamic(() => import('./TerminalPanel').then(m => ({ default: m.TerminalPanel })), { ssr: false })
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `xterm` (unscoped) | `@xterm/xterm` | xterm 5.x migration | Old package deprecated, no further updates |
| `xterm-addon-fit` | `@xterm/addon-fit` | Same migration | Same — use scoped packages only |
| `terminal.on('data', ...)` | `terminal.onData(...)` returns `IDisposable` | v5+ | Cleanup via `.dispose()`, not `.off()` |
| `import { FitAddon } from 'xterm-addon-fit'` | `import { FitAddon } from '@xterm/addon-fit'` | xterm 5.x | Update all addon imports |

**Deprecated/outdated:**
- `xterm` (unscoped npm package): deprecated in favor of `@xterm/xterm`. Do not use.
- `xterm-addon-fit`, `xterm-addon-web-links`: deprecated. Use `@xterm/addon-fit`, `@xterm/addon-web-links`.
- `terminal.off()`: removed in v5+. Use the `IDisposable` returned by `terminal.onData()` etc.
- Canvas renderer addon (`@xterm/addon-canvas`): deprecated in v6, removed. Use DOM (default) or WebGL.

---

## Open Questions

1. **`terminal:resize` server-side implementation**
   - What we know: `sandbox-socket.ts` has a stub that logs and does nothing (`console.log('[sandbox-socket] terminal:resize', cols, rows, '(not implemented)')`)
   - What's unclear: Resizing a Docker TTY exec requires calling `container.resize({ h: rows, w: cols })` on the exec object — but the exec reference is not stored in the current `SessionEntry`.
   - Recommendation: Phase 13 emits `terminal:resize` from the frontend (fulfills TERM-04 success criterion). The server stub handles it gracefully (no crash). Full resize propagation to the PTY is a server-side concern outside Phase 13 scope. Document the gap as a follow-up for Phase 14.

2. **`socket.io-client` connection URL in production**
   - What we know: `io('http://localhost:3002')` works for local dev.
   - What's unclear: Phase 13 scope is local dev only; no production URL management is required.
   - Recommendation: Hardcode `http://localhost:3002` for Phase 13. Use `process.env.NEXT_PUBLIC_EXPRESS_URL ?? 'http://localhost:3002'` as a clean pattern that's easy to extend.

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js 22 | npm installs, Next.js dev | ✓ | 22 LTS (per .nvmrc) | — |
| `@xterm/xterm` | TERM-01–04 | ✗ (not yet in apps/web) | 6.0.0 in registry | — (must install) |
| `@xterm/addon-fit` | TERM-04 | ✗ (not yet in apps/web) | 0.11.0 in registry | — (must install) |
| `@xterm/addon-web-links` | TERM-01 | ✗ (not yet in apps/web) | 0.12.0 in registry | — (must install) |
| `socket.io-client` | D-01, D-02 | ✗ (not yet in apps/web) | 4.8.3 in registry | — (must install) |
| Docker Desktop (running) | Integration testing | Assumed ✓ (Phase 12 complete) | — | — |
| Express server on :3002 | Socket connection | ✓ (Phase 12 delivered) | — | — |

**Missing dependencies with no fallback:**
- All 4 packages above: install step is Wave 0 for this phase.

---

## Sources

### Primary (HIGH confidence)
- Next.js 16 docs at `node_modules/next/dist/docs/01-app/02-guides/lazy-loading.md` — `dynamic()` with `ssr: false`, Client Component requirement
- `packages/shared/src/socket-events.ts` — exact event signatures (read directly from codebase)
- `apps/server/src/sandbox-socket.ts` — server-side event handling, room join, stdin forwarding (read directly)
- `npm view @xterm/xterm version` — confirmed 6.0.0 (2026-03-29)
- `npm view @xterm/addon-fit version` — confirmed 0.11.0 (2026-03-29)
- `npm view @xterm/addon-web-links version` — confirmed 0.12.0 (2026-03-29)
- `npm view socket.io-client version` — confirmed 4.8.3 (2026-03-29)
- [xtermjs.org ITheme API](https://xtermjs.org/docs/api/terminal/interfaces/itheme/) — all theme color properties
- [xtermjs.org addons guide](https://xtermjs.org/docs/guides/using-addons/) — `loadAddon()`, `open()`, `fit()` order

### Secondary (MEDIUM confidence)
- [Socket.IO Next.js guide](https://socket.io/how-to/use-with-nextjs) — `useEffect` lifecycle pattern, hydration mismatch prevention
- GitHub xterm.js releases page — v6.0.0 breaking changes (EventEmitter removal, canvas addon removed)
- [xtermjs.org import guide](https://xtermjs.org/docs/guides/import/) — CSS import path `@xterm/xterm/css/xterm.css`

### Tertiary (LOW confidence)
- None — all critical claims verified with official sources.

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all package versions confirmed via `npm view` (2026-03-29)
- Architecture: HIGH — patterns verified against Next.js 16 local docs and xterm.js official docs
- Pitfalls: HIGH — SSR crash, fitAddon order, and listener cleanup are documented behaviors; StrictMode pattern is well-established React practice
- Socket events: HIGH — read directly from `packages/shared/src/socket-events.ts` and `apps/server/src/sandbox-socket.ts`

**Research date:** 2026-03-29
**Valid until:** 2026-05-29 (xterm.js stable; socket.io-client stable; 60-day estimate)
