# iTECify - Claude Code Context

## What This Is

Real-time collaborative AI-powered coding sandbox. Multiple developers and an AI agent collaborate simultaneously in a shared code editor with live Docker-based code execution.

## Monorepo Structure

```
itecify/
├── apps/web/          # Next.js 15 frontend (port 3000)
├── apps/server/       # Hocuspocus (port 3001) + Express (port 3002)
├── packages/shared/   # TypeScript integration contracts (@itecify/shared)
├── packages/ai-peer/  # AI peer logic (@itecify/ai-peer)
└── packages/sandbox-images/  # Docker images for sandbox execution
```

Package manager: npm workspaces (no Turborepo/Nx/Lerna).
Node version: 22 LTS (.nvmrc).

## Two-Port Architecture (CRITICAL)

Port 3001 is EXCLUSIVELY Hocuspocus (Y.js WebSocket protocol). Port 3002 is Express + Socket.io (terminal, sandbox, AI events, REST API). These protocols are binary-incompatible — never mix them.

| Port | Service | Protocol |
|------|---------|----------|
| 3000 | Next.js frontend | HTTP |
| 3001 | Hocuspocus | Y.js WebSocket (binary) |
| 3002 | Express server | HTTP + Socket.io |
| 5432 | PostgreSQL | TCP |

## Y.Doc Structure (YDOC_KEYS)

- `files` — Y.Map<Y.Text> — each file maps to a collaborative text instance
- `fileTree` — Y.Array<FileNode> — project file tree structure
- `ai-suggestions` — Y.Map<AISuggestion> — AI-generated code suggestions
- `metadata` — Y.Map<any> — project metadata

## Sandbox Limits

- Memory: 256MB
- CPU: 0.5 cores
- PIDs: 100
- Exec timeout: 30 seconds
- Idle timeout: 15 minutes

## Branch Conventions

- `feat/collab-*` — Editor/Collaboration features
- `feat/sandbox-*` — Sandbox/Terminal features
- `feat/ai-*` — AI peer features
- `fix/*` — Bug fixes
- `chore/*` — Infrastructure, config, tooling

## Dev Commands

- `npm run dev` — Start everything (Postgres + all services)
- `cd apps/web && npm run dev` — Frontend only
- `cd apps/server && npm run dev:hocuspocus` — Hocuspocus only
- `cd apps/server && npm run dev:express` — Express only

## Key Conventions

- All shared types live in `packages/shared/src/` — import as `@itecify/shared`
- Server stubs are thin — real implementations added in Phase 2/3/4
- Prisma schema lives at `apps/server/prisma/schema.prisma`
- shadcn/ui components are in `apps/web/src/components/ui/`
- TypeScript strict mode, ES2022 target
- Auth.js v5 uses `AUTH_*` env var prefix (not NEXTAUTH_*)
