# Contributing to iTECify

## Prerequisites

- Node.js 22+ (see .nvmrc)
- npm 10+
- Docker Desktop (for PostgreSQL and sandbox containers)

## Getting Started

1. Clone the repository
2. Copy `.env.example` to `.env` and fill in values
3. Ensure Docker Desktop is running
4. Run `npm install` from the monorepo root
5. Run `npm run dev` to start all services

## Branch Naming Conventions

| Pattern | Team | Use For |
|---------|------|---------|
| `feat/collab-*` | Editor/Collaboration | Real-time editing, presence, file tree |
| `feat/sandbox-*` | Sandbox/Terminal | Docker execution, xterm.js terminal |
| `feat/ai-*` | AI | AI peer, suggestions, Anthropic/Ollama |
| `fix/*` | Any | Bug fixes |
| `chore/*` | Any | Infrastructure, config, tooling |

## PR Process

1. Create a branch following the naming conventions above
2. Make your changes
3. Ensure TypeScript compiles without errors
4. Open a PR against `main`
5. At least one review required before merge

## Architecture Notes

- **Two-port server**: Port 3001 = Hocuspocus (Y.js WebSocket only), Port 3002 = Express + Socket.io. Never mix.
- **Shared contracts**: All cross-package types live in `packages/shared/src/`. Import as `@itecify/shared`.
- **npm workspaces**: Use `npm install @itecify/shared --workspace apps/web` to add workspace dependencies.

## Docker

Docker Desktop must be running before `npm run dev`. The dev script starts PostgreSQL via `docker-compose up -d`. If Docker is not running, the database will be unavailable but Node services will still start.
