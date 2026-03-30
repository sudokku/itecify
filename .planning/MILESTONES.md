# Milestones

## v1.0 Scaffold — 2026-03-28

**Phases:** 1 | **Plans:** 5
**Shipped:** Monorepo foundation — npm workspaces, shared contracts, Next.js 15 frontend, PostgreSQL + Prisma, docker-compose dev stack, sandbox Docker image stubs.

Archive: (no separate archive — see ROADMAP history)

---

## v1.1 Collaborative Editor Core + Sandbox Execution Engine — 2026-03-29

**Phases:** 5-14 (Dev 1: 5-8, Dev 2: 9-14) | **Plans:** 16
**Shipped:** Full real-time collaborative editor (Hocuspocus, Monaco+Y.js, file tree, presence, auth, dashboard) + complete Docker sandbox execution pipeline (container lifecycle, code executor, pool, bidirectional terminal).

Archive: (no separate archive — see ROADMAP history)

---

## v1.2 AI Peer Integration — 2026-03-30

**Phases:** 15-18 | **Plans:** 6
**Shipped:** AI as a first-class Y.js collaborator — streaming suggestions into the shared document, full chat/suggestion UI in the editor, OpenRouter provider for free model access.

**Key Accomplishments:**
1. Extended shared TypeScript contracts (AIModel, AISuggestion, AwarenessState, ai:status with projectId)
2. Streaming AI service layer via OpenRouter (AsyncGenerator<string>, AIProviderError retry hierarchy, three prompt templates with 8k-char cap)
3. AIPeer: server-side Y.js peer connecting to Hocuspocus with incremental token streaming into Y.Map("ai-suggestions"), atomic accept/reject via ydoc.transact()
4. PeerManager: promise-keyed dedup, 30s idle teardown per room, graceful destroyAll on shutdown
5. Express AI routes (POST /suggest|accept|reject) + Socket.io ai:suggest handler with fire-and-forget triggerSuggestion
6. Full frontend AI panel: SuggestionPanel (Y.Map observer, syntax-highlighted cards), ChatSidebar (streaming tokens via Zustand + ai:abort), ModelSelector (30s polling), AIPanelTabs wired into EditorShell

**Archive:** `.planning/milestones/v1.2-ROADMAP.md`, `.planning/milestones/v1.2-REQUIREMENTS.md`
