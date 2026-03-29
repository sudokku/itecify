# Phase 13: Frontend Terminal Components - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-03-29
**Phase:** 13-frontend-terminal-components
**Areas discussed:** Socket connection, Show/hide mechanism, Run button interface

---

## Terminal Panel Placement

| Option | Description | Selected |
|--------|-------------|----------|
| Discuss now | Decide layout within this phase | |
| Defer to Dev 1 | Placement decided by Dev 1's editor UI — wire at merge | ✓ |

**User's choice:** Dev 1's UI already defines placement. Not a Phase 13 decision.
**Notes:** This branch (feat-sandbox) is Dev 2's work. Dev 1 owns the editor shell and layout.

---

## Socket Connection Management

| Option | Description | Selected |
|--------|-------------|----------|
| Editor mount | Create on editor component mount, pass as prop to children | ✓ |
| Global singleton | Module-level socket, shared across routes | |
| React context | Provider wraps editor, children consume via hook | |

**User's choice:** On editor mount is a good start. Will revisit at merge.
**Notes:** Both terminal and run button receive socket as a prop from the editor-level owner.

---

## Show/Hide Without Destroying Instance

| Option | Description | Selected |
|--------|-------------|----------|
| CSS display:none | Wrapper hidden via CSS; xterm instance stays mounted | ✓ |
| Dynamic import preserve | Complex lifecycle management | |
| Portal approach | Render outside DOM tree | |

**User's choice:** Functionally correct — CSS approach.
**Notes:** UI toggle affordance is Dev 1's concern. Phase 13 just ensures the instance is preserved.

---

## Run Button File Awareness

| Option | Description | Selected |
|--------|-------------|----------|
| Props-based (activeFile) | Accept `{ name, content }` as props — no editor coupling | ✓ |
| Shared context | Read from Y.Map<Y.Text> directly | |

**User's choice:** Props-based. Dev 1 wires real file state at merge.
**Notes:** For Phase 13/14 testing, a hardcoded prop suffices.

---

## Claude's Discretion

- Status bar content and styling
- Error display in terminal (ANSI red via terminal.write())
- Terminal initial greeting text
