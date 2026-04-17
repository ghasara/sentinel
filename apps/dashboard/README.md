# Sentinel Dashboard

Reviewer / interviewer / admin web app. Next.js 14 App Router + Supabase.

**Status:** Phase 0 scaffold. Implementation starts in Phase 1.

## Dev

```bash
# From repo root:
pnpm install
cp .env.example .env                    # fill in Supabase keys
pnpm supabase:start                     # spins up local Supabase
pnpm -F @sentinel/dashboard dev         # runs on :3001
```

## Structure

- `app/` — Next.js App Router routes.
  - `(auth)/` — login, callback.
  - `(dashboard)/` — sessions, appeals, manifests, team, integrations, settings.
  - `(candidate)/` — HMAC-authenticated candidate-facing pages.
- `lib/supabase/` — server + client Supabase helpers.
- `components/` — dashboard-specific components (shared ones live in `@sentinel/ui`).

## Docs

- Dashboard wireframes: [../../docs/wireframes.md](../../docs/wireframes.md)
- Design system: [../../docs/design.md](../../docs/design.md)
- Functional spec: [../../docs/functional-spec.md](../../docs/functional-spec.md)
- Technical reference: [../../docs/technical.md](../../docs/technical.md)
