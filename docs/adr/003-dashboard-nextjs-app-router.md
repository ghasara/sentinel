# ADR-003 — Dashboard in Next.js 14 App Router

**Status:** Accepted
**Date:** 2026-04-17

## Context

The dashboard (`apps/dashboard/`) is the primary product surface for interviewers, integrity reviewers, and platform admins. It displays per-session timelines, live-updating scores (via Supabase Realtime), manifest proposals with two-reviewer approval, appeals queues, and billing/integration admin pages.

Requirements:

- **Server-side auth.** Users log in via Supabase Auth with SSO (Google, Microsoft, Okta). Cookies must be handled correctly across server components and route handlers.
- **RSC for secure data.** Session detail pages render authenticated server components that query Supabase with RLS; we don't want to ship tenant data to the client unnecessarily.
- **Realtime.** Live signal append and score updates via Supabase Realtime.
- **First-class Supabase integration.** `@supabase/ssr` is built for the App Router cookie model.
- **Shared packages.** Consumes `packages/ui/` (shadcn/ui components) and `packages/types/`.
- **Good deploy story.** Vercel is the target host (ADR-020).

Alternatives considered:

- **Next.js Pages Router**: mature but auth cookies + RSC are awkward; we'd be fighting the framework.
- **Remix**: good data-loading story, but smaller Supabase-auth ecosystem and less demand for Remix+shadcn patterns.
- **SPA (Vite + React Router) with a separate API**: more boilerplate; no SSR; auth cookies done by hand; doesn't leverage Supabase RLS naturally from server components.

## Decision

Next.js 14 App Router with `@supabase/ssr` for server-side Supabase clients, React Server Components for authenticated data access, and Supabase Realtime subscriptions in client components where needed.

Routing follows the groupings in `docs/architecture.md` §4.2:

```
app/
  (auth)/             # login, callback
  (dashboard)/        # authenticated app
  (candidate)/        # candidate-facing report via HMAC URL
  api/                # only for things Supabase can't do directly
```

Styling: Tailwind + shadcn/ui (ADR-018). Shared UI in `packages/ui/`.

## Consequences

**Positive:**

- Server Components render session detail pages with tenant data without exposing service-role keys to the browser; RLS-enforced queries happen on the server with the user's JWT.
- `@supabase/ssr` handles the cookie dance correctly for OAuth callbacks and middleware-driven session refresh.
- Vercel preview deploys on every PR make review workflows efficient.
- Sharing components/types with `apps/marketing/` is trivial because both are Next.js.
- Typed routes (`experimental.typedRoutes`) catch a class of bugs at compile time.

**Negative:**

- App Router has a learning curve (RSC vs. client components, caching defaults, streaming). We accept the cost in exchange for the architecture fit.
- Vercel vendor lock-in is real, but Next.js runs on other hosts (Cloudflare, AWS Amplify, self-host) — escape hatch exists.
- Realtime subscriptions must live in client components — a known footgun for first-time RSC developers; documented in onboarding.

**Follow-ups:**

- Middleware must refresh Supabase auth cookies on each request (pattern from Supabase docs) — implemented in Phase 1.
- Design tokens in `packages/ui/` must be shared with `apps/marketing/` to keep brand consistent.
