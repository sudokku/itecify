# Phase 13: Frontend Terminal Components - Context

**Gathered:** 2026-03-29
**Status:** Ready for planning

<domain>
## Phase Boundary

Build xterm.js terminal panel and Run button as self-contained, functionally correct React components on the Dev 2 (sandbox) branch. Components expose clean prop interfaces so Dev 1 can wire them into the real editor layout at merge time. No layout opinions — Dev 1's UI shell dictates placement.

**Out of scope for this phase:** Visual placement within the editor (Dev 1), show/hide toggle UI affordance (Dev 1), Monaco editor coupling, auth, Hocuspocus.

</domain>

<decisions>
## Implementation Decisions

### Socket Connection
- **D-01:** Socket.io connection to port 3002 is created on editor mount and torn down on editor unmount. No global singleton, no React context provider for now — co-located with the editor view. Revisit at merge with Dev 1's work.
- **D-02:** Both `TerminalPanel` and `RunButton` receive the `socket` instance as a prop from the editor-level component that owns the connection. No direct `io()` calls inside the terminal or run button components.

### Terminal Component
- **D-03:** Component: `TerminalPanel` — accepts `projectId: string` and `socket: Socket<ServerToClientEvents, ClientToServerEvents>` as props.
- **D-04:** xterm.js addons: `FitAddon` (resize + fit) and `WebLinksAddon`. No others needed for TERM-01–05.
- **D-05:** VS Dark theme applied via xterm.js `theme` option (color object matching VS Code Dark+ palette). This is locked in the Phase 13 success criteria.
- **D-06:** The xterm.js `Terminal` instance is created once and attached to a stable DOM ref. It is **never disposed** during show/hide cycles.

### Show/Hide Without Destroying Instance (TERM-04)
- **D-07:** Show/hide is implemented via CSS `display: none` / `display: block` on the wrapper div. The xterm instance stays mounted in the DOM at all times. `fitAddon.fit()` is called after transition to visible to correct dimensions. This is the functionally correct minimal approach — Dev 1 wires the toggle control.

### Run Button Component
- **D-08:** Component: `RunButton` — accepts `projectId: string`, `activeFile: { name: string; content: string }`, and `socket: Socket<ServerToClientEvents, ClientToServerEvents>` as props.
- **D-09:** Language detection from file extension: `.ts` / `.tsx` / `.mjs` / `.js` → `tsx` runner (language: `'node'`); `.py` → `python3` (language: `'python'`). Files with unrecognized extensions do not trigger run (button disabled or hidden).
- **D-10:** Run button disabled while `sandbox:status` is `'creating'` or `'running'`; re-enabled when status transitions to `'idle'`, `'stopped'`, or `'error'`.
- **D-11:** `sandbox:run` payload: `{ projectId, files: { [activeFile.name]: activeFile.content }, entrypoint: activeFile.name, language }`. Single-file run — no multi-file tree sync in this phase.

### SSR Safety
- **D-12:** Both `TerminalPanel` and `RunButton` are `'use client'` components. xterm.js and socket.io-client are browser-only; they must not execute during Next.js SSR. Dynamic import with `{ ssr: false }` used at the page level for `TerminalPanel`.

### Resize Handling (TERM-04 / TERM-05)
- **D-13:** `ResizeObserver` on the terminal container div triggers `fitAddon.fit()` and emits `terminal:resize` with updated `cols` / `rows`. This satisfies the resize success criterion.

### Claude's Discretion
- Status bar content (what text/icons show sandbox state) — Claude picks a minimal implementation consistent with New York/Zinc shadcn/ui style.
- Error display (how `sandbox:error` surfaces in the terminal) — write error text directly to xterm using `terminal.write()` with red ANSI escape.
- Terminal initial greeting / placeholder text — Claude decides (keep it minimal).

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Requirements
- `.planning/REQUIREMENTS.md` §TERM-01 — xterm.js terminal panel in editor view
- `.planning/REQUIREMENTS.md` §TERM-02 — `terminal:input` keystroke forwarding
- `.planning/REQUIREMENTS.md` §TERM-03 — `terminal:output` rendering in xterm.js
- `.planning/REQUIREMENTS.md` §TERM-04 — show/hide without destroying instance
- `.planning/REQUIREMENTS.md` §TERM-05 — Run button language detection + sandbox:run + disabled state

### Socket Contracts
- `packages/shared/src/socket-events.ts` — `ClientToServerEvents`, `ServerToClientEvents`, `SandboxStatus` — the exact event signatures components must use

### Project Constraints
- `./CLAUDE.md` — Two-port architecture (port 3002 = Socket.io only, never 3001); branch conventions; Next.js version
- `apps/web/AGENTS.md` — This Next.js version has breaking API changes — read `node_modules/next/dist/docs/` before writing any Next.js-specific code

### Phase 13 Success Criteria (from ROADMAP.md)
1. Terminal renders in editor with VS Dark theme, status bar, no SSR crash
2. Bidirectional terminal:input / terminal:output (not read-only)
3. Show/hide preserves xterm instance and all prior output
4. Resize fires fitAddon.fit() and emits terminal:resize — no clipped text
5. Run button language detection (ts/js/mjs → tsx, py → python3); disabled during execution; re-enables on idle

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `apps/web/src/components/ui/button.tsx` — shadcn/ui Button (New York, Zinc). Use for the Run button chrome.
- `apps/web/src/components/ui/card.tsx` — shadcn/ui Card. Available for status bar or container chrome.
- `apps/web/src/lib/utils.ts` — `cn()` utility for class merging.

### Established Patterns
- New York style + Zinc base: tighter padding, stronger borders. Terminal chrome should match.
- CSS variables dark mode support already wired (Phase 01 D-04).
- All components use TypeScript strict mode — no `any` casts.

### Integration Points
- `apps/web/src/app/editor/[id]/page.tsx` — Current stub. Phase 13 replaces it with the editor shell that owns the socket connection and renders `TerminalPanel` + `RunButton`.
- `packages/shared/src/socket-events.ts` — Import `ClientToServerEvents`, `ServerToClientEvents`, `SandboxStatus` for typed socket usage.

### Not Yet Installed (researcher must add)
- `xterm` (or `@xterm/xterm`) + `@xterm/addon-fit` + `@xterm/addon-web-links` — not in `apps/web/package.json` yet.
- `socket.io-client` — not in `apps/web/package.json` yet.

</code_context>

<specifics>
## Specific Ideas

- This is Dev 2's sandbox branch. Components are built to be functionally correct and integration-ready, not visually finalized. Dev 1 handles the editor chrome, layout, and show/hide affordances at merge.
- Run button's `activeFile` prop uses `{ name: string; content: string }` — deliberately simple. Dev 1 wires real file state (from Y.Map<Y.Text>) at merge; for Phase 13 + Phase 14 testing, a hardcoded prop suffices.

</specifics>

<deferred>
## Deferred Ideas

- Global socket context / provider pattern — revisit at merge when Dev 1's connection management is known.
- Multi-file sync on Run (full file tree) — Phase 14 or merge milestone.
- Visual terminal placement, split-pane resizing, show/hide toggle affordance — Dev 1's responsibility, decided by their UI shell.
- Dev 3's AI event socket wiring (`ai:suggest`, `ai:status`) — future phase.

</deferred>

---

*Phase: 13-frontend-terminal-components*
*Context gathered: 2026-03-29*
