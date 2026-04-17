# Architecture

System architecture for Sentinel. Option B (helper-only, no browser extension at launch) on a Supabase stack.

Complements [`product-design.md`](product-design.md) (product-level), [`technical.md`](technical.md) (schema and API detail), [`security.md`](security.md) (security controls).

---

## Table of contents

1. Architectural principles
2. Context view
3. Container view
4. Component view (per container)
5. Data flow
6. Technology decisions
7. Supabase usage
8. Scalability
9. Cross-cutting concerns
10. Architecture Decision Records (ADRs)

---

## 1. Architectural principles

Ordered; earlier principles override later.

1. **Privacy-preserving by construction.** Helper collects metadata only; schema enforces. RLS enforces tenant boundaries.
2. **Human-in-the-loop.** No automated hiring action.
3. **Defense in depth.** Signal integrity, token authenticity, manifest provenance, and code signatures are each independently verified.
4. **Openness as moat.** Detection logic, signal schema, scoring weights are public.
5. **Bounded blast radius.** Helper is on-demand and session-scoped. Service outages degrade timeliness but don't lose data and never force hiring actions.
6. **Boring tech.** Supabase where it fits; standard HTTP/JSON; no custom RPC protocols beyond the ones that pay for themselves.
7. **Helper is the product.** Everything else — dashboard, marketing, manifest worker — exists to support the helper and the signals it produces. Optimizations prioritize the helper's ergonomics and trustworthiness.

## 2. Context view

```
                    ┌─────────────────────────────┐
                    │   Hiring company            │
                    │   (Sentinel customer)       │
                    └──────────┬──────────────────┘
                               │ billing, SSO, sessions
                               ▼
  ┌────────────────┐     ┌───────────────┐     ┌──────────────────────┐
  │   Candidate    │◀───▶│   Sentinel    │◀───▶│  Video conference    │
  │                │     │   platform    │     │  (Google Meet,       │
  │                │     │  (Supabase)   │     │  Microsoft Teams,    │
  │                │     └──────┬────────┘     │  Zoom)               │
  └───────┬────────┘            │              └──────────────────────┘
          │                     │
          │ installs helper     │ calendar OAuth
          ▼                     │
  ┌────────────────┐            │
  │    Helper      │────────────┘
  │  (their Mac    │  signed signals over HTTPS
  │   or PC)       │
  └────────────────┘
```

External dependencies:

| Dep                              | Purpose                                                          |
| -------------------------------- | ---------------------------------------------------------------- |
| **Supabase**                     | Primary BaaS — Postgres, Auth, Realtime, Storage, Edge Functions |
| **Google Calendar API**          | Customer interviewer calendar sync                               |
| **Microsoft Graph (Outlook)**    | Customer interviewer calendar sync                               |
| **AWS CloudHSM (or equivalent)** | Sign manifests and helper release artifacts                      |
| **Sigstore / Rekor**             | Transparency log for helper release signatures                   |
| **Vercel**                       | Hosts marketing site + dashboard                                 |
| **Fly.io (or Railway)**          | Hosts stylometric service + manifest worker                      |
| **Apple Notary Service**         | macOS helper notarization                                        |
| **Code-signing CAs**             | Windows Authenticode, macOS Developer ID                         |
| **Stripe**                       | Billing                                                          |

## 3. Container view

```
  ┌──────── CANDIDATE MACHINE ────────┐
  │                                   │
  │   ┌──── Sentinel Helper ────┐     │
  │   │   Rust, signed binary   │     │
  │   │   Menubar / tray UI     │     │
  │   └─────────┬───────────────┘     │
  │             │                     │
  └─────────────┼─────────────────────┘
                │
                │ HTTPS
                │   (ed25519-signed signal uploads)
                │   (JWT auth)
                ▼
  ┌──────────────────────────────────────────────────────┐
  │                    SUPABASE                          │
  │                                                      │
  │   ┌─────────────────────────────────────────────┐   │
  │   │ Edge Functions (Deno)                       │   │
  │   │                                             │   │
  │   │  - session-create (SDK & calendar-linked)  │   │
  │   │  - session-attach (helper pubkey reg)      │   │
  │   │  - signals-ingest (verify, insert)         │   │
  │   │  - signals-score (trigger, compute)        │   │
  │   │  - manifest-serve (signed manifest)        │   │
  │   │  - calendar-sync (cron)                    │   │
  │   │  - webhook-dispatch                        │   │
  │   └──────────────────┬──────────────────────────┘   │
  │                      │                              │
  │   ┌──────────────────▼──────────────────────────┐   │
  │   │  Postgres  (with RLS on every tenant table) │   │
  │   └──────────────────┬──────────────────────────┘   │
  │                      │                              │
  │   ┌──────────────────▼──────────────────────────┐   │
  │   │  Realtime  (row-level notifications)        │   │
  │   └──────────────────┬──────────────────────────┘   │
  │                      │                              │
  │   ┌──────────────────▼──────────────────────────┐   │
  │   │  Auth (Gotrue)  — dashboard users, SSO      │   │
  │   └─────────────────────────────────────────────┘   │
  │                                                      │
  │   ┌─────────────────────────────────────────────┐   │
  │   │  Storage (S3-compatible)                    │   │
  │   │   - helper binaries (per version, per OS)   │   │
  │   │   - manifests (signed, per version)         │   │
  │   │   - audio blobs (stylometric, optional)     │   │
  │   │   - archived signals (Parquet, > 90d)       │   │
  │   └─────────────────────────────────────────────┘   │
  └──────────────────────────────────────────────────────┘
                      ▲
                      │
  ┌───────────────────┼───────────────────────────┐
  │                   │                           │
  │  ┌────── Dashboard (Vercel) ─────┐            │
  │  │  Next.js 14 App Router        │            │
  │  │  @supabase/ssr + RLS          │            │
  │  │  Tailwind, shadcn/ui          │            │
  │  └───────────────────────────────┘            │
  │                                               │
  │  ┌────── Marketing (Vercel) ──────┐           │
  │  │  Next.js, MDX for blog         │           │
  │  └────────────────────────────────┘           │
  │                                               │
  └───────────────────────────────────────────────┘

  ┌─────── OUTSIDE SUPABASE ─────────┐
  │                                  │
  │  ┌──── Manifest Worker ────┐     │
  │  │  Deno, runs every 5m    │     │
  │  │  Signs manifest via HSM │     │
  │  │  Pushes to Supabase     │     │
  │  │  Storage                │     │
  │  │  (Hosted on Fly.io)     │     │
  │  └─────────────────────────┘     │
  │                                  │
  │  ┌──── Stylometric Service ─┐    │
  │  │  Python FastAPI + Torch  │    │
  │  │  Post-session audio      │    │
  │  │  scoring                 │    │
  │  │  (Fly.io GPU machines)   │    │
  │  └──────────────────────────┘    │
  │                                  │
  └──────────────────────────────────┘
```

### Container responsibilities

| Container           | Responsibility                                            | Tech                         |
| ------------------- | --------------------------------------------------------- | ---------------------------- |
| Helper              | OS-level signal collection + tray UI + session lifecycle  | Rust, egui or tauri for tray |
| Edge Functions      | Signal ingest, session management, calendar sync, scoring | Deno (Supabase runtime)      |
| Postgres            | Durable state; RLS enforces tenant boundary               | Supabase Postgres            |
| Realtime            | Live updates to dashboard (new signals, score changes)    | Supabase Realtime            |
| Auth                | Dashboard SSO                                             | Supabase Auth (Gotrue)       |
| Storage             | Binaries, manifests, blobs                                | Supabase Storage             |
| Dashboard           | Reviewer / interviewer / admin SPA                        | Next.js 14 on Vercel         |
| Marketing           | Marketing site + blog + docs landing                      | Next.js on Vercel            |
| Manifest worker     | HSM-sign manifests, push to Supabase Storage              | Deno on Fly.io               |
| Stylometric service | Per-answer ML inference                                   | Python FastAPI on Fly.io GPU |

## 4. Component view

### 4.1 Helper (Rust)

```
src/
  main.rs              # Process entry; CLI args; tray bootstrap
  session.rs           # Session state machine
  http.rs              # reqwest client → Supabase Edge Functions
  protocol.rs          # JSON envelope; ed25519 sign
  tray/                # Menubar (macOS) / Systray (Windows) UI
  platform/
    mod.rs             # trait Platform
    macos/             # CoreGraphics, CoreAudio, LaunchServices
    windows/           # user32, WASAPI, registry
    linux/             # X11/Wayland (best-effort)
  signal/
    emitter.rs         # Batch, sign, upload
    heartbeat.rs
    allowlist.rs       # Manifest cache + verify
  integrity.rs         # Self-signature verify
  calendar_watch.rs    # Read local calendar event times (menubar reminder)
```

### 4.2 Dashboard (Next.js)

```
app/
  (auth)/              # Login, callback
  (dashboard)/
    sessions/
      [id]/            # Session detail
      page.tsx         # Sessions list
    appeals/
    manifests/
    team/
    integrations/
    billing/
    settings/
  (candidate)/         # Candidate-facing report (HMAC URL)
  api/                 # Only for things Supabase can't do directly
components/
  session/
  signal-evidence/
  score-pill/
  timeline/
  ui/                  # shadcn/ui
lib/
  supabase/
    server.ts          # Server-side Supabase client
    client.ts          # Browser Supabase client
  auth/
  types/
```

### 4.3 Marketing (Next.js)

```
app/
  page.tsx             # Home
  how-it-works/page.tsx
  security/page.tsx
  pricing/page.tsx
  about/page.tsx
  contact/page.tsx
  blog/[slug]/page.tsx
  docs/[...slug]/page.tsx   # Synced from /docs
content/
  blog/
  pages/
components/
  hero/
  feature-card/
  comparison-table/    # vs Sherlock, etc.
```

### 4.4 Supabase Edge Functions

```
supabase/functions/
  session-create/         # POST — from SDK or calendar
  session-attach/         # POST — helper pubkey registration
  signals-ingest/         # POST — batched signed uploads
  signals-score/          # Invoked by DB trigger on signals insert
  manifest-serve/         # GET — signed manifest
  calendar-sync/          # Scheduled cron
  webhook-dispatch/       # Queue worker
  candidate-report/       # GET — HMAC-authenticated report
  appeal-submit/          # POST — candidate appeal
  _shared/
    auth.ts
    signature.ts          # ed25519 verify
    schema.ts             # JSON Schema validation
    db.ts
```

### 4.5 Manifest worker (Deno, Fly.io)

```
main.ts                # Entry
sign.ts                # HSM operations (PKCS#11)
publish.ts             # Write to Supabase Storage
tuf.ts                 # TUF metadata helpers
```

### 4.6 Stylometric service (Python, Fly.io)

```
app/
  main.py              # FastAPI
  features.py          # Hand-crafted feature extractors
  classifier.py        # Model loader + predict
  asr.py               # Whisper wrapper
  models/
    features-v1.pkl
```

## 5. Data flow

### 5.1 Signal ingest and scoring

```
helper ──POST /functions/v1/signals-ingest (JWT + ed25519-signed body)──▶
  signals-ingest Edge Function
    ├── Verify JWT via Supabase Auth
    ├── Verify ed25519 signature against session.helper_pubkey
    ├── Validate JSON Schema
    ├── Dedupe on (session_id, dedup_key)
    ├── INSERT INTO signals
    └── Return 202

  Postgres trigger on signals INSERT fires:
    ├── Invokes signals-score Edge Function
    │   ├── Look up signal weight (from signed scoring config)
    │   ├── UPDATE sessions SET risk_score = running_score + weight
    │   ├── If tier changed: INSERT INTO score_events (threshold_crossed)
    │   └── Supabase Realtime publishes: sessions row UPDATE, score_events INSERT

  Dashboard subscribes via Supabase Realtime:
    └── Live session page reflects new score in < 1s
```

### 5.2 Session creation (calendar-linked)

```
calendar-sync cron (every 5m):
  ├── For each calendar_integration:
  │    ├── Fetch events changed since last_sync
  │    ├── For each event matching "interview" heuristic:
  │    │    └── INSERT INTO sessions (state=pending)
  │    └── Enqueue candidate-install email
  └── Update last_sync_at
```

### 5.3 Helper attach

```
helper launched (via tray; calendar event imminent):
  ├── Verify self-signature
  ├── Fetch cached session token (from local keychain, set when email link clicked)
  ├── POST /functions/v1/session-attach
  │    body: { helper_pubkey, os, version, build_hash }
  ├── Receive signed JWT bound to session + helper_pubkey
  └── Enter active state

Helper stores session token in:
  macOS:   Keychain (with access-control entitlement)
  Windows: DPAPI-wrapped in AppData/Roaming/Sentinel/
```

### 5.4 Manifest publish

```
Reviewer A proposes → status=proposed (manifests table)
Reviewer B approves → status=approved

Manifest worker (every 5m, outside Supabase):
  ├── SELECT * FROM manifests WHERE status='approved'
  ├── For each:
  │    ├── Sign body via HSM (ed25519)
  │    ├── Upload signed manifest to Supabase Storage
  │    ├── Update TUF targets.json (signed via HSM)
  │    ├── UPDATE manifests SET status='published', signature=..., published_at=now()
  │    └── Emit audit_log
  └── Helpers pull from /functions/v1/manifest-serve on refresh
```

### 5.5 Realtime updates to dashboard

Supabase Realtime is used for:

- **New signals** on a session detail page — subscribe to `signals` filtered by `session_id`.
- **Score changes** — subscribe to `sessions` WHERE `id=...`.
- **Live session feed** on reviewer dashboard — subscribe to `sessions` filtered by `organization_id` AND `state='active'`.

RLS policies ensure a subscriber only gets rows their `organization_id` claim permits.

## 6. Technology decisions

| #   | Decision                       | Choice                                           | ADR     |
| --- | ------------------------------ | ------------------------------------------------ | ------- |
| T1  | BaaS                           | Supabase                                         | ADR-001 |
| T2  | Helper language                | Rust                                             | ADR-002 |
| T3  | Dashboard framework            | Next.js 14 App Router                            | ADR-003 |
| T4  | Marketing framework            | Next.js (same repo)                              | ADR-004 |
| T5  | Edge Function runtime          | Deno (Supabase default)                          | ADR-005 |
| T6  | Stylometric stack              | Python + FastAPI + PyTorch                       | ADR-006 |
| T7  | Manifest signing               | Deno worker on Fly.io + HSM                      | ADR-007 |
| T8  | Database                       | Supabase Postgres (managed)                      | ADR-008 |
| T9  | Realtime                       | Supabase Realtime                                | ADR-009 |
| T10 | Authn (dashboard)              | Supabase Auth with SSO                           | ADR-010 |
| T11 | Authn (helper)                 | Custom JWT (signed by Supabase service role key) | ADR-011 |
| T12 | Authz                          | Postgres RLS                                     | ADR-012 |
| T13 | Signal signing                 | Ed25519 (per-session ephemeral)                  | ADR-013 |
| T14 | Manifest distribution          | TUF-style, HSM-signed                            | ADR-014 |
| T15 | Scoring model                  | Rule-based weighted sum                          | ADR-015 |
| T16 | No browser extension at launch | Helper-only, calendar-linked                     | ADR-016 |
| T17 | Monorepo tooling               | pnpm workspaces + Turbo                          | ADR-017 |
| T18 | UI components                  | shadcn/ui + Tailwind                             | ADR-018 |
| T19 | Helper tray / menubar          | Tauri or egui (choose in Phase 0)                | ADR-019 |
| T20 | Web hosting                    | Vercel                                           | ADR-020 |

## 7. Supabase usage

### 7.1 What Supabase provides

| Feature        | Used for                                                  |
| -------------- | --------------------------------------------------------- |
| Postgres       | All durable state                                         |
| Auth (Gotrue)  | Dashboard users via OIDC (Google, Microsoft, Okta)        |
| RLS            | Authz boundary — every tenant table has policies          |
| Realtime       | Live dashboard updates                                    |
| Storage        | Helper binaries, manifests, archived signals, audio blobs |
| Edge Functions | All server logic — Deno runtime                           |
| Storage CDN    | Serving binaries and signed manifests to helpers          |

### 7.2 What we don't use Supabase for

- **Manifest signing** — requires HSM, runs outside. Supabase Storage hosts the signed output.
- **Stylometric inference** — Python + GPU, runs outside.
- **Long-running jobs** — Edge Functions are short-lived. Cron handles scheduled work; longer jobs run on Fly.io.
- **Custom crypto** — ed25519 verification is in Edge Functions via libsodium (works in Deno); but HSM operations happen in dedicated workers.

### 7.3 Access patterns

**Candidate helper** → Edge Functions (authenticated via custom JWT minted by Supabase at attach time).

**Dashboard browser client** → Supabase client SDK directly against Postgres / Realtime / Storage, with RLS enforcing tenant boundaries.

**Dashboard server (Next.js RSC)** → Supabase server client (`@supabase/ssr`) with user's session.

**Manifest worker** → Supabase service-role connection (bypasses RLS; audit-logged).

**Stylometric service** → Supabase service-role connection for reading audio blobs + writing score signals.

### 7.4 Supabase project layout

One project per environment: `sentinel-dev`, `sentinel-staging`, `sentinel-prod-us`, `sentinel-prod-eu`.

Each project has: same schema (migrations applied identically), separate auth tenant, separate storage, separate Edge Functions.

## 8. Scalability

### 8.1 Expected load

| Metric                     | Year 1 | Year 3 |
| -------------------------- | ------ | ------ |
| Concurrent active sessions | 500    | 10,000 |
| Signals / sec              | 50     | 1,000  |
| Dashboard MAU              | 500    | 20,000 |
| Sessions / month           | 20k    | 500k   |

### 8.2 Bottlenecks and mitigations

**Edge Function concurrency.** Supabase Edge Functions auto-scale. For the signal-ingest hot path, we keep the function small and fast (< 50 ms p99). Schema validation is the dominant cost; cached compiled validator.

**Postgres writes.** Signals table partitioned by `hash(session_id)` into 16 partitions. Supabase's managed Postgres handles 1k writes/sec comfortably at a mid-tier compute plan.

**Realtime fanout.** Supabase Realtime uses Postgres CDC. Subscriptions are filtered server-side via RLS; clients see only their org's rows. For very active customers, we scope the Realtime subscription to specific session ids rather than org-wide.

**Storage.** Helper binaries are a few MB × few versions; negligible. Audio blobs are optional and per-session-bounded.

**Manifest worker.** Runs every 5 min; nothing hot-path here.

**Stylometric service.** Post-session, async. Scale by replicas on Fly.io GPU machines.

### 8.3 Cost characteristics

Supabase pricing scales with: database size, bandwidth, function invocations, Realtime messages. At 20k sessions/month, comfortably on their Pro tier ($25/mo base + usage). At 500k sessions/month, Team or Enterprise tier — expected ~$500-2000/mo depending on signal volume per session.

Compared to self-managed Aurora + NATS + EKS, the Supabase stack is dramatically cheaper and faster to operate at our scale.

## 9. Cross-cutting concerns

### 9.1 Logging

- Edge Functions log to Supabase Logs (structured JSON).
- Custom services (manifest worker, stylometric) log to Fly.io / Loki.
- No PII in logs.

### 9.2 Tracing

OpenTelemetry. Trace `trace_id` generated by helper; propagated via `x-trace-id` header.

### 9.3 Metrics

Supabase exposes its own metrics (DB, function invocations, storage). We layer our own via a dedicated `metrics` service running on Fly.io that reads Postgres + Supabase API and emits to Grafana Cloud.

### 9.4 Feature flags

Server-side flags in a `feature_flags` table; read by Edge Functions at startup (short cache). Used for rolling out new signal kinds and new scoring weight versions.

### 9.5 Time

All UTC server-side. Display in user's local TZ at UI. Helper sends `agent_time` in ISO 8601 with offset.

## 10. Architecture Decision Records

Full ADRs live under `docs/adr/NNN-title.md`; this is the index with short rationale.

### ADR-001: Supabase as primary BaaS

**Context.** Need managed Postgres, auth, realtime, storage, and function runtime. Team is small; ops overhead matters; standardizing on one vendor for the backend simplifies onboarding.

**Decision.** Supabase.

**Consequences.** Positive: one vendor, RLS as first-class authz, integrated auth, low ops burden, explicit open-source option available if we need to self-host later. Negative: vendor lock-in on specific Supabase features (Realtime, Edge Functions); mitigated by using standard Postgres + Deno so escape hatch exists. Accepted.

### ADR-002: Helper in Rust

**Context.** Need a small, cross-platform, memory-safe, statically-linkable binary. Security-critical — candidate-installed.

**Decision.** Rust.

**Consequences.** Positive: memory safety; good ecosystem for OS APIs (`windows`, `core-foundation`); single static binary per target; reproducible builds mature. Negative: smaller hiring pool than TS/Go. Accepted.

### ADR-003: Dashboard in Next.js 14 App Router

**Context.** Dashboard is the primary user-facing product surface. Need SSR for auth, good DX, first-class Supabase integration.

**Decision.** Next.js 14 App Router with `@supabase/ssr`.

**Consequences.** Positive: SSR/RSC for secure server-side data, auth cookies handled well, Vercel deployment trivial. Negative: App Router learning curve; vendor lock-in to Vercel (mitigated — runs on other hosts). Accepted.

### ADR-004: Marketing on Next.js, same monorepo

**Context.** Keep tech stack consistent; share components/brand; minimize context-switching.

**Decision.** Next.js in `apps/marketing/`; shared components in `packages/ui/`.

**Consequences.** Positive: one framework; shared design tokens and components with dashboard. Negative: slightly heavier than a static-site generator. Accepted.

### ADR-005: Deno for Edge Functions

**Context.** Supabase Edge Functions run Deno. Not a free choice.

**Decision.** Deno.

**Consequences.** Positive: TypeScript first, fast cold starts, good stdlib. Negative: different module system from Node; limited npm compat. Accepted. Shared TypeScript types live in `packages/types/` and import via Deno's URL-based imports.

### ADR-006: Stylometric service in Python

**Context.** ML stack lives in Python. PyTorch, HuggingFace.

**Decision.** Python + FastAPI + PyTorch, separate from Supabase.

**Consequences.** Positive: access to all Python ML tooling. Negative: separate ops story; extra container. Accepted.

### ADR-007: Manifest worker separate from Supabase

**Context.** Manifest signing requires HSM access. Supabase Edge Functions can't hold PKCS#11 credentials safely.

**Decision.** Deno worker on Fly.io, runs on schedule, signs via HSM, pushes signed manifests to Supabase Storage.

**Consequences.** Positive: HSM isolation. Negative: one more ops surface. Accepted.

### ADR-008: Supabase Postgres as primary DB

Inherits from ADR-001.

### ADR-009: Supabase Realtime for live dashboard updates

**Context.** Dashboard needs live score updates and new signal notifications. RLS-aware subscriptions.

**Decision.** Supabase Realtime.

**Consequences.** Positive: RLS is respected; no separate pub/sub. Negative: throughput limits at very large scale; acceptable for our projected load.

### ADR-010: Supabase Auth for dashboard

**Context.** Dashboard users log in with SSO (Google, Microsoft, Okta).

**Decision.** Supabase Auth with external OIDC providers.

**Consequences.** Positive: integrated with RLS (JWT claims auto-populated); standard OIDC. Negative: less flexible than a custom IdP; acceptable.

### ADR-011: Custom JWT for helper

**Context.** Helper authenticates to Edge Functions. Can't use Supabase Auth directly (no human user).

**Decision.** Custom JWT minted by the `session-attach` Edge Function using the Supabase service role's JWT-signing capability. JWT is short-lived, session-bound, and contains the helper's pubkey fingerprint.

**Consequences.** Positive: RLS on helper-facing tables still works via the JWT's `org_id` and `session_id` claims. Negative: slightly more code than pure Supabase Auth. Accepted.

### ADR-012: Postgres RLS as primary authz

**Context.** Multi-tenant database. Need tenant isolation at the row level.

**Decision.** Every tenant-scoped table has RLS policies; every query executes as the authenticated user; no service-role queries except in specific audited paths.

**Consequences.** Positive: strong tenant isolation by construction; defense in depth. Negative: some complexity in policies. Accepted.

### ADR-013: Ed25519 per-session ephemeral signing

Carry-over from prior design. Unchanged.

### ADR-014: TUF-style manifest distribution

Carry-over. Unchanged.

### ADR-015: Rule-based scoring

Carry-over. Unchanged.

### ADR-016: No browser extension at launch

**Context.** Market evidence (Sherlock) validates calendar-linked + desktop-app approach. Browser extension adds ~15-20% engineering for a capability that only helps interview-platform customers (CoderPad, HackerRank), who are a minority of our addressable market.

**Decision.** Ship with the native helper only. Calendar-linked delivery via email. Browser extension is Phase 2, added when a specific customer asks for tab-linked mode.

**Consequences.** Positive: simpler product, faster to launch, less friction for the Meet/Teams/Zoom flow which dominates the market. Negative: interview-platform integrations require SDK-level embedding in the interview platform itself. Accepted.

### ADR-017: pnpm workspaces + Turbo

**Decision.** pnpm for package management; Turbo for task orchestration.

**Consequences.** Positive: fast installs, efficient caching, standard in the Next.js ecosystem. Negative: one more tool in the chain. Accepted.

### ADR-018: shadcn/ui + Tailwind

**Decision.** shadcn/ui (Radix primitives + copy-paste components) with Tailwind for styling.

**Consequences.** Positive: quality components we own; no runtime library dependency; accessible by default. Negative: more code in the repo than a pure component library. Accepted.

### ADR-019: Helper tray / menubar — Tauri or egui

**Decision.** Deferred to Phase 0 — prototype both on macOS, pick the one that produces smaller binary with acceptable UX. Current lean: **Tauri** (shares web tech with rest of team; Rust core; single binary; strong macOS/Windows support).

### ADR-020: Web hosting on Vercel

**Decision.** Vercel for marketing + dashboard.

**Consequences.** Positive: ideal Next.js deploy target; edge hosting; preview deploys. Negative: vendor lock-in (mitigated — Next.js runs elsewhere). Accepted.
