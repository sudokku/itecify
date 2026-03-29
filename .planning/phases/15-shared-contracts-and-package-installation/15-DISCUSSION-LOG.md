# Phase 15: Shared Contracts and Package Installation - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.

**Date:** 2026-03-29
**Mode:** Interactive (discuss)

---

## Gray Areas Presented

Three gray areas were identified and presented. User resolved all three in a single reply.

---

## Area 1: Package Installation Scope

**Question:** Where do AI dependencies land — split across `apps/server` + `packages/ai-peer`, or everything in `packages/ai-peer`?

**Options presented:**
- A: AI provider deps in `apps/server`, Y.js peer deps in `packages/ai-peer`
- B: Everything in `packages/ai-peer` (self-contained package)

**User selected:** B — Everything in `packages/ai-peer`

**Additional context from user:** User is on Anthropic Max plan and plans to use only the Anthropic SDK — no Ollama package needed.

---

## Area 2: `ai:suggest` Event Signature

**Question:** Upgrade `ai:suggest` from `(projectId, context)` to `(projectId, prompt, fileKey)` now, or leave for Phase 17?

**Options presented:**
- A: Upgrade now — avoids Phase 17 breaking change
- B: Leave current signature, extend in Phase 17

**User selected:** B — Leave for Phase 17

**Rationale:** Clean phase boundary; no existing consumers so the change is free in Phase 17.

---

## Area 3: `AISuggestion.model` Field Type

**Question:** Keep `model: string` (loose) or tighten to `model: AIModel`?

**Options presented:**
- A: Tighten to `model: AIModel` — type safety, exhaustive-switch ready
- B: Leave as `model: string` — zero risk to Dev 1/Dev 2 consumers

**User selected:** A — Tighten to `model: AIModel`

**Note:** Requires checking Dev 1/Dev 2 callsites that set `model` — any that use arbitrary strings must be updated to a valid `AIModel` value.

---

*Discussion concluded. All decisions captured in 15-CONTEXT.md.*
