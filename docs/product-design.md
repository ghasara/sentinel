# Interview Integrity — Product Design Document

**Working product name in this doc:** _Sentinel_ (placeholder — replace with the real brand).

> **Note on pivot.** Launch scope is **helper + dashboard + marketing site** on **Supabase**. Browser extension is Phase 2 ([`extension-design.md`](extension-design.md), [`architecture.md`](architecture.md) ADR-016). Calendar-linked delivery replaces tab-linked. Where this original doc discusses the extension as in launch scope, treat that as Phase 2.

**Scope.** End-to-end design of a single product that detects covert AI-assistance overlays during live technical interviews. Composition: **native helper + dashboard + marketing site**, Supabase-backed. One product, one brand, one signal schema, one auth model.

**Companion docs.**

- [threat-analysis.md](threat-analysis.md) — threat being detected.
- [detection-signals.md](detection-signals.md) — per-signal detection logic.
- [architecture.md](architecture.md) — current architecture (supersedes §3 of this doc).
- [development-plan.md](development-plan.md) — phased build roadmap.
- This doc — product strategy, personas, flows, roadmap.

**Document status.** Design, not implementation. Schemas, API shapes, and flows are intended to be precise enough to implement against. Languages and libraries are recommendations, not prescriptions.

---

## Table of contents

1. Product overview
2. Personas and user flows
3. System architecture
4. Component: Sentinel Dashboard (web SaaS)
5. Component: Sentinel Extension (browser)
6. Component: Sentinel Helper (native binary)
7. Signal schema and pipeline
8. Scoring engine
9. Auth, sessions, and tokens
10. Data model (Postgres)
11. Public API surface
12. Privacy & trust implementation
13. Deployment & infrastructure
14. Observability, SLOs, incident response
15. Security model
16. Rollout, phasing, and roadmap
17. Open decisions

---

## 1. Product overview

### 1.1 One-line pitch

Real-time interview integrity scoring. Catches covert AI-assistance overlays through OS-level signals, then combines with timing and stylometric analysis to produce a per-session risk report for the hiring team.

### 1.2 Value proposition by persona

- **Interview platforms** (CoderPad, HackerRank, and similar) — embed Sentinel via SDK to add an integrity layer to their existing product.
- **Hiring operations teams** — use Sentinel standalone alongside their existing interview platform; get risk-scored session reports post-interview.
- **Security-conscious hiring functions** (fintech, defense, cleared roles) — Enterprise variant with MDM-pushed helper on company-managed laptops.

### 1.3 Product boundaries

| In scope                                  | Out of scope                                       |
| ----------------------------------------- | -------------------------------------------------- |
| Window-flag enumeration                   | Reading other apps' memory                         |
| Audio capture session introspection       | Screenshotting the candidate's screen              |
| Process signer & bundle-id identification | Keystroke logging                                  |
| Latency and stylometric scoring           | Automated hiring decisions                         |
| Risk dashboard for human review           | Candidate behavioral profiling outside the session |
| Appeal / review workflow                  | Blocking the candidate mid-interview               |

### 1.4 Non-negotiable product principles

These are not marketing — they're constraints on every design decision in this document:

1. **Metadata only.** The helper never reads window contents, file contents, or keystrokes.
2. **Scope-locked.** The helper runs only during server-authenticated sessions. It exits when the session ends.
3. **Human-in-the-loop.** No automated rejections. Every flag is reviewed by a human before any hiring impact.
4. **Candidate transparency.** Candidate sees what's collected, can view their own signal report, can appeal.
5. **Open detection logic.** The detection rules (window-flag checks, signal types, scoring weights) are published. Allowlist/denylist manifests are published in redacted form. Only the proprietary stylometric model weights are closed.
6. **Reproducible builds.** Helper binaries are reproducibly built and code-signed so candidates can verify them.

## 2. Personas and user flows

### 2.1 Personas

| Persona                | Description                                                                                | Primary surface                                                                   |
| ---------------------- | ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------- |
| **Candidate**          | Person being interviewed. Doesn't want a bad experience.                                   | Extension install page, in-tab status indicator, post-session report download.    |
| **Interviewer**        | Technical interviewer. Wants signal without friction.                                      | Dashboard widget embedded in their interview platform, post-session flag summary. |
| **Integrity Reviewer** | Hiring-ops or security team member. Reviews flagged sessions.                              | Full Sentinel dashboard, appeal handling, manifest management.                    |
| **Platform Admin**     | Customer org admin (e.g. company hiring lead). Manages billing, integrations, team access. | Dashboard admin pages.                                                            |
| **Sentinel Ops**       | Our internal team. Manages signed manifests, signal classifier updates, customer support.  | Ops console (separate subdomain).                                                 |

### 2.2 End-to-end candidate flow

```
 Step                                             Actor        Surface
 ─────────────────────────────────────────────────────────────────────
 1. Interview invite email arrives                 Candidate    Email
 2. Clicks interview link, opens platform tab      Candidate    Browser
 3. Platform loads, Sentinel SDK detects           Extension    Content script
    interview context, shows pre-check panel
 4. Candidate reads disclosure, clicks "Install    Candidate    Disclosure modal
    integrity helper"
 5. Extension install redirect (if not installed)  Candidate    Chrome Web Store
 6. Extension installed, prompts native helper     Extension    Chrome native-
    install                                                      messaging flow
 7. Helper installer downloads (signed pkg/msi)    Candidate    OS installer
 8. Candidate runs installer, grants Screen        Candidate    OS dialogs
    Recording permission (macOS) / UAC prompt
    (Windows) for the one-time install
 9. Helper launches, pairs with extension via      Helper       Runs locally
    native messaging, registers session
 10. Pre-flight check runs: any red flags in      Helper       ~2 seconds
    current state?
 11. Status shows green: "Integrity helper         Extension    In-tab indicator
    active"
 12. Interview proceeds normally                  Candidate    Platform UI
 13. Helper emits signals every 2s during         Helper       HTTPS to
    active session                                              Sentinel server
 14. Interview ends, session token expires        Server       Heartbeat stop
 15. Helper exits and un-registers                Helper       Auto-exit
 16. Candidate sees "Session complete. [View      Extension    Post-session
    your report]"                                                panel
```

Critical UX measurements: total time from step 2 to step 12 must be **≤ 90 seconds** for a first-time install, **≤ 5 seconds** for repeat use.

### 2.3 Interviewer flow

```
1. Interviewer joins interview in their normal platform (no Sentinel UI).
2. (Optional) Platform embeds a small status widget: "Sentinel active · score so far: 12".
3. Interview ends.
4. Within ≤ 30s of session end, interviewer receives a summary:
   - Overall risk score (color-coded).
   - Top 3 signals (if any).
   - Link to full session report.
5. If score ≥ 40, interviewer is prompted to file a structured note
   before submitting their own rubric.
```

### 2.4 Integrity reviewer flow

```
1. Dashboard landing page: queue of flagged sessions, sorted by score.
2. Open a session → full signal timeline.
3. See each signal with its evidence (JSON, visualizations).
4. See candidate's appeal (if any).
5. Mark session: Confirmed integrity concern / False positive / Inconclusive.
6. Decision feeds back into:
   - Internal allowlist/denylist (if it was a false positive on a
     legitimate app's signature).
   - Hiring platform (Sentinel reports finding — hiring team decides).
```

### 2.5 Candidate appeal flow

```
1. Candidate opens their post-session report.
2. Each signal is explained in plain English, with the specific evidence.
3. "Appeal this signal" button next to each.
4. Candidate writes a response ("That's 1Password unlocking — here's
   a screenshot of my 1Password subscription").
5. Appeal is routed to Integrity Reviewer.
6. Resolution is binding: a successful appeal removes the signal
   from the session score and may update the allowlist.
```

## 3. System architecture

### 3.1 Component map

```
 ┌─────────────────────────────────────────────────────────────────────────────┐
 │                                CANDIDATE ENDPOINT                            │
 │                                                                              │
 │   ┌────────────────────┐  native messaging   ┌──────────────────────────┐    │
 │   │ Sentinel Extension │◄───────────────────►│  Sentinel Helper         │    │
 │   │ (Chrome/Edge/FF)   │                     │  (Rust, signed binary)   │    │
 │   └──────────┬─────────┘                     └──────────┬───────────────┘    │
 │              │                                          │                    │
 │              │ DOM                                      │ HTTPS              │
 │              ▼                                          │ (signals)          │
 │   ┌────────────────────┐                                │                    │
 │   │ Interview Platform │                                │                    │
 │   │ (CoderPad, etc.)   │                                │                    │
 │   └──────────┬─────────┘                                │                    │
 │              │                                          │                    │
 └──────────────┼──────────────────────────────────────────┼────────────────────┘
                │                                          │
                │ Sentinel SDK                             │
                │ (WebSocket + HTTPS)                      │
                ▼                                          ▼
 ┌─────────────────────────────────────────────────────────────────────────────┐
 │                                SENTINEL BACKEND                              │
 │                                                                              │
 │   ┌─────────────┐   ┌──────────────┐   ┌──────────────┐   ┌────────────┐     │
 │   │  API GW     │──►│ Session svc  │──►│ Signal svc   │──►│ Scoring    │     │
 │   │ (HTTP/WS)   │   │              │   │              │   │ svc        │     │
 │   └─────┬───────┘   └──────┬───────┘   └──────┬───────┘   └─────┬──────┘     │
 │         │                  │                  │                 │            │
 │         │                  ▼                  ▼                 ▼            │
 │         │          ┌────────────────────────────────────────────┐            │
 │         │          │                 Postgres                   │            │
 │         │          └────────────────────────────────────────────┘            │
 │         │                                                                    │
 │         │          ┌──────────────────┐   ┌───────────────────┐              │
 │         ├─────────►│ Manifest service │   │ Stylometric model │              │
 │         │          │ (TUF-signed)     │   │ (inference svc)   │              │
 │         │          └──────────────────┘   └─────────▲─────────┘              │
 │         │                                           │                        │
 │         │          ┌──────────────────┐             │                        │
 │         └─────────►│ Dashboard (SPA)  │             │                        │
 │                    │ + Ops console    │─────────────┘                        │
 │                    └──────────────────┘                                      │
 │                                                                              │
 └─────────────────────────────────────────────────────────────────────────────┘
```

### 3.2 Component responsibilities (one-liners)

- **Sentinel Helper** — OS-level signal collection on the endpoint.
- **Sentinel Extension** — in-browser glue between the interview tab and the helper.
- **Interview Platform** — not owned by us; embeds our SDK.
- **API Gateway** — authn, rate limiting, routing. Terminates mTLS from helper + bearer-token from SDK.
- **Session service** — creates and expires session tokens.
- **Signal service** — ingests signals, validates, writes to Postgres.
- **Scoring service** — consumes signals, maintains per-session running score, emits threshold events.
- **Manifest service** — serves signed allowlist/denylist manifests.
- **Stylometric inference service** — separate GPU-backed service for verbal-answer scoring.
- **Dashboard** — web SPA for interviewers, reviewers, admins.
- **Ops console** — internal tooling.

### 3.3 Language choices

| Component                   | Recommended               | Why                                                                                                     | Acceptable alt                                 |
| --------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Helper                      | Rust                      | Cross-compiles cleanly, no runtime, small signed binary, good FFI to `user32` / `CoreFoundation` / X11. | C++ (bigger toolchain), Go (bigger binaries)   |
| Extension                   | TypeScript (MV3)          | Industry standard.                                                                                      | —                                              |
| SDK (in interview platform) | TypeScript                | Same.                                                                                                   | —                                              |
| Backend services            | Go or TypeScript (Node)   | Pick one and stick; both are fine.                                                                      | Rust if you want one language across the stack |
| Dashboard                   | TypeScript + React        | —                                                                                                       | —                                              |
| Stylometric inference       | Python (FastAPI, PyTorch) | Standard ML serving stack.                                                                              | Go with ONNX runtime for production            |

## 4. Component: Sentinel Dashboard (web SaaS)

### 4.1 Pages / routes

| Route                            | Who       | Purpose                                     |
| -------------------------------- | --------- | ------------------------------------------- |
| `/`                              | unauth    | Marketing; login                            |
| `/login`                         | unauth    | OAuth (Google/Okta/GitHub) + email link     |
| `/dashboard`                     | auth      | Org's active session queue                  |
| `/sessions`                      | auth      | Historical session list, filters            |
| `/sessions/:id`                  | auth      | Per-session full report                     |
| `/sessions/:id/appeal/:appealId` | auth      | Appeal review                               |
| `/manifests`                     | reviewer  | Allowlist / denylist view + propose updates |
| `/team`                          | admin     | Team member management                      |
| `/billing`                       | admin     | Plan + usage                                |
| `/integrations`                  | admin     | Embed keys, platform SDK config             |
| `/settings`                      | admin     | Scoring thresholds, notification prefs      |
| `/candidate/report/:token`       | candidate | Read-only post-session report               |
| `/candidate/appeal/:token`       | candidate | Appeal submission                           |

### 4.2 Key dashboard screens

**Session detail page** — the core reviewer surface.

```
┌──────────────────────────────────────────────────────────────┐
│ Session #7a3e92                          Risk score: 145 🔴  │
│ Candidate: jdoe@example.com  •  Role: Senior SWE             │
│ Started: 2026-04-17 09:00  •  Duration: 52m                  │
├──────────────────────────────────────────────────────────────┤
│  TIMELINE                                                    │
│                                                              │
│  09:02  🟢  Helper heartbeat: OK                             │
│  09:04  🟢  Window enumeration: no flags                     │
│  09:12  🔴  Protected window detected                    +80 │
│              bundle_id: com.electron.interviewAlly           │
│              signer: Developer ID — redacted                 │
│              [View evidence] [Mark as false positive]        │
│  09:14  🟡  Audio loopback by non-meeting client         +70 │
│              process: Interview Ally.app                     │
│              [View evidence]                                 │
│  09:23  🟡  Response latency bimodality p=0.003          +30 │
│              [View baseline chart]                           │
│  09:51  🟢  Session ended cleanly                            │
├──────────────────────────────────────────────────────────────┤
│ APPEAL FROM CANDIDATE                                        │
│ "Not submitted"                                              │
├──────────────────────────────────────────────────────────────┤
│ REVIEWER DECISION                                            │
│  ◯ Confirmed integrity concern                               │
│  ◯ False positive — update allowlist                         │
│  ◯ Inconclusive                                              │
│  [ Notes _____________________________________ ]             │
│  [ Submit ]                                                  │
└──────────────────────────────────────────────────────────────┘
```

**Manifest page** — view what's currently on the allowlist/denylist. Proposed changes go through a 2-reviewer approval before the signed manifest is rebuilt.

### 4.3 Dashboard notifications

- Email digest (daily): summary of flagged sessions.
- Real-time: Slack/Teams webhook when a session score ≥ 100.
- Per-interviewer post-session email: "Your session is available. Score: X."

## 5. Component: Sentinel Extension (browser)

### 5.1 Responsibilities (and non-responsibilities)

**Yes:**

- Detect interview tab via URL pattern configured per customer.
- Mint session token with the Sentinel backend.
- Spawn / communicate with the helper via native messaging.
- Render the pre-interview disclosure modal.
- Render the in-tab status indicator.
- Render the post-session summary.
- Serve as candidate's view into their own session.

**No:**

- Run any detection logic itself.
- Read DOM content of the interview page (beyond detecting that it's an interview).
- Capture any audio, video, screenshots, or keystrokes.

### 5.2 Manifest v3

```json
{
  "manifest_version": 3,
  "name": "Sentinel Integrity",
  "version": "1.0.0",
  "description": "Real-time integrity checks for remote technical interviews.",
  "permissions": ["nativeMessaging", "storage", "alarms"],
  "host_permissions": ["https://api.sentinel.example/*"],
  "optional_host_permissions": ["https://*.coderpad.io/*", "https://*.hackerrank.com/*"],
  "content_scripts": [
    {
      "matches": ["<configured_per_customer>"],
      "js": ["content.js"],
      "run_at": "document_idle"
    }
  ],
  "background": { "service_worker": "sw.js" },
  "action": { "default_popup": "popup.html" }
}
```

Narrow permissions on purpose. `host_permissions` only covers our own backend; interview-platform matchers are `optional_host_permissions` and requested per-customer.

### 5.3 Native messaging host registration

At helper install time, write the native-messaging host manifest:

**macOS:** `~/Library/Application Support/Google/Chrome/NativeMessagingHosts/com.sentinel.helper.json`

```json
{
  "name": "com.sentinel.helper",
  "description": "Sentinel integrity helper",
  "path": "/Library/Application Support/Sentinel/helper",
  "type": "stdio",
  "allowed_origins": ["chrome-extension://<ext-id>/"]
}
```

**Windows:** registry key `HKCU\Software\Google\Chrome\NativeMessagingHosts\com.sentinel.helper` pointing to a JSON file at `%LOCALAPPDATA%\Sentinel\native-messaging.json`.

Same schema. `allowed_origins` pins to the specific extension id — other extensions cannot talk to the helper.

### 5.4 Extension ↔ helper protocol (native messaging)

Chrome's native messaging is length-prefixed JSON over stdio. Each message is 4-byte native-endian length + UTF-8 JSON.

**Messages from extension to helper:**

```typescript
type ExtToHelper =
  | { type: 'start_session'; session_token: string; api_base: string }
  | { type: 'stop_session' }
  | { type: 'ping' }
  | { type: 'request_status' };
```

**Messages from helper to extension:**

```typescript
type HelperToExt =
  | { type: 'session_started'; helper_version: string; os: 'macos' | 'windows' | 'linux' }
  | { type: 'session_stopped' }
  | { type: 'status'; state: 'idle' | 'pre_flight' | 'active' | 'error'; last_report_ts?: string }
  | { type: 'error'; code: string; message: string }
  | { type: 'pong' };
```

Note: detection signals themselves go **helper → Sentinel backend directly** over HTTPS, not through the extension. The extension is only a control channel. This means the extension can't tamper with signals, and compromising the extension doesn't compromise signal integrity.

### 5.5 Extension UI

Three surfaces:

1. **Pre-interview modal** (content script injected into interview tab):
   - Plain-language disclosure of what Sentinel checks.
   - Link to our detection logic (open source), privacy policy, source-code signature.
   - Buttons: `Install helper` / `Already installed, start session` / `Decline and notify interviewer`.

2. **In-tab status pill** (bottom-right corner):
   - 🟢 `Integrity helper active` or 🟡 `Signal flagged` or 🔴 `Helper not responding`.
   - Click → popup with live state + "view session so far" link.

3. **Post-session panel**:
   - Summary: score, number of signals, link to full report.
   - "Download your raw signal report (JSON)" — candidate's right-of-review artifact.

## 6. Component: Sentinel Helper (native binary)

### 6.1 Design constraints

- Total binary size ≤ 5 MB per platform.
- Single statically-linked executable. No external runtime dependencies.
- Reproducible build from pinned toolchain + pinned dependencies.
- Code-signed with Sentinel's Developer ID (macOS) / Authenticode (Windows).
- Open source, on GitHub, with signed release artifacts.
- No elevated privileges beyond what the install-time one-off permission grants.
- User-mode only. No kernel driver.

### 6.2 Process lifecycle

```
install  → at installer time, write native-messaging manifest, add launch agent/service
launch   → idle state (no work), waits for extension to open stdin pipe
paired   → extension sends start_session; helper validates token, enters active state
active   → enumerate signals every 2s, post reports, heartbeat every 10s
stopping → extension sends stop_session (or session token expires);
           helper flushes queue, exits within 2s
```

The helper is **not** a persistent background service. It's launched on demand by Chrome's native-messaging mechanism when the extension first calls `connectNative`. When the extension disconnects or tells it to stop, it exits.

Rationale: candidates resent always-running monitors. On-demand launch + explicit session scope materially improves trust.

### 6.3 Module layout (Rust)

```
sentinel-helper/
├── Cargo.toml
├── src/
│   ├── main.rs                  # native-messaging stdio loop
│   ├── session.rs               # session state machine
│   ├── native_msg.rs            # protocol codec
│   ├── signal/
│   │   ├── mod.rs               # Signal, SignalKind, SignalEvidence
│   │   ├── emitter.rs           # batch + sign + HTTPS upload
│   │   ├── allowlist.rs         # manifest cache + signature verify
│   │   └── heartbeat.rs
│   ├── platform/
│   │   ├── mod.rs               # trait Platform {...}
│   │   ├── windows/
│   │   │   ├── mod.rs
│   │   │   ├── windows_enum.rs  # EnumWindows + GetWindowDisplayAffinity
│   │   │   ├── audio_enum.rs    # IAudioSessionManager2
│   │   │   └── signing.rs       # Authenticode signer resolution
│   │   ├── macos/
│   │   │   ├── mod.rs
│   │   │   ├── windows_enum.rs  # CGWindowListCopyWindowInfo
│   │   │   ├── audio_enum.rs    # CoreAudio device + TCC
│   │   │   └── signing.rs       # codesign team-id resolution
│   │   └── linux/
│   │       └── ...
│   └── http.rs                  # reqwest client to Sentinel API
└── tests/
    └── ...
```

### 6.4 Signal collection loop (pseudocode)

```rust
loop {
    let tick = Instant::now();
    if !session.is_active() { break; }

    let signals = platform::collect_signals(&allowlist_cache)?;
    for sig in signals {
        emitter.enqueue(sig);
    }

    emitter.flush_if_due().await?;
    heartbeat.send_if_due().await?;

    let elapsed = tick.elapsed();
    if elapsed < COLLECT_INTERVAL {
        tokio::time::sleep(COLLECT_INTERVAL - elapsed).await;
    }
}
```

`COLLECT_INTERVAL = 2s`. Emitter batches and flushes every 5s or 50 signals, whichever first. Heartbeat every 10s.

### 6.5 Per-platform collectors

See [detection-tool.md §3](detection-tool.md) for the full signal list. In this doc, we just note the module boundaries:

- `platform::Platform` trait with `fn collect_signals(&AllowlistCache) -> Vec<Signal>`.
- Each OS implementation returns signals for: protected windows, audio loopback sessions, custom URL schemes (polled less frequently — every 30s), archetype patterns.
- The allowlist cache is consulted inline to attach `matched_allowlist: bool` to each candidate signal. Unmatched signals reach the server.

### 6.6 Self-integrity

On start:

1. Verify own binary signature (macOS: `codesign --verify`; Windows: `WinVerifyTrust`). Refuse to run if tampered.
2. Read own embedded build hash; include in heartbeat.
3. Verify signed-manifest chain against a pinned root public key (TUF-style).
4. On any integrity failure: emit `helper_integrity_failure` signal, exit.

### 6.7 Distribution

**macOS:** signed + notarized `.pkg` installer. Post-install script registers native-messaging manifest and `LaunchAgent` for on-demand launch via `launchd` (though the common path is Chrome-launched via native messaging, the LaunchAgent handles cases where the user opens a new browser window and needs the host re-registered).

**Windows:** Authenticode-signed `.msi` installer. Post-install writes registry key for native-messaging host.

**Linux:** `.deb` and `.AppImage`. Post-install writes `~/.config/google-chrome/NativeMessagingHosts/` manifest.

**Auto-update:** signed manifests tell the helper its own latest version. If the helper is behind, it emits `helper_update_available` and prompts the user through the extension; no silent updates.

## 7. Signal schema and pipeline

### 7.1 Signal envelope (helper → backend)

```json
{
  "session_id": "sess_01HW8ZC2XY...",
  "helper_version": "1.0.3",
  "helper_build_hash": "sha256:...",
  "os": "darwin",
  "os_version": "14.4.1",
  "agent_time": "2026-04-17T13:42:07.213Z",
  "signals": [
    {
      "id": "sig_01HW8ZC3...",
      "kind": "protected_window",
      "severity": "high",
      "first_seen": "2026-04-17T13:42:05.100Z",
      "last_seen": "2026-04-17T13:42:07.200Z",
      "evidence": { "...": "..." },
      "matched_allowlist": false,
      "matched_denylist_entry": "bundle_id:com.electron.interviewAlly"
    }
  ],
  "sig": "base64(ed25519(session_ephemeral_key, canonical_json(above)))"
}
```

Signals are deduplicated by `kind + stable_evidence_hash` within a session — the helper emits the first occurrence and then "still present" heartbeats, not a new event each tick.

### 7.2 Signal kinds

| Kind                          | Severity | Evidence fields                                                   |
| ----------------------------- | -------- | ----------------------------------------------------------------- |
| `protected_window`            | high     | window_id, bundle_id_or_exe, signer, layer, bounds, sharing_state |
| `audio_loopback_session`      | high     | process_id, process_signer, endpoint_id, stream_flags             |
| `denylisted_bundle_present`   | high     | bundle_id, process_id, signer                                     |
| `archetype_overlay`           | medium   | matched_pattern_id, evidence_bundle                               |
| `custom_url_scheme`           | medium   | scheme, handler_path, signer                                      |
| `virtual_audio_device_active` | low      | device_name, transport_type                                       |
| `helper_integrity_failure`    | high     | failure_code                                                      |
| `heartbeat`                   | info     | —                                                                 |
| `session_end`                 | info     | reason                                                            |

Server-side signals (in scoring but not helper-emitted):

| Kind                     | Severity | Evidence                      |
| ------------------------ | -------- | ----------------------------- |
| `latency_bimodality`     | medium   | p_value, sample_count         |
| `stylometric_score_high` | medium   | model_version, score          |
| `probe_followup_failure` | medium   | question_id, interviewer_note |

### 7.3 Ingestion pipeline

```
helper POST /v1/signals  (mTLS + session-token)
  └─► api-gateway
        └─► rate-limit (per session + per org)
              └─► signal-svc
                    ├─► verify session token (unexpired, bound to org)
                    ├─► verify ed25519 signature on payload
                    ├─► dedupe against session cache
                    ├─► write to Postgres (signals table)
                    └─► publish to scoring-svc over NATS / Redis Streams
```

Backpressure: if Postgres writes back up, signals are buffered on the helper (disk-backed queue, 10-min cap).

## 8. Scoring engine

### 8.1 Model shape

Not ML, not deep. Rule-based weighted sum with the weights from [detection-tool.md §6](detection-tool.md). Deterministic, auditable, reviewable.

```go
type SignalWeight struct {
    Kind       string
    BaseWeight int
    SevModifiers map[string]int   // severity → multiplier
    AllowlistKill bool            // if matched_allowlist=true, weight=0
    Independent bool               // contributes additively even if kind repeats
}
```

Weights live in a signed config that can be hot-reloaded in prod without a deploy.

### 8.2 Score computation

Per session, maintain a running score. On each signal ingest:

```
if signal.matched_allowlist:
    contribution = 0
else:
    contribution = weight_for(signal.kind) * severity_multiplier

session.running_score += contribution
session.signals_log.append(signal)

if session.running_score crosses threshold 40, 80, or 100:
    emit threshold_crossed(session, new_tier)
```

Thresholds trigger notifications (see §4.3).

### 8.3 Stylometric sub-scorer

Separate service, called post-session when the audio recording is available:

- Input: per-answer audio segments (provided by the interview platform via SDK).
- Process: ASR → per-answer text → classifier → score [0, 1] per answer.
- Output: `stylometric_score_high` signals for answers over threshold.

Classifier: start with a calibrated logistic regression on high-signal features (structure density, hedge-word rate, metric-specificity distribution, opener-word probability). Upgrade to a fine-tuned small LM later if the simple classifier's AUROC plateaus.

Ship the feature extractor as open-source; keep trained weights proprietary.

### 8.4 Human-in-the-loop gates

No automated action at scores 40-99. Score ≥ 100 emits an integrity alert (email + Slack + dashboard banner), but the action taken is entirely the reviewer's. Sentinel never rejects a candidate.

## 9. Auth, sessions, and tokens

### 9.1 Token types

| Token                       | Audience                   | Lifetime                               | Issued by                         | Carries                                               |
| --------------------------- | -------------------------- | -------------------------------------- | --------------------------------- | ----------------------------------------------------- |
| **Dashboard session**       | Web dashboard              | 12h sliding                            | Login endpoint                    | user_id, org_id, roles                                |
| **SDK token**               | Interview platform backend | 1h                                     | `/v1/sessions` (server-to-server) | org_id, interview_id, scopes                          |
| **Candidate session token** | Extension, helper          | tied to interview duration + 10m grace | SDK token exchange                | session_id, org_id, ephemeral pubkey fingerprint, exp |
| **Helper ephemeral key**    | Signal uploads             | Session lifetime                       | Helper (generated on start)       | —                                                     |

### 9.2 Session creation flow

```
1. Interview platform backend calls:
     POST https://api.sentinel.example/v1/sessions
       Authorization: Bearer <sdk_token>
       body: { candidate_email, interview_id, expected_start, expected_end }
   Response: { session_id, candidate_session_token }

2. Platform frontend renders the interview page and includes the
   candidate_session_token as a data attribute or postMessage payload.

3. Extension content script reads the token, calls:
     POST https://api.sentinel.example/v1/sessions/:id/attach
       body: { helper_pubkey: <ed25519>, ua_string, ... }
   Response: { ack, signed_token, server_time }

4. Extension sends start_session to helper with the signed_token.
5. Helper now uploads signals signed with its ephemeral key; the server
   verifies against the pubkey registered in step 3.
```

### 9.3 Token revocation

- Interview platform can call `DELETE /v1/sessions/:id` to end early.
- Helper's upload is rejected as soon as the server sees exp < now OR session state != active.
- Heartbeat misses > 60s transition session to `inactive` and block further uploads.

### 9.4 Who signs in where

- Interviewers, reviewers, admins: OAuth via the customer org's SSO (Google, Okta, Azure AD). Email-link fallback for small customers.
- Candidates: **no account**. Their session is authenticated by the short-lived candidate_session_token + an email-linked HMAC'd URL for the post-session report.

## 10. Data model (Postgres)

Abbreviated. Omitting timestamps and standard housekeeping columns.

```sql
-- Organizations and users
CREATE TABLE organizations (
    id UUID PRIMARY KEY,
    name TEXT NOT NULL,
    plan TEXT NOT NULL,                 -- 'starter', 'team', 'enterprise'
    sso_provider TEXT,
    sso_config JSONB
);

CREATE TABLE users (
    id UUID PRIMARY KEY,
    organization_id UUID REFERENCES organizations(id),
    email CITEXT UNIQUE NOT NULL,
    role TEXT NOT NULL,                 -- 'admin', 'reviewer', 'interviewer'
    sso_subject TEXT,
    last_login_at TIMESTAMPTZ
);

-- Integrations (customer-configured)
CREATE TABLE integrations (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id),
    platform TEXT NOT NULL,             -- 'coderpad', 'hackerrank', 'custom'
    sdk_token_hash TEXT NOT NULL,       -- hashed SDK token for rotation
    url_patterns JSONB NOT NULL,        -- which URLs constitute an interview
    active BOOLEAN DEFAULT true
);

-- Sessions
CREATE TABLE sessions (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id),
    integration_id UUID REFERENCES integrations(id),
    candidate_email TEXT,               -- from SDK; not an account
    interview_external_id TEXT,         -- platform's own interview ID
    started_at TIMESTAMPTZ NOT NULL,
    ended_at TIMESTAMPTZ,
    state TEXT NOT NULL,                -- 'pending', 'active', 'ended', 'expired'
    helper_pubkey BYTEA,
    risk_score INTEGER NOT NULL DEFAULT 0,
    score_tier TEXT                     -- 'clean', 'flag', 'alert', 'critical'
);

CREATE INDEX idx_sessions_org_started ON sessions (organization_id, started_at DESC);
CREATE INDEX idx_sessions_state ON sessions (state) WHERE state = 'active';

-- Signals
CREATE TABLE signals (
    id UUID PRIMARY KEY,
    session_id UUID NOT NULL REFERENCES sessions(id),
    kind TEXT NOT NULL,
    severity TEXT NOT NULL,
    first_seen TIMESTAMPTZ NOT NULL,
    last_seen TIMESTAMPTZ NOT NULL,
    evidence JSONB NOT NULL,
    matched_allowlist BOOLEAN NOT NULL DEFAULT false,
    matched_denylist_entry TEXT,
    weight INTEGER NOT NULL DEFAULT 0,
    dedup_key TEXT NOT NULL
);

CREATE UNIQUE INDEX uq_signals_dedup ON signals (session_id, dedup_key);
CREATE INDEX idx_signals_session_kind ON signals (session_id, kind);

-- Reviews (reviewer decisions)
CREATE TABLE reviews (
    id UUID PRIMARY KEY,
    session_id UUID NOT NULL REFERENCES sessions(id),
    reviewer_id UUID NOT NULL REFERENCES users(id),
    decision TEXT NOT NULL,             -- 'confirmed', 'false_positive', 'inconclusive'
    notes TEXT,
    decided_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Appeals
CREATE TABLE appeals (
    id UUID PRIMARY KEY,
    session_id UUID NOT NULL REFERENCES sessions(id),
    signal_id UUID REFERENCES signals(id),
    candidate_explanation TEXT NOT NULL,
    attachments JSONB,
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    resolution TEXT,                    -- 'granted', 'denied'
    resolved_by UUID REFERENCES users(id),
    resolved_at TIMESTAMPTZ
);

-- Manifests (allowlist / denylist, signed and versioned)
CREATE TABLE manifests (
    id UUID PRIMARY KEY,
    version INTEGER NOT NULL UNIQUE,
    body JSONB NOT NULL,                -- the full manifest
    signature BYTEA NOT NULL,
    published_at TIMESTAMPTZ NOT NULL,
    proposed_by UUID REFERENCES users(id),
    approved_by UUID[]
);

-- Audit log (append-only; periodically signed+snapshotted)
CREATE TABLE audit_log (
    id BIGSERIAL PRIMARY KEY,
    actor_id UUID,
    actor_type TEXT,                    -- 'user', 'system', 'helper'
    action TEXT NOT NULL,
    target_type TEXT,
    target_id UUID,
    details JSONB,
    at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

Retention:

- `signals`: 90 days, then archived to object storage (signed Parquet) and deleted.
- `sessions`: 2 years aggregate (score + decision), PII redacted at 90d.
- `audit_log`: 2 years, then archived.

## 11. Public API surface

Three APIs: **platform-facing** (the SDK calls these server-to-server), **candidate-facing** (helper + extension), **dashboard-facing** (the SPA calls these).

### 11.1 Platform-facing (server-to-server, bearer `sdk_token`)

```
POST   /v1/sessions                        → create session
DELETE /v1/sessions/:id                    → end session early
POST   /v1/sessions/:id/audio              → submit post-interview audio for stylometric scoring
GET    /v1/sessions/:id                    → fetch final report (after ended_at)
POST   /v1/webhooks                        → register a webhook for threshold_crossed events
```

### 11.2 Candidate-facing (helper + extension)

```
POST   /v1/sessions/:id/attach             → (extension) register helper pubkey
POST   /v1/signals                         → (helper) batched signal upload, mTLS-optional + ed25519-signed
POST   /v1/heartbeat                       → (helper) heartbeat ping
GET    /v1/manifest/current                → (helper) current signed allowlist/denylist
GET    /v1/candidate/sessions/:id/report   → (extension, candidate URL) post-session report
POST   /v1/candidate/sessions/:id/appeal   → (extension) submit an appeal
```

### 11.3 Dashboard-facing (bearer `dashboard_session`)

```
GET  /v1/dashboard/sessions                 → list with filters
GET  /v1/dashboard/sessions/:id             → details
POST /v1/dashboard/sessions/:id/review      → submit reviewer decision
GET  /v1/dashboard/appeals                  → appeal queue
POST /v1/dashboard/appeals/:id/resolve      → resolve appeal
GET  /v1/dashboard/manifests                → list manifests
POST /v1/dashboard/manifests/propose        → propose a new manifest version
POST /v1/dashboard/manifests/:v/approve     → approve a proposal
GET  /v1/dashboard/users                    → team members
POST /v1/dashboard/users                    → invite
GET  /v1/dashboard/usage                    → usage + billing
```

## 12. Privacy & trust implementation

The product principles in §1.4 are supported by concrete mechanisms:

### 12.1 Metadata-only enforcement

- The helper's source code explicitly has **no** APIs for window content read (`PrintWindow`, `BitBlt`, `CGWindowListCreateImage`, `AXObserver`). A CI check greps for their linkage symbols in the compiled binary and fails the build on match.
- Evidence fields are a strict enum (§7.2). The signal emitter's `evidence` schema is validated against a JSON Schema before upload. Extra fields are rejected.
- Publish this JSON Schema alongside the helper.

### 12.2 Scope-locked runtime

- Helper refuses to emit signals unless the current server-signed token has `exp > now()` and `state == active`.
- When extension closes stdin, helper exits within 2s.
- Helper does not run as a startup service in the common install. It's launched on-demand via Chrome's native messaging.

### 12.3 Candidate transparency

- Pre-interview disclosure modal. Cannot proceed without reading. Link to source code + privacy policy.
- In-tab status pill visible at all times during session.
- Post-session report includes every signal with plain-English explanation.
- "Download raw signal report" → JSON, same format as reviewer sees.

### 12.4 Open detection logic

- Helper source: GitHub, MIT/Apache dual-license.
- Signal taxonomy, scoring weights, allowlist/denylist manifest (redacted of some signer hashes to limit evasion): published at a stable URL.
- Stylometric feature extractor: open-source. Trained weights: proprietary.

### 12.5 Candidate right-of-review

- Post-session report URL is emailed to the candidate with an HMAC'd token; 30-day validity.
- Candidate can file appeal on any signal, pre- or post-final-decision.
- Appeals trigger a review by a different human than the original reviewer.
- Successful appeal amends the score and may update the allowlist.

### 12.6 Compliance posture

- SOC 2 Type II target in year 1.
- GDPR: candidates in EU get full data-subject rights (access, rectification, deletion). Delete removes their PII from sessions table after 30d, keeps aggregate statistics.
- Data residency: EU customers get EU-region deployment; no data leaves region.

## 13. Deployment & infrastructure

### 13.1 Environments

- `dev`: local Docker compose + a test extension build.
- `staging`: full stack in a separate VPC, fed synthetic sessions for QA.
- `prod`: multi-AZ.
- `prod-eu`: regional deployment for EU customers.

### 13.2 Prod topology

- API Gateway: AWS API Gateway or self-hosted Envoy behind a load balancer.
- Services: Kubernetes (EKS). Small fleet per service; HPA on CPU + custom metric.
- Database: Amazon Aurora Postgres (primary) + read replicas. Point-in-time recovery.
- Queue: NATS JetStream or Redis Streams for the signal → scoring pipeline.
- Object storage: S3 for archived signals, audio blobs (encrypted KMS).
- CDN: CloudFront for extension bundle, helper binary downloads, signed manifests.
- Secrets: AWS Secrets Manager + IAM-scoped access per service.

### 13.3 Helper binary distribution

- Releases built by a locked-down CI runner from a protected branch, signed with HSM-backed keys (GitHub Actions with a self-hosted runner on AWS Nitro + CloudHSM).
- Signed artifacts uploaded to a versioned S3 bucket served via CloudFront at `downloads.sentinel.example/helper/<version>/<os>/<file>`.
- Signatures published alongside (`.sig` files + transparency log entry in a public Rekor instance).

### 13.4 Manifest (allowlist/denylist) distribution

- TUF-style: a `root.json` with Sentinel's root keys, and `targets.json` enumerating the current manifest version.
- Helper pulls `root.json` on first run, pins it, pulls `targets.json` every 30 min during a session, verifies signatures, falls back to cached manifest on network failure.
- Manifest proposal → 2-reviewer approval → HSM sign → publish. UI in the Ops console.

## 14. Observability, SLOs, incident response

### 14.1 SLOs

| Surface                                       | SLO                   |
| --------------------------------------------- | --------------------- |
| Signal ingest p50                             | ≤ 80ms (helper → ack) |
| Signal ingest p99                             | ≤ 400ms               |
| Session create                                | ≤ 200ms               |
| Dashboard session view                        | ≤ 500ms               |
| Helper uptime during active session           | ≥ 99.5%               |
| False-positive rate (calibrated, post-shadow) | ≤ 2% on clean corpus  |

### 14.2 Metrics

Prometheus + Grafana. Key dashboards:

- Live sessions, signals/sec, score distribution.
- Helper version distribution (fleet-wide).
- Allowlist hits vs. misses (high miss rate on a particular signer → investigate).
- Per-org usage and score distribution (abnormal = customer-support trigger).

### 14.3 Logging

- Structured JSON logs. Loki or Elasticsearch.
- No PII in logs (no candidate email; no evidence payload content — log `signal_id` only).
- Audit log is separate stream, immutable, signed daily.

### 14.4 Incident response

- PagerDuty integration, two on-call rotations (product + security).
- Runbooks for: signal ingest outage, manifest publish failure, false-positive flood, helper binary compromise.
- Security incident involving a compromised helper release: revoke signing key, publish revocation in TUF, force helper-version minimum on the backend, block older helpers from submitting signals.

## 15. Security model

### 15.1 Trust boundaries

```
untrusted:  candidate's browser, interview platform frontend, public internet
trusted:    Sentinel backend, signed manifests, HSM-backed signing keys
semi-trust: interview platform backend (we trust their sdk_token for their
            own sessions only)
```

### 15.2 Attack surfaces and mitigations

| Attack                                          | Mitigation                                                                                |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Compromised extension                           | Narrow permissions, no detection logic in extension, signals flow helper→backend directly |
| Tampered helper binary                          | Self-signature verification at start; reproducible builds + transparency log              |
| Forged signals                                  | Ed25519-signed uploads bound to session pubkey registered at attach                       |
| Stolen SDK token                                | Rotate per-integration, hash-stored, time-limited session tokens                          |
| Manifest forgery                                | TUF-style root of trust, 2-reviewer approval + HSM sign                                   |
| Replay of signal uploads                        | `agent_time` + server clock-skew check; dedup by `dedup_key`                              |
| DoS via signal flood                            | Per-session rate limit (helper respects; server enforces), drop oldest past cap           |
| XSS in dashboard evidence view                  | Evidence JSON is rendered through a schema-aware safe renderer, never `innerHTML`         |
| Supply chain (a dependency of ours compromised) | Dependabot + cargo-audit + pinned versions; CI SBOM published with each release           |

### 15.3 Penetration testing

- Quarterly internal pentest + annual third-party pentest.
- Bug bounty program from month 12 onward.
- All helper releases pass a pre-release checklist (signatures, reproducibility, SBOM, manifest).

## 16. Rollout, phasing, and roadmap

### 16.1 Build phases

**Phase 0 — design & setup (weeks 1-3)**

- This doc approved, GitHub repos created, CI set up, signing infrastructure set up, org formed.

**Phase 1 — server-only MVP (weeks 4-14)**

- Dashboard + session service + scoring engine + Postgres schema.
- SDK (TypeScript) that interview platforms drop in.
- Stylometric classifier v1 (logistic regression on hand-crafted features).
- Latency heuristics.
- No helper, no extension.
- Pilot customer: one interview platform willing to integrate in shadow mode.

**Phase 2 — helper (Windows + macOS) (weeks 15-24)**

- Rust helper, platform collectors for Windows + macOS.
- Code signing pipeline + release automation.
- Allowlist/denylist manifest system.

**Phase 3 — extension + end-to-end pairing (weeks 20-28)**

- Manifest v3 extension.
- Native messaging protocol.
- Candidate disclosure modal + status indicator + report surface.
- First pilot with the extension enabled, in shadow mode for 4 weeks.

**Phase 4 — flag-mode rollout (weeks 28-36)**

- Flip pilot customers from shadow to flag mode.
- Tune allowlists/weights based on collected data.
- False-positive-rate reviews weekly; gate progression on FPR ≤ 2%.

**Phase 5 — live mode + general availability (week 36+)**

- Self-serve signup.
- Public pricing.
- More interview-platform integrations.
- Firefox + Safari extension variants.

**Phase 6 — enterprise (week 48+)**

- MDM-pushable helper build.
- EDR rule pack.
- On-prem dashboard option for large enterprise.

### 16.2 Team shape (initial)

| Role                                         | Count   | Phase started |
| -------------------------------------------- | ------- | ------------- |
| Founding eng (full-stack)                    | 2       | 1             |
| ML engineer (stylometric)                    | 1       | 1             |
| Native engineer (helper, Rust + Win/Mac)     | 1       | 2             |
| Frontend eng (dashboard + extension)         | 1       | 1             |
| Security eng (part-time advisor → full-time) | 0.5 → 1 | 2             |
| Design                                       | 0.5     | 1             |
| Product + sales                              | 1       | 1             |

### 16.3 Billing model (preliminary)

- **Starter:** $X per interview, 10 interviews free/month.
- **Team:** per-seat interviewer + per-interview processing fee, dashboard access, 30d retention.
- **Enterprise:** annual, unlimited interviews + MDM helper + 2yr retention + regional deployment + SSO + SLAs.

## 17. Open decisions

Before implementation, resolve:

1. **Brand / product name.** This doc uses `Sentinel` as a placeholder.
2. **Primary go-to-market: SDK-for-platforms or direct-to-hiring-teams?** Informs whether the dashboard is the main surface or the SDK is.
3. **Opt-in model for candidates.** Soft opt-in with easy decline (friendly), or platform-mandated with no decline (stronger product, more friction)?
4. **Stylometric model: open weights or closed?** Affects evasion resistance vs. trust posture.
5. **Storage region default.** US vs. EU default for new sign-ups.
6. **Hosted-Postgres choice.** Aurora vs. Neon vs. Supabase vs. self-managed.
7. **Ops console: separate subdomain or mode-switch in the same app?**
8. **First target interview platform partner** for the Phase 1 shadow pilot.
9. **Whether to fund a bug bounty from day 1** or defer to month 12.
10. **License for the helper source.** MIT vs. Apache 2.0 (I lean Apache 2.0 for patent-grant reasons).
