# Sentinel

**Interview integrity platform for remote technical interviews.**

Sentinel detects covert AI-assistance overlays during remote technical interviews. It runs as a calendar-linked candidate-installed desktop helper that emits OS-level signals (window-protection flags, audio-loopback sessions, process signatures) to a Supabase-backed scoring service. A web dashboard surfaces evidence to human integrity reviewers who make the call; Sentinel never makes hiring decisions.

Target market: hiring teams conducting interviews on Google Meet, Microsoft Teams, or Zoom — the dominant flow in the industry. Explicitly positioned as the detection layer that catches what behavioral-only proctoring tools cannot.

## This repo

**Documentation-first starter kit.** No code yet — the docs are the contract. An engineering team (or Claude Code in another session) should pick this up and begin implementation from `docs/development-plan.md`.

## Stack (chosen)

- **Backend-as-a-service:** Supabase — Postgres, Auth, Realtime, Storage, Edge Functions (Deno).
- **Native helper:** Rust, single static binary, signed per-OS, ≤ 5 MB.
- **Dashboard + marketing site:** Next.js (TypeScript, React, Tailwind CSS).
- **Stylometric service:** Python (FastAPI + PyTorch) — runs outside Supabase.
- **Manifest signing worker:** Deno, runs periodically, signs manifests with HSM keys, pushes to Supabase Storage.
- **Infra:** Supabase (hosted) + Fly.io/Railway for custom services + Vercel for web.

## Getting started

Read in order:

1. [`docs/README.md`](docs/README.md) — documentation index, reading order by role.
2. [`docs/product-design.md`](docs/product-design.md) — full product design.
3. [`docs/architecture.md`](docs/architecture.md) — Supabase-backed architecture.
4. [`docs/development-plan.md`](docs/development-plan.md) — phased build roadmap.
5. [`docs/brand.md`](docs/brand.md) — logo, colors, typography.
6. [`docs/website-design.md`](docs/website-design.md) — marketing site design.

## Product principles

These are non-negotiable. Every technical decision respects them.

1. **Metadata only.** Helper never reads window contents, file contents, keystrokes, or audio payload.
2. **Scope-locked.** Helper runs only during server-authenticated interview sessions. Exits when session ends.
3. **Human-in-the-loop.** No automated hiring rejection. Every flag is reviewed by a human.
4. **Candidate-transparent.** Candidates see what's collected, can view their own signal report, can appeal.
5. **Open detection logic.** Detection rules, signal schema, and scoring weights are public. Only stylometric model weights are proprietary.
6. **Reproducible builds.** Helper binaries are reproducibly built and code-signed; third parties can independently verify.

## Layout (as Claude Code will scaffold it)

```
sentinel/
├── README.md                 # This file
├── CLAUDE.md                 # Claude Code onboarding
├── package.json              # Root monorepo manifest (pnpm workspaces)
├── pnpm-workspace.yaml
├── docs/                     # All documentation
├── apps/
│   ├── marketing/            # Marketing website (Next.js)
│   ├── dashboard/            # Reviewer / interviewer / admin app (Next.js)
│   └── helper/               # Rust native binary (Cargo workspace)
├── services/
│   ├── manifest-worker/      # Deno cron: sign manifests via HSM
│   └── stylometric/          # Python: FastAPI + PyTorch
├── supabase/
│   ├── config.toml
│   ├── migrations/           # SQL migrations
│   ├── functions/            # Edge Functions (Deno)
│   │   ├── signals-ingest/
│   │   ├── session-attach/
│   │   ├── session-create/
│   │   └── manifest-serve/
│   └── seed.sql
└── packages/
    ├── signal-schema/        # JSON Schema + TS types (shared)
    ├── ui/                   # Shared React components (dashboard + marketing)
    └── types/                # Shared TS types
```

## Status

Documentation phase complete. Implementation begins with `docs/development-plan.md` Phase 0.

## License

Helper: Apache 2.0 (planned). Rest: proprietary for now; will be clarified before first customer.
