# Project Retrospective

*A living document updated after each milestone. Lessons feed forward into future planning.*

---

## Milestone: v1.2 — AI Peer Integration

**Shipped:** 2026-03-30
**Phases:** 4 (15-18) | **Plans:** 6 | **Sessions:** multiple (same day)

### What Was Built
- OpenRouter-based streaming AI provider with AsyncGenerator interface, AIProviderError retry hierarchy, and three prompt templates
- AIPeer: server-side Y.js peer connecting to Hocuspocus with incremental token streaming into Y.Map("ai-suggestions")
- PeerManager: promise-keyed dedup for concurrent callers, 30s idle teardown per room, graceful destroyAll
- Fire-and-forget triggerSuggestion pipeline — ai:status events (thinking → streaming → done) scoped to project room
- Full frontend AI panel: SuggestionPanel (Y.Map observer), ChatSidebar (streaming via Zustand), ModelSelector (30s polling), AIPanelTabs, wired into EditorShell

### What Worked
- Promise-keyed dedup in PeerManager was a clean pattern that solved the concurrent-callers problem elegantly
- Y.Map observer + immediate call + cleanup (useEffect return) pattern worked reliably for SuggestionPanel and ChatSidebar
- Fire-and-forget IIFE in triggerSuggestion was the right call — HTTP and Socket.io callers both get fast `suggestionId` responses
- Switching to OpenRouter during debugging was quick — the provider abstraction in packages/ai-peer made swapping easy

### What Was Inefficient
- Debugging session was extended because AUTH_SECRET wasn't loaded in Express (dotenv not called in express.ts) — a simple env loading issue that cascaded into apparent "models unavailable" symptoms
- Phase 19 (standalone test page) was planned but not needed — the actual editor UI was sufficient for full pipeline validation; skipping it was the right call
- AI-PEER-DEBUG.md left as a planning artifact; should be cleaned up or moved

### Patterns Established
- `cancelStream() vs destroy()`: cancel for user-initiated abort (peer stays connected), destroy for room teardown (full cleanup)
- Y.Map observer pattern: `observe(handler); handler(); return () => unobserve(handler)` in useEffect
- No `persist` middleware in Zustand stores used in Next.js 15 App Router — causes hydration errors (confirmed Zustand #1377)
- vscDarkPlus (not vsDark) is the correct react-syntax-highlighter prism style name
- `null` guards on `provider.awareness` are required for @hocuspocus/provider TypeScript types

### Key Lessons
1. Load .env at the top of every server entry point — AUTH_SECRET not loading in express.ts caused multi-hour debugging sessions across v1.1 and v1.2
2. Plan for provider abstraction upfront — when Anthropic SDK had availability issues, OpenRouter migration was fast because the abstraction boundary was clean
3. Test pages for sub-features add planning overhead without proportional value when the feature is already wired into the main UI — skip them
4. `_destroyed` flag patterns need explicit reset semantics documented in comments — the reusable-peer behavior after cancelStream() is non-obvious

### Cost Observations
- Model mix: ~100% sonnet
- Sessions: Multiple sessions on 2026-03-30
- Notable: 4 phases with 6 plans shipped in a single day; debugging session was the time-dominant activity, not implementation

---

## Cross-Milestone Trends

### Process Evolution

| Milestone | Phases | Plans | Key Pattern |
|-----------|--------|-------|-------------|
| v1.0 | 1 | 5 | Foundation first — shared contracts enable parallel dev |
| v1.1 | 10 | 16 | Parallel dev branches (feat-collab, feat-sandbox) with clean integration contracts |
| v1.2 | 4 | 6 | Single dev branch (feat-ai); debugging dominated over planning/execution |

### Top Lessons (Verified Across Milestones)

1. **Integration contracts are the coordination mechanism** — @itecify/shared typed interfaces enabled three parallel dev branches with zero integration conflicts
2. **Load .env in every server entry point** — confirmed problem source in both Phase 6 (hocuspocus) and Phase 17/debugging (express.ts)
3. **Two-port architecture prevents protocol conflicts** — never had Hocuspocus / Socket.io conflicts because the boundary was hard from day one
4. **Abstraction boundaries pay dividends during debugging** — clean provider abstraction in packages/ai-peer made OpenRouter migration a 1-file change
