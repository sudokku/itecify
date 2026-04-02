---
phase: 16-ai-service-layer
plan: 01
subsystem: ai
tags: [anthropic, streaming, async-generator, express, ai-peer]

# Dependency graph
requires:
  - phase: 15-shared-contracts-and-package-installation
    provides: AIModel and AIProviderStatus types in @itecify/shared, @anthropic-ai/sdk installed in ai-peer
provides:
  - AnthropicProvider class with AsyncGenerator streaming via client.messages.stream()
  - AIProviderError class with statusCode/retryable fields (429/529 retryable, others not)
  - generatePrompt, fixPrompt, explainPrompt templates with 8000-char code truncation
  - Barrel exports from @itecify/ai-peer for all 5 public APIs
  - GET /api/ai/status endpoint returning provider availability JSON
affects:
  - 17-ai-peer-and-express-routes (consumes AnthropicProvider and prompt templates)
  - 18-suggestion-panel-and-chat-ui (indirect, downstream of Phase 17)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - AsyncGenerator for streaming AI tokens (yield string per content_block_delta event)
    - AIProviderError wrapping Anthropic SDK errors with retryable classification
    - Code truncation at 8000 chars in all prompt templates (safeCode = code.slice(0, 8000))
    - ANTHROPIC_API_KEY presence check (no live ping) for status endpoint

key-files:
  created:
    - packages/ai-peer/src/providers/anthropic.ts
    - packages/ai-peer/src/prompts.ts
    - packages/ai-peer/src/__tests__/prompts.test.ts
    - apps/server/src/routes/ai.router.ts
  modified:
    - packages/ai-peer/src/index.ts
    - apps/server/src/express.ts

key-decisions:
  - "AnthropicProvider.generate() uses client.messages.stream() iterating content_block_delta/text_delta events"
  - "429 and 529 are retryable:true in AIProviderError; all other InternalServerError codes are retryable:false"
  - "GET /api/ai/status checks ANTHROPIC_API_KEY presence only (no live API ping) per D-12"

patterns-established:
  - "Prompt template pattern: safeCode = code.slice(0, 8000) at top of each template function"
  - "Error wrapping pattern: instanceof check on Anthropic SDK error classes -> AIProviderError rethrow"

requirements-completed: [AIS-01, AIS-02, AIS-03, AIS-04]

# Metrics
duration: 6min
completed: 2026-03-30
---

# Phase 16 Plan 01: AI Service Layer Summary

**AnthropicProvider streaming AsyncGenerator with AIProviderError retry classification, three prompt templates with 8000-char truncation, and GET /api/ai/status Express endpoint**

## Performance

- **Duration:** ~6 min
- **Started:** 2026-03-30T00:00:00Z
- **Completed:** 2026-03-30T00:06:00Z
- **Tasks:** 2 (Task 1 TDD, Task 2 auto)
- **Files modified:** 6

## Accomplishments

- AnthropicProvider.generate() streams tokens as AsyncGenerator<string> using client.messages.stream() iteration over content_block_delta events
- AIProviderError distinguishes retryable (429/529) from non-retryable errors, wrapping Anthropic SDK RateLimitError and InternalServerError
- Three prompt template functions (generatePrompt, fixPrompt, explainPrompt) each apply 8000-char truncation via code.slice(0, 8000)
- Barrel exports from packages/ai-peer/src/index.ts expose all 5 public APIs for Phase 17 consumption
- GET /api/ai/status mounted at /api/ai/status in Express before error handler, checks ANTHROPIC_API_KEY presence

## Task Commits

1. **Task 1: AnthropicProvider, AIProviderError, prompt templates, barrel exports** - `790c69b` (feat)
   - TDD: tests written first (RED), then implementation (GREEN), 7/7 tests passing
2. **Task 2: GET /api/ai/status route and Express wiring** - `5623b6d` (feat)

## Files Created/Modified

- `packages/ai-peer/src/providers/anthropic.ts` - AnthropicProvider class and AIProviderError class
- `packages/ai-peer/src/prompts.ts` - generatePrompt, fixPrompt, explainPrompt with 8000-char truncation
- `packages/ai-peer/src/__tests__/prompts.test.ts` - 7 unit tests using node:test and node:assert
- `packages/ai-peer/src/index.ts` - Barrel re-exports for all 5 public APIs (replaced empty stub)
- `apps/server/src/routes/ai.router.ts` - GET /status route with ANTHROPIC_API_KEY presence check
- `apps/server/src/express.ts` - Added aiRouter import and app.use('/api/ai', aiRouter) before error handler

## Decisions Made

- AnthropicProvider.generate() iterates stream events checking event.type === 'content_block_delta' && event.delta.type === 'text_delta' per SDK documentation
- 429 and 529 are retryable:true; all other InternalServerError codes are retryable:false (aligns with D-05/D-06)
- No live API ping for status endpoint — ANTHROPIC_API_KEY presence only per D-12

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required beyond ANTHROPIC_API_KEY environment variable (already documented in .env.example).

## Next Phase Readiness

- AnthropicProvider and prompt templates are ready for Phase 17 (AIPeer class + PeerManager + Express AI routes)
- All 5 public APIs accessible via `import { AnthropicProvider, AIProviderError, generatePrompt, fixPrompt, explainPrompt } from '@itecify/ai-peer'`
- GET /api/ai/status operational on port 3002

---
*Phase: 16-ai-service-layer*
*Completed: 2026-03-30*
