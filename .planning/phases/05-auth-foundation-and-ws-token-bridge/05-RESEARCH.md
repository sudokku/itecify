# Phase 5: Auth Foundation and WS Token Bridge - Research

**Researched:** 2026-03-28
**Domain:** Auth.js v5 (next-auth@beta) + Next.js 16 App Router + PostgreSQL (Prisma) + HS256 JWT minting
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- Login page: minimal dark card centered on dark background (Zinc theme, shadcn/ui New York style)
- Text wordmark "iTECify", short tagline "Real-time collaborative coding sandbox"
- Single "Sign in with GitHub" button with GitHub icon
- Dark mode only — no system preference toggling
- Uses existing shadcn/ui Card component
- WS JWT lifetime: 5 minutes, HS256, signed with AUTH_SECRET
- Silent auto-refresh: client fetches a new token before expiry and reconnects seamlessly
- Minimal JWT claims: `sub` (user ID) + `exp` (expiry) only
- Room-level authorization deferred to Phase 6 Hocuspocus `onAuthenticate`
- Unauthenticated access to `/dashboard` and `/editor/*` redirects to `/login` with `callbackUrl` query param
- After sign-in, user lands back at intended destination via callbackUrl
- GitHub OAuth failure: redirect back to `/login` with inline error message
- No dedicated error page
- Simple sign-out button visible in this phase (minimal, in header/layout)
- Auth.js JWT strategy (stateless cookies, no DB lookup per request)
- Session lifetime: 30 days with sliding expiry
- Mandatory split config from day one: `auth.config.ts` (no Prisma) + `auth.ts` (full, with PrismaAdapter)
- Middleware imports from `auth.config.ts` only
- Server components and API routes import from `auth.ts`

### Claude's Discretion
- Exact font styling for the wordmark
- GitHub button color/styling within shadcn/ui conventions
- Sign-out button placement (header vs dropdown vs floating)
- Auto-refresh timing strategy (refresh at 80% of TTL, or on WS disconnect, etc.)
- Prisma migration naming convention

### Deferred Ideas (OUT OF SCOPE)
- Dashboard UI (Phase 8)
- Hocuspocus server (Phase 6)
- Editor routes (Phase 7)
- Room-level JWT scoping (Phase 6)
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| AUTH-01 | User can sign in via GitHub OAuth (NextAuth.js v5) | GitHub provider config, callback URL, AUTH_GITHUB_ID/SECRET env vars |
| AUTH-02 | User session persists across browser refresh | JWT strategy in HttpOnly cookie, 30-day maxAge with sliding expiry |
| AUTH-03 | Unauthenticated users are redirected to login page | proxy.ts authorized callback + callbackUrl param, matcher for /dashboard and /editor/* |
| AUTH-04 | Auth session token is available server-side (RSC) and client-side without duplication | auth() from auth.ts in RSC; SessionProvider + useSession() on client |
| AUTH-05 | Auth.js split-config (auth.config.ts + auth.ts) supports proxy without Prisma import | Split config pattern: auth.config.ts exports providers-only config; auth.ts spreads it and adds PrismaAdapter |
| AUTH-06 | Account + VerificationToken Prisma models exist for OAuth flow | Both models already in schema.prisma; requires running `prisma migrate dev` |
| WSTK-01 | /api/auth/ws-token route mints short-lived HS256 JWT from verified Auth.js session | jose SignJWT with HS256, sub = session.user.id, exp = 5min, signed with AUTH_SECRET |
</phase_requirements>

---

## Summary

This phase wires up Auth.js v5 (next-auth@beta 5.0.0-beta.30) for GitHub OAuth on a Next.js 16.2.1 App Router project. The stack is straightforward: `next-auth@beta` + `@auth/prisma-adapter` + `@prisma/client` on the web side, and `jose` for minting the WS bridge token.

**Critical Next.js 16 change:** `middleware.ts` is deprecated and renamed to `proxy.ts`. The proxy runs on Node.js runtime (not Edge) since Next.js 15.2+. The original reason for the Auth.js split config (Edge Runtime incompatibility with Prisma) is now less critical from a runtime standpoint, but the split config pattern remains mandatory per the locked decisions and is still the Auth.js recommended pattern — it keeps the proxy thin and avoids importing PrismaClient into request-intercept code.

The WS token bridge is a single Route Handler (`GET /api/auth/ws-token`) that calls `auth()` from `auth.ts`, checks for a valid session, then uses `jose` to sign a 5-minute HS256 JWT with `sub=userId`. The Prisma migration is required to initialize the `Account` and `VerificationToken` tables (schema already correct in `apps/server/prisma/schema.prisma`).

**Primary recommendation:** Install `next-auth@beta`, `@auth/prisma-adapter`, `jose`. Create `auth.config.ts` + `auth.ts` at `apps/web/src/`. Create `proxy.ts` (not `middleware.ts`) for route protection. Run `prisma migrate dev`. Build the login page and ws-token endpoint.

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| next-auth | 5.0.0-beta.30 | GitHub OAuth, session management, JWT cookies | Official Auth.js for Next.js; locked decision |
| @auth/prisma-adapter | 2.11.1 | Persist OAuth accounts to PostgreSQL | Required for GitHub OAuth token storage (Account model) |
| @prisma/client | 7.6.0 | Database access in auth.ts and API routes | Already used; required by PrismaAdapter |
| jose | 6.2.2 | Sign HS256 JWT for WS token endpoint | Edge-compatible Web Crypto API; standard for JWT in Next.js |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| prisma (dev) | 7.6.0 | `prisma migrate dev` CLI | Run migration to create Account/VerificationToken tables |
| lucide-react | (already installed) | GitHub icon for sign-in button | `<Github />` component from existing dep |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| jose | jsonwebtoken | jsonwebtoken uses Node.js crypto module, not Web Crypto API — incompatible with edge and less future-proof |
| @auth/prisma-adapter | database session strategy | Locked decision is JWT strategy — DB sessions require a lookup on every request |

**Installation (in apps/web):**
```bash
npm install next-auth@beta @auth/prisma-adapter jose
npm install -D prisma
```

**Version verification (confirmed against npm registry 2026-03-28):**
- `next-auth@beta`: 5.0.0-beta.30
- `@auth/prisma-adapter`: 2.11.1
- `jose`: 6.2.2
- `@prisma/client`: 7.6.0 (already present in server, needs to be added to web's package.json or use workspace)

---

## Architecture Patterns

### Recommended Project Structure
```
apps/web/src/
├── auth.config.ts           # Edge-safe: providers only, no Prisma
├── auth.ts                  # Full: PrismaAdapter + jwt strategy + callbacks
├── proxy.ts                 # Route protection (NOT middleware.ts — Next.js 16)
├── app/
│   ├── api/
│   │   └── auth/
│   │       ├── [...nextauth]/
│   │       │   └── route.ts  # OAuth handlers: export { GET, POST } from handlers
│   │       └── ws-token/
│   │           └── route.ts  # WS JWT minting endpoint
│   ├── (auth)/
│   │   ├── layout.tsx        # Already exists (empty)
│   │   └── login/
│   │       └── page.tsx      # GitHub sign-in card
│   ├── (dashboard)/
│   │   └── layout.tsx        # Already exists; add auth check
│   └── layout.tsx            # Root layout — add SessionProvider wrapper
└── components/
    └── providers.tsx         # 'use client' SessionProvider wrapper
```

### Pattern 1: Split Config (auth.config.ts + auth.ts)

**What:** Two separate auth initialization files. `auth.config.ts` exports only the config object (no NextAuth() call). `auth.ts` calls NextAuth() with the full config including PrismaAdapter.

**When to use:** Always — mandatory locked decision. Keeps proxy.ts import chain free of PrismaClient.

**auth.config.ts:**
```typescript
// Source: https://authjs.dev/guides/edge-compatibility
import GitHub from "next-auth/providers/github"
import type { NextAuthConfig } from "next-auth"

export default {
  providers: [GitHub],
  pages: {
    signIn: "/login",
    error: "/login",
  },
} satisfies NextAuthConfig
```

**auth.ts:**
```typescript
// Source: https://authjs.dev/getting-started/adapters/prisma
import NextAuth from "next-auth"
import { PrismaAdapter } from "@auth/prisma-adapter"
import { PrismaClient } from "@prisma/client"
import authConfig from "./auth.config"

const prisma = new PrismaClient()

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  session: { strategy: "jwt", maxAge: 30 * 24 * 60 * 60 }, // 30 days
  callbacks: {
    jwt({ token, user }) {
      if (user) token.sub = user.id  // persist userId in JWT sub claim
      return token
    },
    session({ session, token }) {
      if (token.sub) session.user.id = token.sub
      return session
    },
  },
  ...authConfig,
})
```

### Pattern 2: proxy.ts Route Protection (Next.js 16)

**What:** `proxy.ts` replaces `middleware.ts` in Next.js 16. The function must be named `proxy` (not `middleware`). Runs on Node.js runtime.

**When to use:** For redirect-based route protection. Import from `auth.config.ts` — but since proxy runs on Node.js (not Edge) in Next.js 16+, you CAN import from auth.ts. However, keeping the import from the config remains best practice to keep the proxy thin.

**proxy.ts:**
```typescript
// Source: https://authjs.dev/getting-started/session-management/protecting
// + https://nextjs.org/docs/app/api-reference/file-conventions/proxy
import NextAuth from "next-auth"
import authConfig from "@/auth.config"

const { auth } = NextAuth(authConfig)

export const proxy = auth((req) => {
  const { nextUrl } = req
  const isLoggedIn = !!req.auth

  const isProtected =
    nextUrl.pathname.startsWith("/dashboard") ||
    nextUrl.pathname.startsWith("/editor")

  if (isProtected && !isLoggedIn) {
    const loginUrl = new URL("/login", nextUrl.origin)
    loginUrl.searchParams.set("callbackUrl", nextUrl.pathname)
    return Response.redirect(loginUrl)
  }
})

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico).*)",
  ],
}
```

### Pattern 3: OAuth Route Handler

**What:** Delegate all OAuth HTTP traffic to Auth.js handlers.

```typescript
// Source: https://authjs.dev/reference/nextjs
// apps/web/src/app/api/auth/[...nextauth]/route.ts
import { handlers } from "@/auth"
export const { GET, POST } = handlers
```

### Pattern 4: WS Token Endpoint (WSTK-01)

**What:** `GET /api/auth/ws-token` — reads Auth.js session, mints 5-minute HS256 JWT for Hocuspocus.

```typescript
// Source: https://www.npmjs.com/package/jose (jose v6)
// apps/web/src/app/api/auth/ws-token/route.ts
import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { SignJWT } from "jose"

export const GET = auth(async (req) => {
  if (!req.auth?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const secret = new TextEncoder().encode(process.env.AUTH_SECRET!)
  const token = await new SignJWT({ sub: req.auth.user.id })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(secret)

  return NextResponse.json({ token })
})
```

### Pattern 5: SessionProvider Wrapper

**What:** Client components need SessionProvider to use `useSession()`. Must be in a `'use client'` component, then imported into root layout.

```typescript
// apps/web/src/components/providers.tsx
"use client"
import { SessionProvider } from "next-auth/react"

export function Providers({ children }: { children: React.ReactNode }) {
  return <SessionProvider>{children}</SessionProvider>
}
```

Root layout wraps `<Providers>` around `{children}`.

### Pattern 6: Prisma Migration

**What:** The schema already has all required models. One migration command creates the tables.

```bash
# Run from apps/server (where prisma/ lives)
cd apps/server
npx prisma migrate dev --name add-auth-models
```

**Note:** The Prisma schema is in `apps/server/prisma/`. The `@prisma/client` used by `auth.ts` in `apps/web` must resolve to the same generated client. Options:
- Install `@prisma/client` directly in `apps/web` and run `prisma generate` pointing to `apps/server/prisma/schema.prisma`
- OR use a workspace-level approach where `apps/web` imports `@prisma/client` from `apps/server`'s node_modules (via npm workspace hoisting)

Recommended: Add `@prisma/client` to `apps/web/package.json` and configure the prisma schema path in that package's `package.json`:

```json
// apps/web/package.json — add:
{
  "prisma": {
    "schema": "../server/prisma/schema.prisma"
  }
}
```

Then run `prisma generate` from `apps/web`.

### Anti-Patterns to Avoid
- **Importing from `auth.ts` in proxy.ts:** While it works in Next.js 16 (Node.js runtime), it couples the thin proxy to Prisma and slows cold starts. Import from `auth.config.ts` instead.
- **Using `middleware.ts` filename:** Deprecated in Next.js 16. Builds will warn. Use `proxy.ts`.
- **Signing WS JWT with `jsonwebtoken`:** Not Web Crypto API compliant; use `jose`.
- **Using `getSession()` client-side:** v4 pattern. In v5, use `useSession()` hook or `auth()` server-side.
- **Calling `prisma.$connect()` in proxy.ts:** Prisma connections in request-intercept code cause cold start penalties.
- **Storing user ID only in `token.id`:** Auth.js convention uses `token.sub` for user identifier — follow it.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| OAuth CSRF protection | Custom state param generation | Auth.js handles automatically | Subtle replay attack vectors; timing-safe comparison required |
| Session cookie management | Manual cookie set/clear | Auth.js `signIn`/`signOut` | HttpOnly, Secure, SameSite, domain scoping all handled |
| JWT session encryption | Manual AES or custom HMAC | Auth.js JWT strategy | Auth.js wraps session JWT in additional encryption layer using AUTH_SECRET |
| GitHub OAuth token refresh | Manual token exchange | @auth/prisma-adapter persists tokens | Token rotation logic is provider-specific and brittle |
| JWT signing/verification | Custom crypto calls | jose `SignJWT` / `jwtVerify` | Web Crypto API wrapper; handles alg header, iat, exp automatically |
| Callback URL sanitization | Manual URL parsing | Auth.js `callbackUrl` handling | Open redirect prevention is non-trivial; Auth.js validates same-origin |

**Key insight:** Auth.js v5 handles the entire OAuth dance, CSRF tokens, session cookie lifecycle, and JWT encryption. The only custom JWT work needed is the WS token endpoint, which is a straightforward `jose` call.

---

## Common Pitfalls

### Pitfall 1: Using middleware.ts instead of proxy.ts (Next.js 16)
**What goes wrong:** `middleware.ts` still works but generates deprecation warnings. Auth.js documentation may still show `middleware.ts` examples — apply the rename mentally.
**Why it happens:** Auth.js docs lag behind Next.js 16 proxy rename (March 2026).
**How to avoid:** Create `proxy.ts` from the start. Export function as `proxy`, not `middleware`.
**Warning signs:** Next.js dev server prints deprecation warning about middleware filename.

### Pitfall 2: Prisma client path mismatch between apps/web and apps/server
**What goes wrong:** `apps/web` imports `@prisma/client` but the generated client points to a different schema or does not exist.
**Why it happens:** Prisma client generation is schema-bound; the schema lives in `apps/server/prisma/`.
**How to avoid:** Add `"prisma": { "schema": "../server/prisma/schema.prisma" }` to `apps/web/package.json`. Run `npx prisma generate` from `apps/web` after the migration.
**Warning signs:** Runtime error "PrismaClientInitializationError: Unable to find schema.prisma".

### Pitfall 3: Missing `session.user.id` in client session
**What goes wrong:** `session.user.id` is `undefined` client-side even though the user is signed in.
**Why it happens:** Auth.js does not expose `user.id` in the session object by default. You must add a `session` callback that copies `token.sub` to `session.user.id`.
**How to avoid:** Add both `jwt` and `session` callbacks in `auth.ts` as shown in the code examples.
**Warning signs:** `session.user.id === undefined` when calling `useSession()` or `auth()`.

### Pitfall 4: WS token endpoint returns 401 for valid sessions
**What goes wrong:** `GET /api/auth/ws-token` returns 401 even when the user has a valid cookie session.
**Why it happens:** The Route Handler must import `auth` from `auth.ts` and wrap the handler with `auth(async (req) => {...})`. If the route is a plain `async function GET(req)` without wrapping, `req.auth` is undefined.
**How to avoid:** Always use `export const GET = auth(async (req) => {...})` pattern for protected route handlers in Auth.js v5.
**Warning signs:** `req.auth` is always null inside the handler.

### Pitfall 5: AUTH_SECRET mismatch between Next.js and Hocuspocus
**What goes wrong:** Hocuspocus cannot verify the WS JWT — `jwtVerify` throws "JWSSignatureVerificationFailed".
**Why it happens:** Both sides must use the same `AUTH_SECRET` value encoded identically (`new TextEncoder().encode(secret)`).
**How to avoid:** Document in `.env.example` that `AUTH_SECRET` is shared between port 3000 and port 3001 services. Verify string encoding is consistent.
**Warning signs:** Hocuspocus `onAuthenticate` throws verification error even with a freshly minted token.

### Pitfall 6: callbackUrl open redirect
**What goes wrong:** Attacker crafts `/login?callbackUrl=https://evil.com` and after sign-in the user is redirected off-site.
**Why it happens:** If callbackUrl is forwarded without validation to `signIn(provider, { redirectTo: callbackUrl })`.
**How to avoid:** Auth.js v5 `signIn()` with `redirectTo` validates same-origin URLs. Never manually redirect using raw callbackUrl from query params — pass it to Auth.js `signIn()` as `redirectTo`.
**Warning signs:** No warning — this is a silent security hole if callbackUrl is consumed manually.

---

## Code Examples

### Session callback to expose user.id
```typescript
// Source: https://authjs.dev/guides/extending-the-session
callbacks: {
  jwt({ token, user }) {
    if (user) token.sub = user.id  // set on initial sign-in only
    return token
  },
  session({ session, token }) {
    session.user.id = token.sub as string
    return session
  },
},
```

### Prisma singleton for auth.ts
```typescript
// Prevent multiple PrismaClient instances in dev (Next.js hot reload)
import { PrismaClient } from "@prisma/client"

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient }
export const prisma = globalForPrisma.prisma ?? new PrismaClient()
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma
```

### WS token client-side fetch with auto-refresh
```typescript
// Refresh at 80% of TTL (4 minutes for 5-minute token)
const WS_TOKEN_TTL_MS = 5 * 60 * 1000
const REFRESH_AT = 0.8  // refresh when 80% elapsed

async function getWsToken(): Promise<string> {
  const res = await fetch("/api/auth/ws-token")
  if (!res.ok) throw new Error("WS token fetch failed")
  const { token } = await res.json()
  return token
}

// Schedule next refresh before expiry
setTimeout(() => refreshAndReconnect(), WS_TOKEN_TTL_MS * REFRESH_AT)
```

### Login page with GitHub sign-in action
```typescript
// apps/web/src/app/(auth)/login/page.tsx
import { signIn } from "@/auth"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Github } from "lucide-react"

export default function LoginPage({
  searchParams,
}: {
  searchParams: { callbackUrl?: string; error?: string }
}) {
  return (
    <main className="min-h-screen bg-zinc-950 flex items-center justify-center">
      <Card className="w-full max-w-sm bg-zinc-900 border-zinc-800">
        <CardHeader className="text-center">
          <CardTitle className="text-white text-2xl font-bold">iTECify</CardTitle>
          <p className="text-zinc-400 text-sm">Real-time collaborative coding sandbox</p>
        </CardHeader>
        <CardContent>
          {searchParams.error && (
            <p className="text-red-400 text-sm mb-4 text-center">
              GitHub sign-in failed. Please try again.
            </p>
          )}
          <form
            action={async () => {
              "use server"
              await signIn("github", {
                redirectTo: searchParams.callbackUrl ?? "/dashboard",
              })
            }}
          >
            <Button type="submit" className="w-full gap-2">
              <Github className="h-4 w-4" />
              Sign in with GitHub
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  )
}
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `middleware.ts` | `proxy.ts` | Next.js 16.0 (Oct 2025) | Must rename file; export function as `proxy` |
| Edge Runtime in middleware | Node.js runtime in proxy | Next.js 15.2 (stable 15.5) | Prisma can run in proxy — but split config still best practice |
| `getServerSession(authOptions)` | `auth()` from `auth.ts` | next-auth v5 | Simpler, no options param needed |
| `NEXTAUTH_SECRET` env var | `AUTH_SECRET` env var | next-auth v5 | Already documented in .env.example |
| `getSession()` client-side | `useSession()` or `SessionProvider` | next-auth v5 | Consistent with React patterns |
| `pages/api/auth/[...nextauth].ts` | `app/api/auth/[...nextauth]/route.ts` | App Router | Route handler, not pages API |

**Deprecated/outdated:**
- `middleware.ts` filename: deprecated in Next.js 16, replaced by `proxy.ts`
- `NEXTAUTH_SECRET`: renamed to `AUTH_SECRET` in v5 — project already uses correct name
- `getServerSession` from `next-auth/next`: removed in v5 — use `auth()` from your own `auth.ts`

---

## Open Questions

1. **Auth.js proxy.ts export syntax**
   - What we know: Auth.js docs still show `export { auth as middleware }` pattern. With proxy.ts the export must be `proxy`, not `middleware`.
   - What's unclear: Whether Auth.js's `auth` wrapper can be exported directly as `proxy`: `export const proxy = auth(handler)` or `export { auth as proxy }`.
   - Recommendation: Use `export const proxy = auth(handler)` form with explicit handler function for clarity. The re-export `export { auth as proxy }` should work syntactically but has not been confirmed against next-auth@beta.30 with proxy.ts.

2. **Prisma client in apps/web workspace**
   - What we know: `@prisma/client` is in `apps/server/package.json`. npm workspace hoisting may make it available to `apps/web`, but Prisma client generation is schema-specific.
   - What's unclear: Whether `prisma generate` needs to run in `apps/web` explicitly or if the hoisted client from `apps/server` is sufficient.
   - Recommendation: Explicitly add `@prisma/client` to `apps/web/package.json` with `"prisma": { "schema": "../server/prisma/schema.prisma" }` to avoid ambiguity.

---

## Sources

### Primary (HIGH confidence)
- [authjs.dev/guides/edge-compatibility](https://authjs.dev/guides/edge-compatibility) — split config pattern, auth.config.ts vs auth.ts distinction
- [authjs.dev/getting-started/adapters/prisma](https://authjs.dev/getting-started/adapters/prisma) — PrismaAdapter setup, jwt strategy with @prisma/client
- [authjs.dev/reference/nextjs](https://authjs.dev/reference/nextjs) — auth() function signatures, handlers export, authorized callback
- [authjs.dev/guides/configuring-github](https://authjs.dev/guides/configuring-github) — AUTH_GITHUB_ID/SECRET env vars, callback URL
- [authjs.dev/getting-started/session-management/protecting](https://authjs.dev/getting-started/session-management/protecting) — authorized callback, matcher config
- [nextjs.org/docs/app/api-reference/file-conventions/proxy](https://nextjs.org/docs/app/api-reference/file-conventions/proxy) — proxy.ts convention, Node.js runtime, matcher, version history
- [nextjs.org/docs/app/guides/upgrading/version-16](https://nextjs.org/docs/app/guides/upgrading/version-16) — middleware → proxy rename, async params breaking changes
- [npmjs.com/package/jose](https://www.npmjs.com/package/jose) — SignJWT API, TextEncoder key, setExpirationTime

### Secondary (MEDIUM confidence)
- [authjs.dev/guides/extending-the-session](https://authjs.dev/guides/extending-the-session) — jwt + session callbacks for user.id
- [nextjs.org/blog/next-16](https://nextjs.org/blog/next-16) — proxy.ts announcement, Node.js runtime confirmation

### Tertiary (LOW confidence — needs validation)
- [dev.to/beyondit — nextjs 16.1 proxy migration](https://dev.to/beyondit/nextjs-161-migration-refactoring-middlewarets-to-proxyts-without-breaking-auth-3kbh) — community guide on auth + proxy.ts migration pattern

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — verified package names and versions against npm registry 2026-03-28
- Architecture: HIGH — patterns sourced from official Auth.js and Next.js 16 docs
- proxy.ts rename: HIGH — confirmed in official Next.js 16 upgrade guide and proxy.js API reference
- Pitfalls: HIGH for items 1-4, MEDIUM for items 5-6 (cross-service concern)

**Research date:** 2026-03-28
**Valid until:** 2026-04-28 (Auth.js beta may update; next-auth@beta.30 is current)
