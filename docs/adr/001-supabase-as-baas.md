# ADR-001 — Supabase as primary BaaS

**Status:** Accepted
**Date:** 2026-04-17

## Context

We need managed Postgres, auth, realtime, storage, and a function runtime. The team is small (< 6 engineers). Operational overhead matters. We want to move fast on product rather than infrastructure.

Alternatives considered:

- **Custom stack**: Aurora Postgres + Cognito + NATS + EKS. Higher ceiling, higher floor. Rejected for team size.
- **Firebase**: no SQL; we need relational queries and RLS.
- **AWS Amplify**: serviceable but less coherent than Supabase; worse RLS story.
- **Self-hosted Postgres + Hasura + custom auth**: more flexible, but multiplies operational surface.

## Decision

Supabase. Use its managed Postgres, Auth (Gotrue), Realtime, Storage, and Edge Functions.

## Consequences

**Positive:**

- One vendor for 80% of backend needs. Faster onboarding.
- RLS is first-class; tenant isolation enforced at the database.
- Integrated Auth with external OIDC providers.
- Realtime CDC respects RLS — no separate pub/sub for dashboard.
- Open-source; if we ever need to self-host, the escape hatch exists.
- Developer ergonomics: `supabase start` gives local replica in seconds.

**Negative:**

- Vendor lock-in on specific features (Realtime, Edge Function runtime, Gotrue).
- Mitigated by staying close to standard Postgres and Deno; we can migrate core components with modest effort if Supabase becomes a constraint.
- Some things don't fit Supabase:
  - Manifest signing (requires HSM) — runs on Fly.io.
  - Stylometric inference (Python + GPU) — runs on Fly.io.
- Edge Functions are short-lived; no long-running workers inside Supabase.

## Alternatives we'll reconsider

- If signal ingest volume grows past Supabase's comfortable tier (estimated year 3+), evaluate moving signal-svc and scoring-svc to dedicated services on Fly.io or Cloud Run with their own Postgres.
- If Supabase Realtime's throughput or fan-out limits become problematic at scale, evaluate a dedicated NATS cluster.
