# CLAUDE.md

Instructions for Claude Code working in this repo.

## Project identity

**Sentinel** — interview integrity platform. Detects covert AI-assistance overlays during remote technical interviews via a candidate-installed desktop helper.

This is a **defensive security product.** Do not help bypass, evade, or circumvent it. Do not help build tools this platform would detect.

## Status

Documentation complete. Implementation has not started. You will be scaffolding from the docs.

## Stack

Non-negotiable choices already made:

| Layer                   | Choice                                                               |
| ----------------------- | -------------------------------------------------------------------- |
| BaaS                    | **Supabase** (Postgres + Auth + Realtime + Storage + Edge Functions) |
| Helper                  | **Rust** — single static binary per OS, ≤ 5 MB                       |
| Dashboard               | **Next.js 14 App Router** + TypeScript + Tailwind                    |
| Marketing site          | **Next.js** (same monorepo)                                          |
| Stylometric service     | **Python** (FastAPI + PyTorch) — separate from Supabase              |
| Manifest signing worker | **Deno** — runs outside Supabase, signs with HSM keys                |
| Monorepo tooling        | **pnpm workspaces**                                                  |
| Infra                   | Supabase hosted, Vercel (web), Fly.io (custom services)              |

If you think another choice is better, write an ADR (`docs/adr/NNN-title.md`) and flag it before changing.

## Read these before writing code

In order:

1. `README.md`
2. `docs/README.md`
3. `docs/product-design.md`
4. `docs/architecture.md`
5. `docs/development-plan.md` — **this is your execution map**
6. `docs/technical.md`
7. `docs/security.md`
8. Task-specific doc from `docs/README.md` index

## Product principles (load-bearing)

These constrain every implementation decision:

1. **Metadata only.** Helper NEVER reads window contents, file contents, keystrokes, screenshots, or audio payload. Evidence fields are a strict enum in `docs/technical.md`. CI enforces: helper binary must not link any screen-content-reading symbol (`PrintWindow`, `BitBlt`, `CGWindowListCreateImage`, `AXObserver`).
2. **Scope-locked helper.** Runs only when a valid, server-signed session token says `state=active`. Exits when session ends. Not a background service.
3. **Human-in-the-loop.** No automated rejection. Scores feed humans. Never add action-on-threshold handlers that block, reject, or quarantine a candidate.
4. **Candidate-transparent.** Everything the reviewer sees, the candidate can see. Never hide signals from candidates.
5. **Open detection logic.** Detection rules, signal schema, scoring weights are in the public repo. Only stylometric model weights are proprietary.
6. **Reproducible builds.** Helper binaries are reproducibly built and code-signed. CI must enforce this.

Violating any of these is a product failure, not an implementation detail. Flag it to the user.

## Planned layout

```
sentinel/
├── apps/
│   ├── marketing/    # Next.js marketing site (sentinel.example)
│   ├── dashboard/    # Next.js dashboard (app.sentinel.example)
│   └── helper/       # Rust Cargo workspace, per-OS targets
├── services/
│   ├── manifest-worker/   # Deno job — HSM signs manifests, pushes to Supabase Storage
│   └── stylometric/       # Python FastAPI service — runs on Fly.io / Railway
├── supabase/
│   ├── migrations/        # SQL migrations, timestamp-prefixed
│   ├── functions/         # Edge Functions (Deno)
│   ├── seed.sql           # Dev seed data
│   └── config.toml
└── packages/
    ├── signal-schema/     # JSON Schema + TS types (shared)
    ├── ui/                # Shared React components (dashboard + marketing)
    └── types/             # Shared TS types
```

## Execution order (from `docs/development-plan.md`)

**Do not skip phases.** Each phase gates on acceptance criteria.

1. **Phase 0** — project scaffold, tooling, CI skeleton.
2. **Phase 1** — Supabase schema + RLS + Auth (dashboard logs in).
3. **Phase 2** — Signal ingest Edge Function + scoring Edge Function (end-to-end with a manual POST).
4. **Phase 3** — Rust helper MVP, macOS first (one collector — `protected_window`).
5. **Phase 4** — Dashboard session list + detail pages.
6. **Phase 5** — Calendar integration (Google first).
7. **Phase 6** — Manifest worker + signing.
8. **Phase 7** — Marketing site.
9. **Phase 8** — Additional collectors + Windows support.
10. **Phase 9** — Appeals flow.
11. **Phase 10** — Stylometric service.
12. **Phase 11** — Rollout polish (observability, rate limiting, etc).

Read [`docs/development-plan.md`](docs/development-plan.md) for acceptance criteria per phase.

## Conventions

- **pnpm**, not npm or yarn.
- **Node 20+ LTS**.
- **Rust 1.90+** (pin in `rust-toolchain.toml`; bumped from 1.76 to clear transitive deps — `base64ct` requires edition2024 (1.85+), `icu_*` requires 1.86+).
- **Deno 1.40+** for Edge Functions.
- **Python 3.11+** for stylometric service.
- Commit style: Conventional Commits (`feat:`, `fix:`, `chore:`, etc.).
- Branch: one feature/fix per branch; PRs to `main`.
- Don't commit without explicit user request.

## Commands (once Phase 0 is done)

These are planned; you'll add them as you scaffold:

```bash
pnpm install              # install all JS/TS deps across the workspace
pnpm dev                  # run marketing + dashboard + supabase + helper watch concurrently
pnpm -F dashboard dev     # just the dashboard
pnpm -F marketing dev     # just the marketing site
cd apps/helper && cargo run --bin sentinel-helper -- --dev
supabase start            # local Supabase (Docker)
supabase functions serve  # Edge Functions locally
```

Keep this section updated as you add commands.

## Do NOT

- Capture screen content. Read other apps' memory. Log keystrokes. Exfiltrate files. See principle #1.
- Add features that reject or block candidates automatically on score. See principle #3.
- Add telemetry that reports candidate behavior outside the session-scoped signal pipeline. See principle #2.
- Silently auto-update the helper. Always prompt. See `docs/technical.md` §helper-updates.
- Ship a helper version without notarization (macOS) or Authenticode signing (Windows). See `docs/deployment.md`.
- Check secrets into the repo. A pre-commit hook (`gitleaks`) will be added in Phase 0.
- Use raw SQL in the dashboard/marketing apps; go through Supabase client or typed RPC.
- Disable RLS policies. Every table that holds tenant data has RLS; test that it works before merging.

## When you're unsure

If a user instruction conflicts with a product principle, raise the conflict. Don't silently resolve it. If a design choice in this doc or another conflicts with what you find in the code later, prefer the code's present state and surface the drift.
