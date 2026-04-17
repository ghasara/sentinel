# Functional Specifications

Feature-by-feature specifications with acceptance criteria. Pairs with [`workflows.md`](workflows.md) (flows) and [`technical.md`](technical.md) (schemas).

Features are grouped by subsystem. Each feature has: **ID**, **Description**, **User story**, **Acceptance criteria**, **Dependencies**, **Priority** (P0 = launch, P1 = post-launch v1.1, P2 = later).

---

## Table of contents

1. Helper (F-H-\*)
2. Extension (F-E-\*)
3. Dashboard (F-D-\*)
4. Session management (F-S-\*)
5. Signal pipeline (F-SIG-\*)
6. Scoring (F-SC-\*)
7. Manifest (F-M-\*)
8. Calendar integrations (F-CAL-\*)
9. Auth & authorization (F-A-\*)
10. Billing & usage (F-B-\*)
11. Observability (F-O-\*)

---

## 1. Helper (F-H-\*)

### F-H-01 — Self-signature verification on start

**P0.** **Description:** On launch, the helper verifies its own code signature against a platform-appropriate verifier (macOS `codesign`; Windows `WinVerifyTrust`). Refuses to run if tampered.

**User story:** As a candidate, I can trust that the binary I run matches what Sentinel published.

**Acceptance criteria:**

- Helper exits with non-zero on signature failure within 500 ms.
- Emits no signals and opens no network connections before signature verification completes.
- Unit test: modify the binary after signing → helper refuses to run.

**Dependencies:** Signed release pipeline.

### F-H-02 — Manifest pull and verification

**P0.** On start and every 30 min during a session, fetch `/v1/manifest/targets`, compare against cached version, download new manifest if needed, verify signatures against pinned root key.

**Acceptance criteria:**

- Manifest age never exceeds 45 min during an active session unless network is down.
- Corrupted or unsigned manifest is rejected; cached version retained.
- Emits `manifest_stale` signal after 24h of no successful refresh.

### F-H-03 — Platform collector: protected windows

**P0.** Enumerate top-level visible windows; for each, read platform-specific sharing/affinity flag. Compare bundle id / exe / signer to manifest allowlist + denylist.

**Platform APIs:**

- Windows: `EnumWindows` + `GetWindowDisplayAffinity`.
- macOS: `CGWindowListCopyWindowInfo` + `kCGWindowSharingState`.
- Linux: X11 attribute queries (best-effort).

**Acceptance criteria:**

- Runs every 2 s during active session; p99 wall-time ≤ 100 ms on M1 and mid-range Windows.
- Never reads window contents (no `PrintWindow`, `BitBlt`, `CGWindowListCreateImage`).
- Emits `protected_window` signal on denylist match; `archetype_overlay` on archetype match without a specific entry.
- Allowlisted entries never emit signals (they emit with `matched_allowlist: true` and weight=0 server-side).

### F-H-04 — Platform collector: audio loopback sessions

**P0.**

**Platform APIs:**

- Windows: `IAudioSessionManager2::GetSessionEnumerator` + per-session `AUDCLNT_STREAMFLAGS_LOOPBACK` detection.
- macOS: virtual audio device enumeration + TCC-granted capture process enumeration (via `ScreenCaptureKit` where available).
- Linux: PipeWire / PulseAudio monitor-source inspection.

**Acceptance criteria:**

- Emits `audio_loopback_session` when a non-meeting-client process is loopback-capturing during a session.
- Meeting-client allowlist is signature-based.
- Does not capture audio content.

### F-H-05 — Custom URL scheme enumeration

**P1.** Every 30 s, enumerate registered URL scheme handlers; compare to manifest denylist.

**Acceptance criteria:**

- Emits `custom_url_scheme` on denylist match.
- Runs under 200 ms.
- Windows: registry read under `HKCR`/`HKCU\Software\Classes`. macOS: `LSCopyAllHandlersForURLScheme` equivalent.

### F-H-06 — Denylisted bundle presence

**P0.** Cross-reference running process list against manifest denylist by: bundle id (macOS), exe-path signer team id (Windows), signer hash.

**Acceptance criteria:**

- Emits `denylisted_bundle_present` on match.
- No process-memory or handle-to-window capture.

### F-H-07 — Signal batching and upload

**P0.** Queue signals in-memory; flush every 5 s or at 50 signals; ed25519-sign each upload batch.

**Acceptance criteria:**

- Upload latency p50 ≤ 80 ms.
- On network failure, buffer to disk (encrypted) for up to 10 min.
- Retry with exponential backoff (1, 2, 4, 8, 16s then cap).

### F-H-08 — Heartbeat

**P0.** Every 10 s during active session, POST `/v1/heartbeat`.

**Acceptance criteria:**

- Server marks session `inactive` after 60 s missed heartbeats.
- Heartbeat also piggybacks `status` info: helper version, queue depth.

### F-H-09 — Graceful shutdown

**P0.** On `stop_session` or extension disconnect, flush queue, close connections, exit within 2 s.

### F-H-10 — Local encrypted queue

**P1.** Offline signal buffer encrypted with a per-session AES-GCM key derived from the session token. Deleted on successful flush or session end.

### F-H-11 — Menubar/tray app

**P1.** Small tray indicator (macOS menubar / Windows systray) for candidates using calendar-linked mode without browser extension. Shows status, next session time, "install help" link.

### F-H-12 — Auto-update (notify-only)

**P1.** Check for updates via manifest service. If a newer helper is published, emit `helper_update_available` and prompt user via extension/tray — never auto-install.

### F-H-13 — CI-enforced no-screen-content-APIs

**P0.** Build fails if the compiled binary links any screen-content-reading symbol (`PrintWindow`, `BitBlt`, `CGWindowListCreateImage`, `AXObserver`, etc.). See [`security.md`](security.md).

---

## 2. Extension (F-E-\*) — **Phase 2, not in launch scope**

The browser extension is explicitly out of the launch scope per [`architecture.md`](architecture.md) ADR-016 and [`extension-design.md`](extension-design.md). When Phase 2 begins, the F-E-\* specs below apply; they are parked here for reference.

Summary of deferred specs:

- F-E-01 — Manifest v3 with narrow permissions
- F-E-02 — Interview tab detection
- F-E-03 — Pre-interview disclosure modal
- F-E-04 — Native messaging pairing
- F-E-05 — In-tab status pill
- F-E-06 — Post-session panel
- F-E-07 — Candidate report viewer (for launch, this lives in the marketing site instead)
- F-E-08 — Declining install

**Launch replacements for these capabilities:**

| Extension spec                 | Launch equivalent                                          |
| ------------------------------ | ---------------------------------------------------------- |
| F-E-03 disclosure modal        | Install page disclosure (marketing site)                   |
| F-E-05 in-tab status pill      | Helper tray / menubar app                                  |
| F-E-06 post-session panel      | Email + candidate report page (marketing site)             |
| F-E-07 candidate report viewer | Candidate report page at `/report/[hmac]` (marketing site) |
| F-E-08 decline flow            | Decline button on install page                             |

---

## 3. Dashboard (F-D-\*)

### F-D-01 — SSO sign-in

**P0.** OIDC via Google, Microsoft, Okta, generic OIDC. Magic-link email fallback.

### F-D-02 — Dashboard home (reviewer)

**P0.** Landing page for reviewer role: flagged sessions queue (ordered by score, filtered by unresolved).

### F-D-03 — Session detail page

**P0.** Full signal timeline. Per-signal evidence viewer. Appeal display. Reviewer decision form.

**Acceptance:**

- Load p95 ≤ 500 ms.
- Evidence viewer renders structured JSON safely (no `innerHTML` of user data).
- Reviewer decision form requires confirmation for non-trivial decisions.

### F-D-04 — Interviewer post-session summary

**P0.** Minimal page for interviewer role: last N of their sessions, score, and one-click link to full report.

### F-D-05 — Session filters and search

**P0.** Filters: state, score range, date, interviewer, integration, appeal status. Keyword search on interviewer name, candidate email (hashed).

### F-D-06 — Appeal queue

**P0.** Queue of pending candidate appeals. Resolve with granted/denied decision and notes.

### F-D-07 — Manifest proposal UI

**P0.** Diff-view proposal: add/remove/modify entries. Two-reviewer approval required before publish.

### F-D-08 — Team management

**P0.** Invite, role change (admin/reviewer/interviewer), disable.

### F-D-09 — Integration management

**P0.** Create SDK tokens, rotate, revoke. Configure URL patterns. Test endpoint.

### F-D-10 — Billing and usage

**P0.** Current-period usage meter. Invoices. Plan management.

### F-D-11 — Settings: thresholds and notifications

**P0.** Per-org: score tier thresholds (with safe ranges), notification channels (email, Slack webhook, custom webhook).

### F-D-12 — Audit log viewer

**P1.** Reviewer-accessible audit log with filter/search.

### F-D-13 — Real-time live updates

**P1.** WebSocket-driven live updates for interviewer dashboard widget and reviewer queue during active sessions.

### F-D-14 — Data export

**P1.** CSV / Parquet export of session reports, signals, decisions. For customer BI use.

### F-D-15 — Dark mode

**P1.** Full dark-mode support across the app.

---

## 4. Session management (F-S-\*)

### F-S-01 — Create session (SDK)

**P0.** `POST /v1/sessions` — platform → Sentinel.

### F-S-02 — Create session (calendar)

**P0.** Calendar integration detects interview event → creates session automatically.

### F-S-03 — Session attach (extension)

**P0.** Helper pubkey registration; signed session token issuance.

### F-S-04 — Session lifecycle state machine

**P0.** Implement states in [`workflows.md`](workflows.md) §3.1 with proper transitions.

### F-S-05 — Session expiration

**P0.** After `expected_end + 10 min` or when DELETE called, session transitions to `ended` / `expired`. Further helper uploads rejected.

### F-S-06 — Session token refresh

**P1.** Pre-exp, helper requests refresh; new token issued if session still active.

### F-S-07 — Early termination by platform

**P0.** `DELETE /v1/sessions/:id` immediately transitions to `ended`; helper receives stop on next heartbeat.

---

## 5. Signal pipeline (F-SIG-\*)

### F-SIG-01 — Signal ingest endpoint

**P0.** `POST /v1/signals` — verify signature, validate schema, dedupe, persist, publish.

### F-SIG-02 — Signal validation

**P0.** JSON Schema enforced. Extra properties rejected. Unknown signal `kind` rejected.

### F-SIG-03 — Signal dedupe

**P0.** `(session_id, dedup_key)` uniqueness. Updates `last_seen` on duplicate; does not re-score.

### F-SIG-04 — Signal persistence

**P0.** Postgres `signals` partitioned by session_id hash.

### F-SIG-05 — Signal publish to NATS

**P0.** `signals.new` subject. At-least-once.

### F-SIG-06 — Per-session signal rate limit

**P0.** 30 signals/sec sustained, 60 burst. 429 on excess.

### F-SIG-07 — Archive to object storage

**P1.** After 90 days, move to S3 as signed Parquet; delete from Postgres.

---

## 6. Scoring (F-SC-\*)

### F-SC-01 — Weighted sum scoring

**P0.** Weights from signed scoring config. Per-kind + severity-modifier scheme.

### F-SC-02 — Running score maintenance

**P0.** Per-session; updated on each signal; persisted in `sessions.risk_score`.

### F-SC-03 — Tier computation

**P0.** `clean < 40 ≤ flag < 80 ≤ alert < 100 ≤ critical`. Thresholds configurable per-org.

### F-SC-04 — Threshold-crossed events

**P0.** On tier change, publish `scores.threshold_crossed`.

### F-SC-05 — Allowlist nullification

**P0.** Signals with `matched_allowlist: true` contribute weight=0.

### F-SC-06 — Appeal granted recomputation

**P0.** On granted appeal, affected signal weight → 0; session score recomputed; downstream events fired if tier changed.

### F-SC-07 — Stylometric sub-scorer

**P1.** Post-session, run stylometric classifier on per-answer audio (customer opt-in only). Emit `stylometric_score_high` signals for above-threshold answers.

### F-SC-08 — Scoring config hot-reload

**P0.** Config changes pick up within 60 s across the fleet without redeploy.

---

## 7. Manifest (F-M-\*)

### F-M-01 — TUF-style manifest distribution

**P0.** `root.json`, `targets.json`, per-version manifest files. HSM-signed.

### F-M-02 — Manifest proposal workflow

**P0.** Dashboard UI for proposing changes; diff view; two-reviewer approval.

### F-M-03 — Manifest publish

**P0.** On second approval: HSM-sign, upload to S3, update targets, invalidate CDN.

### F-M-04 — Manifest revocation

**P1.** Ability to mark a published manifest version as revoked; helpers refuse it.

### F-M-05 — Key rotation

**P1.** Rotate targets signing key via root-signed delegation.

### F-M-06 — Manifest testing

**P1.** Reviewer can "dry-run" a proposed manifest against a synthetic signal corpus to preview impact.

---

## 8. Calendar integrations (F-CAL-\*)

### F-CAL-01 — Google Calendar connect

**P0.** OAuth 2.0 flow; scope `calendar.events.readonly`; persist refresh token encrypted.

### F-CAL-02 — Microsoft Graph connect

**P0.** OAuth flow; scope `Calendars.Read`.

### F-CAL-03 — User-selective sync

**P0.** Admin chooses which users' calendars to sync (not org-wide by default).

### F-CAL-04 — Interview detection

**P0.** Heuristic rules: external attendee present + event duration in a plausible range + title keywords. Org-customizable.

### F-CAL-05 — Session auto-creation

**P0.** Detected interview → create session → email candidate.

### F-CAL-06 — Delta sync

**P0.** Use provider delta APIs where available; poll fallback every 5 min.

### F-CAL-07 — Cancelled event handling

**P0.** Cancelled calendar event → session transitions to `expired` before starting; no further email.

### F-CAL-08 — Apple Calendar (iCal feed)

**P2.** Support exported iCal URL ingestion.

---

## 9. Auth & authorization (F-A-\*)

### F-A-01 — Dashboard SSO

**P0.** OIDC. Supported: Google, Microsoft, Okta, generic OIDC.

### F-A-02 — SDK token issuance and rotation

**P0.** Dashboard-managed. SHA-256 hash stored; plaintext shown once on creation.

### F-A-03 — Candidate session token (JWT)

**P0.** RS256-signed. Short-lived. Bound to org + session + helper pubkey.

### F-A-04 — Role-based access control

**P0.** Roles: admin, reviewer, interviewer. Route guards in dashboard; scope check server-side.

### F-A-05 — SAML

**P2.** SAML IdP support for enterprise customers.

### F-A-06 — SCIM provisioning

**P2.** SCIM for automated user lifecycle.

### F-A-07 — Session management for dashboard users

**P0.** Cookie-based; 12h sliding renewal; explicit sign-out.

### F-A-08 — MFA

**P1.** TOTP MFA for admins; recoverable via email + backup codes.

---

## 10. Billing & usage (F-B-\*)

### F-B-01 — Metered usage recording

**P0.** Sessions and signals counted per billing period per org.

### F-B-02 — Plan enforcement

**P0.** Soft notifications at 90% of plan limit; plan-dependent behavior at 100%.

### F-B-03 — Stripe integration

**P0.** Monthly invoicing; payment method management via Stripe Customer Portal.

### F-B-04 — Plan changes

**P1.** Self-serve upgrade/downgrade mid-period with proration.

### F-B-05 — Annual contracts

**P1.** Off-Stripe annual billing for enterprise.

---

## 11. Observability (F-O-\*)

### F-O-01 — Structured JSON logs

**P0.** Loki-indexable. No PII. Common fields per [`architecture.md`](architecture.md).

### F-O-02 — OpenTelemetry tracing

**P0.** End-to-end trace from helper through scoring.

### F-O-03 — Prometheus metrics

**P0.** SLO metrics per [`architecture.md`](architecture.md) §9.3.

### F-O-04 — PagerDuty alerts

**P0.** Alerts for SLO breaches.

### F-O-05 — Grafana dashboards

**P0.** Per-service dashboards; business dashboard; customer-facing status page (signal ingest up / degraded / down).

### F-O-06 — Audit log

**P0.** Append-only; periodic signed snapshot.

### F-O-07 — Customer-facing status page

**P1.** `status.sentinel.example` with uptime history.
