# Development Plan

End-to-end build plan for Sentinel. Twelve phases from empty repo to GA. Each phase has goals, acceptance criteria, and the specific artifacts to produce.

Companion docs: [`architecture.md`](architecture.md), [`technical.md`](technical.md), [`functional-spec.md`](functional-spec.md).

---

## Table of contents

1. Principles
2. Team composition
3. Phases
   - Phase 0 — Scaffold
   - Phase 1 — Supabase schema + Auth
   - Phase 2 — Signal ingest + scoring (server-only)
   - Phase 3 — Rust helper MVP (macOS, one signal)
   - Phase 4 — Dashboard sessions pages
   - Phase 5 — Calendar integration + candidate email
   - Phase 6 — Manifest system
   - Phase 7 — Marketing website
   - Phase 8 — Windows helper + more signals
   - Phase 9 — Appeals + reviewer workflow
   - Phase 10 — Stylometric service
   - Phase 11 — Observability + polish
   - Phase 12 — GA readiness
4. Cross-cutting tracks
5. Testing strategy
6. Definition of done (per phase)
7. Risk register

---

## 1. Principles

- **Vertical slices, not horizontal layers.** Each phase ships end-to-end value (however minimal), not infrastructure-only increments.
- **Gate on acceptance criteria.** A phase is done when all its criteria pass. No partial moves.
- **Build the boring things first.** Scoring in Phase 2 uses a dummy single signal that a reviewer can POST via curl. Full helper comes in Phase 3. The point is to validate the full pipeline without fancy inputs.
- **Buy before build where it doesn't hurt.** Supabase, Vercel, Fly.io, Stripe. Custom only where the product requires it (helper, manifest signing, stylometric).
- **Polish last.** Observability, rate limiting, dark mode, accessibility audit — Phase 11, not before.

## 2. Team composition

Minimum viable team:

| Role                                                             | Phase started | FTE     |
| ---------------------------------------------------------------- | ------------- | ------- |
| Founding engineer 1 (backend / Supabase / Edge Functions)        | 0             | 1       |
| Founding engineer 2 (frontend / Next.js / dashboard + marketing) | 0             | 1       |
| Rust engineer (helper)                                           | 2             | 1       |
| ML engineer (stylometric)                                        | 10            | 1       |
| Security engineer (part-time → full-time)                        | 3             | 0.5 → 1 |
| Designer                                                         | 0             | 0.5     |
| Product / GTM                                                    | 0             | 1       |

Total at MVP: ~4.5 FTE. At GA: ~5.5 FTE.

## 3. Phases

### Phase 0 — Scaffold

**Goal.** Empty repo becomes a working monorepo with all tooling, CI, and local dev environments.

**Scope.**

- `pnpm` workspace with `apps/*` and `packages/*`.
- Root `package.json`, `pnpm-workspace.yaml`, `turbo.json`.
- `apps/marketing/` — Next.js 14 blank app.
- `apps/dashboard/` — Next.js 14 blank app.
- `apps/helper/` — Rust cargo workspace, `cargo new` binaries for each target.
- `services/manifest-worker/` — Deno project stub.
- `services/stylometric/` — Python FastAPI stub.
- `supabase/` — Supabase CLI initialized; `supabase start` works locally.
- `packages/signal-schema/` — JSON Schema + TS types stubs.
- `packages/ui/` — shadcn/ui initialized.
- `packages/types/` — shared TS types stub.
- `.github/workflows/` — CI for lint, typecheck, test on each PR.
- `.github/codeowners` — ownership rules.
- Pre-commit hooks: `gitleaks`, lint, format.
- `docs/adr/` — first three ADRs populated from `architecture.md`.

**Acceptance criteria.**

- `pnpm install` works from clean clone.
- `pnpm dev` starts marketing + dashboard + `supabase start` concurrently.
- `cd apps/helper && cargo build` produces a binary.
- CI is green on an empty PR.
- A "hello world" page renders at both marketing (localhost:3000) and dashboard (localhost:3001).

**Duration.** 1 week.

---

### Phase 1 — Supabase schema + Auth

**Goal.** Database schema, RLS policies, and dashboard login working end-to-end.

**Scope.**

- Write all migrations from [`technical.md`](technical.md) §13 in `supabase/migrations/`.
- Enable RLS on every tenant table; write policies from §14.
- Write RLS tests (multiple JWTs with different org_id / role; assert visibility).
- Configure Supabase Auth providers: Google, Microsoft, magic link.
- Dashboard login page + OAuth callback.
- Post-login: land on an empty "no sessions yet" state.
- Seed script for dev: 2 orgs × 3 users each × 10 sample sessions.

**Acceptance criteria.**

- `supabase db reset` applies all migrations cleanly.
- RLS test suite passes (includes negative tests).
- User from Org A cannot see any row belonging to Org B.
- Dashboard login works via Google.
- `auth.users` row creates corresponding `public.users` row via trigger.

**Duration.** 2 weeks.

---

### Phase 2 — Signal ingest + scoring (server-only)

**Goal.** Full backend pipeline works. No helper yet; signals POSTed manually via curl.

**Scope.**

- Edge Function `session-create` (platform-facing).
- Edge Function `session-attach` (mints helper JWT from candidate_session_token).
- Edge Function `signals-ingest` — ed25519 verification, JSON Schema validation, dedupe, insert.
- Postgres trigger: signal INSERT → score update + score_events insert.
- Edge Function `heartbeat`.
- `packages/signal-schema/` — schema published; both Edge Functions and (future) helper import.
- `scoring_configs` table — seed with initial weights.
- End-to-end test: POST session-create → attach → signals-ingest → verify row in `sessions.risk_score`.

**Acceptance criteria.**

- Curl-based test: create session, attach with a test keypair, post 3 signals, see score update in DB.
- Score correctly computed (weighted sum, respects allowlist).
- Dedup key prevents double-scoring.
- RLS prevents cross-org signal visibility.
- All signals rejected if ed25519 signature invalid.

**Duration.** 2 weeks.

---

### Phase 3 — Rust helper MVP (macOS, one signal)

**Goal.** Real helper on macOS collecting one signal, emitting to the backend.

**Scope.**

- Helper binary structure per [`architecture.md`](architecture.md) §4.1.
- macOS `protected_window` collector only (`CGWindowListCopyWindowInfo` + `kCGWindowSharingState`).
- Ed25519 signal signing.
- JWT-based auth using candidate_session_token → session JWT exchange.
- Tray app (decide Tauri vs. egui in Phase 0 prototype):
  - Shows "not in session" when idle.
  - Shows session state when active.
  - Manual "start session" for dev (paste token).
- Self-signature verification on launch.
- Code signing + notarization pipeline:
  - Apple Developer ID cert set up in Apple Developer account.
  - GitHub Actions workflow for signed release builds.
  - Sigstore / Rekor transparency log entry per release.
- Installable `.pkg` for macOS.

**Acceptance criteria.**

- Helper installs via `.pkg`, requests Screen Recording permission, launches.
- Manual "start session" flow: paste a token, helper authenticates, enters active state.
- Open a window with `setContentProtection(true)` (test app or a known app like 1Password), confirm helper emits `protected_window` signal within 5 seconds.
- Signal appears in `signals` table with correct org_id, session_id, and evidence.
- Helper exits cleanly on stop.
- Binary size ≤ 5 MB.
- `codesign --verify --deep --strict <helper>.app` passes.
- Reproducible build: two people building on different machines produce the same SHA256.

**Duration.** 4 weeks.

---

### Phase 4 — Dashboard sessions pages

**Goal.** Reviewer can see sessions and signals.

**Scope.**

- `app/(dashboard)/sessions/page.tsx` — list with filters.
- `app/(dashboard)/sessions/[id]/page.tsx` — detail with signal timeline.
- Evidence viewer component.
- Score pill component.
- Supabase Realtime subscription on session detail (live signal appends).
- Session list Realtime subscription (live tier changes).
- Navigation shell (top bar, side nav, user menu).
- Implement design tokens from [`design.md`](design.md) and [`brand.md`](brand.md).
- shadcn/ui components set up.
- Dark mode toggle.

**Acceptance criteria.**

- Reviewer opens dashboard, sees sessions from Phase 3 testing.
- Opening a session detail shows the signal timeline.
- New signals appear live without refresh.
- Filters work (tier, date, candidate email hash).
- Keyboard navigation works (j/k for list nav; o to open).
- Dark mode works.
- Lighthouse accessibility score ≥ 95.

**Duration.** 3 weeks.

---

### Phase 5 — Calendar integration + candidate email

**Goal.** An interviewer books a Meet; Sentinel automatically creates a session and emails the candidate.

**Scope.**

- Google Calendar OAuth flow in dashboard (admin setting).
- Microsoft Graph OAuth flow.
- Edge Function `calendar-sync` — runs on cron (5 min); fetches delta; detects interviews; creates sessions.
- Email templates (candidate install, interviewer summary).
- Transactional email via Resend or Postmark (choose in Phase 0).
- Installation landing page (`apps/marketing/app/install/[token]/page.tsx`) — pre-configured per session.
- Interview detection heuristic rules (configurable per org).
- Admin UI for selecting which calendars to sync.

**Acceptance criteria.**

- Admin connects Google Calendar in dashboard.
- Admin selects 2 of 10 interviewers' calendars to sync.
- Test interviewer books a Meet with an external attendee.
- Within 10 min, a `sessions` row appears in Sentinel.
- Candidate receives install email.
- Install link opens a page with the disclosure modal and install CTAs.

**Duration.** 3 weeks.

---

### Phase 6 — Manifest system

**Goal.** Dashboard-driven manifest proposals, HSM-signed publish, helper refreshes live.

**Scope.**

- Dashboard manifest pages (list, propose, diff, approve).
- Two-reviewer approval enforcement.
- Manifest worker (Deno, Fly.io) — reads `approved` manifests, signs via AWS CloudHSM (or equivalent), uploads to Supabase Storage, updates targets.json.
- Edge Function `manifest-serve` — returns current signed manifest.
- Helper pulls manifest at session start + every 30 min.
- Helper refuses to run if manifest signature is invalid.
- Seed: initial manifest with 5 known allowlist entries (1Password, Netflix, etc.) and 3 denylist entries.

**Acceptance criteria.**

- Reviewer proposes a new allowlist entry.
- Second reviewer approves.
- Manifest worker picks up within 5 min, signs, publishes.
- Helpers refresh and use new manifest.
- Helper rejects a tampered manifest in test.
- Audit log records every step.

**Duration.** 3 weeks.

---

### Phase 7 — Marketing website

**Goal.** Public website at sentinel.example — home, how-it-works, security, pricing, blog.

**Scope.**

- All pages in [`website-design.md`](website-design.md).
- SEO: per-page metadata, sitemap, robots.
- Blog with MDX.
- Docs landing (links to relevant public docs).
- Analytics: Plausible or Umami (privacy-friendly).
- Contact form → email.
- Newsletter signup (optional).

**Acceptance criteria.**

- Lighthouse performance ≥ 90 on every page.
- Lighthouse accessibility ≥ 95.
- All pages have complete OpenGraph + Twitter card metadata.
- Blog supports 3 seed posts.
- Pricing page reflects plans in [`product-design.md`](product-design.md).
- Responsive down to 375 px.

**Duration.** 2 weeks.

---

### Phase 8 — Windows helper + more signals

**Goal.** Helper feature-complete.

**Scope.**

- Windows build of helper:
  - `EnumWindows` + `GetWindowDisplayAffinity` for `protected_window`.
  - WASAPI `IAudioSessionManager2` for `audio_loopback_session`.
  - Process enumeration for `denylisted_bundle_present`.
  - Registry walk for `custom_url_scheme`.
- macOS additional signals:
  - CoreAudio for `audio_loopback_session`.
  - Virtual audio device enumeration.
  - LaunchServices for `custom_url_scheme`.
- Authenticode signing (EV cert from a CA).
- `.msi` installer for Windows.
- Cross-platform tests via GitHub Actions runners.

**Acceptance criteria.**

- All signal kinds in [`detection-signals.md`](detection-signals.md) §3-4 emit correctly on both macOS and Windows.
- False-positive rate ≤ 5% on a lab suite of 10 legit apps (password managers, DRM players, etc.) — gated by allowlist.
- Windows installer is signed; SmartScreen warning not raised on an established cert.
- Helper tested on macOS 13+, Windows 10 build 2004+, Windows 11.

**Duration.** 5 weeks.

---

### Phase 9 — Appeals + reviewer workflow

**Goal.** Full integrity-review lifecycle works end-to-end.

**Scope.**

- Candidate post-session report page (`apps/marketing/app/report/[hmac]/page.tsx`).
- Appeal submission form.
- Reviewer appeals queue in dashboard.
- Appeal detail page with resolution.
- Email candidate on appeal resolution.
- On granted appeal: signal weight zeroed; score recomputed; Realtime event fired.
- Reviewer decision form on session detail.

**Acceptance criteria.**

- Candidate appeals a signal.
- Reviewer grants; signal removed from score; candidate emailed.
- Score recomputation is correct under multiple appeals.
- SLA monitoring: dashboard shows how old each pending appeal is.

**Duration.** 2 weeks.

---

### Phase 10 — Stylometric service

**Goal.** Post-session stylometric scoring.

**Scope.**

- Python FastAPI service with hand-crafted feature extraction:
  - Structure density (STAR framing, enumeration).
  - Hedge-word rate.
  - Opener-word probability.
  - Metric specificity (suspiciously round numbers, unverifiable claims).
- Simple classifier (logistic regression on features).
- ASR via Whisper or equivalent.
- Service on Fly.io with GPU machines.
- Integration: customer-opt-in; interview platform or calendar integration provides audio post-call.
- Callback to `stylometric-score-callback` Edge Function → inserts `stylometric_score_high` signals.

**Acceptance criteria.**

- Service ingests a WAV, returns per-answer scores.
- End-to-end: audio upload → ASR → features → classifier → signal inserted → dashboard shows it.
- AUROC > 0.7 on initial labeled corpus (10 clean + 10 LLM-generated answers).
- Latency: scoring a 30-min interview completes in < 3 min.

**Duration.** 4 weeks.

---

### Phase 11 — Observability + polish

**Goal.** Production-readiness.

**Scope.**

- Structured logging everywhere.
- OpenTelemetry traces.
- Prometheus metrics + Grafana dashboards.
- PagerDuty alerts with runbook links.
- Customer status page.
- Rate limiting at all ingress.
- Error reporting (Sentry).
- Accessibility audit (axe-core CI).
- Security audit (SAST, dependency, container scanning).
- Load testing: signal ingest at 100 req/s sustained.
- Runbooks for top 10 incidents.
- On-call rotation set up.

**Acceptance criteria.**

- Signal ingest p99 ≤ 400 ms under load.
- Every SLO metric has a dashboard and an alert.
- Every alert has a runbook.
- axe-core finds zero violations on every dashboard page.

**Duration.** 3 weeks.

---

### Phase 12 — GA readiness

**Goal.** Ready to sign first paying customer.

**Scope.**

- Stripe billing integration.
- Usage metering (sessions, signals).
- SOC 2 Type I audit kickoff.
- DPA template; subprocessor list.
- SLA document.
- Support runbook; on-call rotation live.
- First three customer pilots booked.
- Pricing page live.

**Acceptance criteria.**

- Can sign up self-serve on starter plan.
- Invoicing works end-to-end on Stripe.
- Customer can request DSAR / deletion and we fulfill within SLA.
- 3 pilot customers running in shadow mode.

**Duration.** 2 weeks.

**Total timeline.** ~36 weeks (~9 months) to GA.

---

## 4. Cross-cutting tracks

Running in parallel with the phase plan:

### 4.1 Security

- Phase 3+: reproducible builds mandatory for helper.
- Phase 5+: Apple Developer notarization; Authenticode for Windows.
- Phase 6+: HSM ceremony for TUF root key (pause Phase 6 until ceremony done).
- Phase 11: third-party pentest.
- Phase 12: SOC 2 Type I audit.

### 4.2 Product / GTM

- Phase 0-3: customer discovery (interviews with hiring managers, integrity reviewers).
- Phase 4+: design partner recruitment.
- Phase 6-10: 3 design partners in shadow mode.
- Phase 11-12: pricing finalized, first paid contracts.

### 4.3 Content

- Phase 7+: blog cadence 1 post / 2 weeks.
- SEO-targeted: "how to detect X tool in interviews," "interview fraud trends," "behavioral vs. endpoint detection."
- Customer case studies after Phase 12.

### 4.4 Legal / compliance

- Phase 2: DPA template draft.
- Phase 5: privacy policy live.
- Phase 7: terms of service live.
- Phase 12: SOC 2 + GDPR representations ready.

## 5. Testing strategy

| Layer                                    | Tooling                                 | When       |
| ---------------------------------------- | --------------------------------------- | ---------- |
| Helper unit tests                        | `cargo test`                            | Phase 3+   |
| Helper integration (platform collectors) | VM-based runner with synthetic windows  | Phase 3, 8 |
| Edge Functions unit                      | Deno std test                           | Phase 1+   |
| Edge Functions integration               | Spin up Supabase locally, curl          | Phase 2+   |
| RLS policy tests                         | pgTAP or custom SQL harness             | Phase 1+   |
| Dashboard unit                           | Vitest                                  | Phase 4+   |
| Dashboard E2E                            | Playwright                              | Phase 6+   |
| Marketing E2E                            | Playwright                              | Phase 7+   |
| Load tests                               | k6                                      | Phase 11   |
| Security scans                           | gitleaks, trivy, cargo-audit, npm audit | All phases |

## 6. Definition of done (per phase)

A phase is done when:

1. All acceptance criteria pass.
2. CI green on the PR that closes the phase.
3. Observability for the new component exists (logs, metrics).
4. Documentation updated (relevant `docs/*.md` + README).
5. One peer review with explicit sign-off.
6. No P0 or P1 open issues on the new component.

## 7. Risk register

| Risk                                                 | Likelihood | Impact | Mitigation                                                               |
| ---------------------------------------------------- | ---------- | ------ | ------------------------------------------------------------------------ |
| Supabase limitations hit scaling wall                | M          | H      | Postgres-native design = escape hatch; monitor                           |
| Rust helper macOS notarization rejected              | L          | M      | Test early (Phase 3); small notary surface area                          |
| Windows Authenticode SmartScreen issues              | M          | M      | EV cert from reputable CA; reputation builds with signed downloads       |
| Manifest compromise during early ops                 | L          | H      | HSM + 2-person approval; transparency log                                |
| False-positive rate higher than 2% at GA             | H          | H      | Shadow mode with design partners before GA                               |
| Adversarial tool updates defeat detection            | H          | M      | Open signal design; out-of-band manifest refresh; red-team internally    |
| First customer pilot reveals major design flaw       | M          | H      | Design-partner loop runs Phase 6-10                                      |
| Competitor (Sherlock, etc.) ships endpoint detection | M          | M      | Our differentiation is signal quality + openness, not existence          |
| Stylometric false positives hurt brand               | H          | M      | Label clearly as one signal among many; reviewer-visible only            |
| Candidate-experience backlash                        | M          | H      | Open source; transparency; appeal mechanism; clear copy; design partners |
