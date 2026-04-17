# Detailed System Description

A narrative walkthrough of Sentinel. If [`architecture.md`](architecture.md) is "what the system is," this is "what happens when it runs."

This doc describes the **Option B** architecture: calendar-linked, helper-only, Supabase-backed. Browser extension is Phase 2 — see [`extension-design.md`](extension-design.md).

---

## Table of contents

1. One-paragraph summary
2. Actors and vocabulary
3. End-to-end narrative — happy path
4. Component responsibilities in prose
5. Failure modes and how the system responds
6. Timing characteristics
7. Idempotency and retries
8. What happens when components fail

---

## 1. One-paragraph summary

A hiring company signs up to Sentinel. Interviewers connect their calendar; from that point, Sentinel knows when their interviews happen. A few minutes before each interview, the candidate receives a link. They click it, follow a short install flow for a browser extension and a native helper (a signed Rust binary). During the interview, the helper runs on their machine and emits signals to the Sentinel backend — metadata about suspicious windows, audio capture sessions, or known cheating-tool signatures. The backend scores those signals and produces a risk report visible to the interviewer and, post-session, to the candidate. A human integrity reviewer resolves any flagged sessions. The hiring team uses the report as one input into their own hiring decision. Sentinel never makes the hiring decision.

## 2. Actors and vocabulary

### Actors

| Actor                  | What they do                                                                                              |
| ---------------------- | --------------------------------------------------------------------------------------------------------- |
| **Candidate**          | Person being interviewed. Installs the helper before their interview. Sees their own post-session report. |
| **Interviewer**        | Conducts the interview. Gets post-session flag summary.                                                   |
| **Integrity Reviewer** | Internal to the hiring org. Reviews flagged sessions; makes call on whether a signal was a real concern.  |
| **Platform Admin**     | Manages their org's Sentinel account — team, billing, integrations, settings.                             |
| **Sentinel Ops**       | Sentinel company internal — manifest publishing, customer support.                                        |

### Nouns

- **Session** — one interview, with a defined start and end. A session has one candidate, one or more interviewers, and zero or more signals.
- **Signal** — a single detection-relevant observation. Has a `kind`, a `severity`, an `evidence` payload, and a signature.
- **Score** — a session's running numeric risk score, computed by the scoring service.
- **Tier** — a categorical label derived from the score: `clean | flag | alert | critical`.
- **Manifest** — the signed allowlist/denylist distributed to helpers.
- **Appeal** — a candidate's response to a specific signal they think is a false positive.
- **Review** — an integrity reviewer's decision on a flagged session.

## 3. End-to-end narrative — happy path

Setup. A hiring company signs up to Sentinel, picks a plan, connects their Google Workspace SSO, invites their team. Their admin connects the Google Calendar integration and grants read access to interviewer calendars. Sentinel begins receiving a trickle of calendar events — interview invites.

Scheduling. An interviewer at the hiring company books a Google Meet for Thursday at 2 PM with a candidate. The Sentinel calendar integration sees the event, notices the candidate's email, and decides this looks like an interview (configurable heuristic: invitee is external, subject contains a keyword, or explicitly tagged). Sentinel creates a pending session in its database, generates a candidate session token, and emails the candidate 24 hours before the event with a one-click link: _"You have an interview with Example Corp. on Thursday at 2 PM. Please install Sentinel before the call — this takes about a minute."_

Candidate install. The candidate clicks. The link opens the Sentinel-hosted install page on the marketing site that:

1. Shows a plain-language disclosure of what Sentinel collects. The candidate reads through it — camera: no, microphone: no, screen contents: no, window and process metadata during the interview window: yes. Scroll-gated so the candidate must reach the bottom.
2. Detects their OS and offers the matching helper download (signed `.pkg` for macOS, signed `.msi` for Windows).
3. The candidate runs the installer. macOS prompts for Screen Recording permission once. Windows asks UAC for the installer only.
4. The installer registers a tray/menubar app and writes the session token into the OS keychain (macOS) or DPAPI-wrapped storage (Windows).
5. The helper tray app shows a status: _"Sentinel ready. Your interview starts Thursday at 2 PM."_

The candidate finishes in about 90 seconds.

Interview starts. At 1:55 PM Thursday, the helper's tray app reminds the candidate that the interview window is about to open. At 1:58 PM the candidate joins the Google Meet link. The helper, aware of the session window from its stored token, transitions from idle to pre-flight. It verifies its own binary signature, pulls the latest signed manifest from Supabase Storage, and runs an initial scan — is anything already running that would be flagged? In this candidate's case, no.

The helper moves to active. Every 2 seconds, it enumerates OS-level state: top-level visible windows, their content-protection flags, active audio sessions, custom URL scheme registrations for known tools, running processes. It compares each against the manifest's allowlist and denylist. Most enumerations produce nothing — the candidate has a normal dev environment running. Signals aren't emitted for nothing.

Normal interview. The interviewer asks technical questions. The candidate answers. Every 10 seconds the helper sends a heartbeat to the Supabase Edge Function. Every 30 minutes it refreshes its manifest. The tray app shows _"Sentinel active — no concerns."_ The candidate can click it to see the live session report, which is empty.

Interview ends. At 2:45 PM the interview ends. The tray app shows _"Session complete. No concerns detected. [Open your report]."_ The helper sends a final `session_end` signal to `signals-ingest` and transitions to idle. Until the next session, the helper does nothing.

Server side. The interviewer's email inbox has a Sentinel message by 2:46 PM: _"Interview with [candidate] — risk score 0. No signals."_ The interviewer conducts their normal rubric evaluation, submits their hiring feedback to their ATS. Sentinel had no influence on that decision other than confirming no integrity concern. That's the happy path.

## 3a. End-to-end narrative — flagged path

Same setup, different candidate. This candidate, unknown to Sentinel, has installed a purpose-built interview-assistance tool on their machine. The tool uses `setContentProtection(true)` on Windows and captures system audio via WASAPI loopback.

Install. Candidate goes through the same install flow, grants permissions. Pre-flight scan runs and finds a protected window belonging to a denylisted bundle. The helper emits a **pre-session** warning to the backend: _"a known cheating tool is running on this candidate's machine even before the interview started."_ The candidate gets a banner in the extension: _"We've detected a known interview-assistance tool running on your system. For this interview to be considered valid, please close it before the meeting starts."_

The candidate has a choice. If the tool's rationale is legitimate (say, a password manager triggered a false positive), they can appeal inline. If it's a real cheating tool, they know they've been caught and either close it or proceed anyway.

During interview (assume candidate proceeds). Window still flagged. Audio loopback also detected — a non-meeting-client process is using WASAPI loopback. Both signals hit the backend. Scoring adds +80 (protected window) + +70 (audio loopback) = +150. The session tier flips to `critical`. A webhook fires to the interviewer's Slack: _"Critical integrity concern in session with <candidate>."_

Interviewer sees the flag mid-call. Their dashboard (if open in another tab or monitor) updates live via Supabase Realtime. They have two options their org configured in advance: (a) finish the interview and flag it for integrity review post-session, or (b) pause and ask the candidate about it. Most orgs choose (a) — the interviewer continues, pretends they haven't seen the flag, completes the rubric normally.

Post-session. Interviewer gets the full report. Integrity reviewer at the hiring org opens the session page. Sees the timeline:

```
13:58  helper pre-flight: 1 concern detected — protected window matched denylist entry "bundle_id:com.example.cheatingapp"
14:02  audio loopback session detected — process "Example Tool" is loopback-capturing system audio
14:04  heartbeat OK
14:21  stylometric score high on behavioral answer
...
15:30  session end
```

Full evidence for each signal is one click away. The reviewer decides: _confirmed integrity concern, update denylist with new variant observed, notify hiring manager._ They file the decision. The hiring team sees Sentinel's report, makes their own call. Sentinel did not reject the candidate — the hiring team did, with Sentinel's evidence as one input.

Candidate post-session. The candidate also sees the report via their emailed link. They can appeal any signal. Successful appeals (a real false positive, like a password manager) remove the signal from the score and update the allowlist.

## 4. Component responsibilities in prose

### 4.1 The helper

A small Rust binary. Its only reason to exist is to enumerate OS-level state during an active interview session and emit signed signal reports. When it starts, it has three jobs before it can do anything else: verify its own binary signature, fetch a valid session token, and refresh the signed manifest of what to flag.

The helper is on-demand. When the extension connects over native messaging, the helper launches; when the extension disconnects or the session ends, the helper exits. It does _not_ run in the background. It does _not_ auto-start on boot. Its process is visible in the OS's process list with a clear name. Candidates who check — and some do — see exactly what they'd expect.

Inside the session, it runs a 2-second poll loop. Each tick it asks the OS a narrow set of questions:

- _What top-level visible windows exist? For each, what's its content-protection flag?_
- _What audio sessions are active? For each, which process owns it and what's its sharing configuration?_
- _What custom URL schemes are registered? (lower frequency — every 30 s)_
- _Is anything in the running-process list matching a known-bad signature?_

Answers go through the allowlist. If a signal survives, it's queued for emission. Every ~5 s the helper flushes its queue as a signed HTTPS POST to the Sentinel backend.

### 4.2 The dashboard

A React SPA that serves four audiences with four different UIs:

- **Interviewers** see a minimal widget — post-session summary, live status if enabled.
- **Integrity reviewers** see the full session timeline, evidence, appeal queue, review workflow.
- **Admins** see team, billing, integrations, scoring thresholds, notification prefs.
- **Sentinel ops** (on a separate subdomain) see customer-support tools and manifest publishing workflow.

All four are the same React app behind role-based route guards.

### 4.3 The backend (Supabase + two external services)

The backend is small and Supabase-backed. See [`architecture.md`](architecture.md) §3-4 for the component map.

**Edge Functions (Deno, running on Supabase):**

- `session-create` — SDK and calendar-linked session creation.
- `session-attach` — helper pubkey registration; mints the helper session JWT.
- `signals-ingest` — verifies ed25519 signatures, schema-validates, inserts.
- `heartbeat` — liveness ping.
- `signals-score` — invoked by Postgres trigger; computes running score; inserts threshold events.
- `manifest-serve` — returns signed manifest.
- `calendar-sync` — pg_cron invokes every 5 min; discovers interviews.
- `candidate-report` — HMAC-authenticated public page.
- `appeal-submit` — candidate appeal endpoint.

**Postgres (Supabase-managed):** holds everything transactional — organizations, users, sessions, signals, reviews, appeals, manifests, audit log. RLS enforces tenant isolation. Triggers compute scores inline. Partitioning on `signals` by hash of `session_id`.

**Realtime (Supabase Realtime):** dashboard subscribes to session rows and signals rows with RLS-filtered subscriptions. Replaces the NATS pub/sub of the earlier design.

**Storage (Supabase Storage, S3-compatible):** helper binaries (per version, per OS), signed manifests, optional audio blobs, archived signals (Parquet after 90 days).

**Custom services outside Supabase:**

- **Manifest worker** (Deno on Fly.io) — polls `manifests` table for `approved` rows, HSM-signs, writes to Supabase Storage, updates TUF targets.json. Runs outside Supabase because it needs HSM access.
- **Stylometric service** (Python + FastAPI on Fly.io GPU machines) — post-session audio scoring. Calls back into the pipeline via a dedicated Edge Function.

## 5. Failure modes and how the system responds

### 5.1 Helper crashes mid-session

The heartbeat (every 10 s) stops arriving at the backend. After 60 s of no heartbeat, the session transitions to `inactive` — further signal uploads are rejected. The interviewer dashboard widget shows a yellow state: _"Helper stopped responding."_ That yellow state is itself a signal — it's logged and influences the reviewer's post-session judgment.

Helper recovery on restart: if the extension is still connected, it re-initiates the native messaging handshake and the helper comes back with the same session token. If the session is still within its validity window, it resumes. If not, it's over.

### 5.2 Network partition candidate-side

Helper can't reach the backend. It buffers signals on local disk (encrypted, in `%USERDATA%/Sentinel/queue/`) and retries with exponential backoff, capped at 10 minutes of buffered data. On reconnection it flushes the buffer. If the session ends before reconnection, buffered signals are flushed on next launch.

### 5.3 Backend service failure

**Signal service down.** API gateway returns 503. Helpers retry with backoff and buffer. When signal-svc comes back, the backlog drains. No signals are lost as long as helpers reconnect within their buffer window.

**Scoring service down.** NATS retains messages; when scoring-svc comes back, it catches up. Dashboard shows slightly stale scores during the outage — displayed with a warning.

**Postgres primary failure.** Aurora failover to replica, ~30 s. Signal writes queue up (via NATS) and drain after recovery.

**Manifest service down.** Helpers use their cached manifest. After 24 h of no refresh, they emit `manifest_stale` as a signal and continue operating on the cached version.

### 5.4 Clock skew

Helper's `agent_time` and server time are compared. Up to 5 min skew is tolerated; beyond that, signals are rejected and the helper logs a `clock_skew_detected` signal. This would be unusual; the helper uses the OS time which for most users is NTP-synced.

### 5.5 Token expiry mid-session

Session token has an explicit `exp`. As `exp` approaches, the helper requests a refresh from the session service. If refresh fails (e.g., the interview is over), helper stops emitting and the session ends cleanly.

### 5.6 Candidate declines to install

Sentinel-hosted install page has a "Decline" button. This records `candidate_declined_install` as a first-class signal. The interviewer is notified. The hiring team decides what to do (most do _not_ make this an auto-rejection — the reasons a candidate might decline are varied).

## 6. Timing characteristics

Approximate. See [`architecture.md`](architecture.md) §7.3 for latency budgets.

| Event                                                      | Typical duration                 |
| ---------------------------------------------------------- | -------------------------------- |
| First-time candidate install (from email click to "ready") | 60 – 120 s                       |
| Repeat candidate session start (helper already installed)  | 2 – 5 s                          |
| Helper pre-flight scan                                     | 2 s                              |
| Signal poll interval                                       | 2 s                              |
| Helper → backend upload round trip                         | 80 ms (p50)                      |
| Score update propagated to dashboard                       | 200 – 500 ms                     |
| Threshold-crossed webhook fires                            | within 5 s of crossing           |
| Post-session report ready after end                        | ≤ 30 s                           |
| Stylometric post-session scoring complete                  | 30 – 120 s depending on duration |

## 7. Idempotency and retries

- **Signal POSTs** are idempotent — dedupe by `(session_id, dedup_key)`. Helper retries are safe.
- **Session create** — not idempotent by default, but the SDK accepts an optional `idempotency_key` header so platforms can retry safely.
- **Webhooks** — at-least-once delivery with exponential backoff. Consumers should dedupe on the event `id`.
- **Calendar sync** — idempotent; events are upserted by provider event id.

## 8. What happens when components fail

Matrix form:

| Component        | If it fails             | Graceful degradation?                          | User-visible effect                                  |
| ---------------- | ----------------------- | ---------------------------------------------- | ---------------------------------------------------- |
| Helper           | Exits / crashes         | Heartbeat timeout → session marked inactive    | Yellow widget on dashboard                           |
| Extension        | Disconnects from helper | Helper exits cleanly                           | Candidate sees "helper stopped" banner               |
| Dashboard        | Outage                  | —                                              | Dashboard unreachable; reports still being collected |
| API gateway      | Outage                  | Everything downstream unreachable              | Helpers buffer; candidates can't attach new sessions |
| Signal service   | Outage                  | Helpers retry + buffer                         | Scores appear late                                   |
| Scoring service  | Outage                  | NATS retains messages                          | Scores appear late                                   |
| Manifest service | Outage                  | Helpers use cached manifest                    | Detection continues                                  |
| Postgres primary | Failover                | 30 s unavailability                            | Ingest briefly blocked                               |
| NATS             | Outage                  | Signals can still write to DB; scoring delayed | Scores appear late                                   |
| Stylometric      | Outage                  | Behavioral scoring delayed                     | Behavioral signals appear later                      |

The rule: **a subsystem outage degrades timeliness but doesn't lose data, and never forces an automated hiring action.**
