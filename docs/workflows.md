# Workflows

User, admin, and system workflows for Sentinel. Sequence diagrams (ASCII), state machines, and end-to-end flows. Pairs with [`system-description.md`](system-description.md) (narrative) and [`functional-spec.md`](functional-spec.md) (feature-level detail).

> **Phase scope.** Flows in this doc that reference the browser extension (native-messaging handshake, tab-linked install, in-tab status pill) describe Phase 2 behavior. For launch, the extension parts are replaced by: (a) a Sentinel-hosted install page on the marketing site, (b) a helper tray/menubar app, (c) email-delivered candidate session tokens from calendar sync. See [`extension-design.md`](extension-design.md) and [`architecture.md`](architecture.md) ADR-016.

---

## Table of contents

1. User workflows
   - 1.1 Candidate — first-time install
   - 1.2 Candidate — repeat session
   - 1.3 Candidate — appeal
   - 1.4 Interviewer — conducting an interview
   - 1.5 Integrity reviewer — resolving a flagged session
   - 1.6 Admin — onboarding their org
2. System workflows
   - 2.1 Calendar sync
   - 2.2 Session lifecycle
   - 2.3 Signal ingest
   - 2.4 Scoring and threshold events
   - 2.5 Manifest publish
3. State machines
   - 3.1 Session
   - 3.2 Signal (dedupe)
   - 3.3 Appeal
   - 3.4 Manifest
   - 3.5 Helper process
4. Sequence diagrams
5. Business workflows
   - 5.1 Customer onboarding
   - 5.2 Billing and usage
   - 5.3 Incident response

---

## 1. User workflows

### 1.1 Candidate — first-time install

```
  1. Email arrives with interview details + Sentinel install link.
  2. Candidate clicks link → lands at install.sentinel.example/s/<token>.
  3. Page shows:
     - Interview time and company
     - Plain-language disclosure (scrollable, scroll-gated)
     - Install button (disabled until scrolled to bottom)
  4. Candidate clicks "Install Sentinel".
  5. Page detects OS + browser. Two-step flow:
     a. "Install browser extension" → opens Chrome Web Store listing.
        Candidate clicks "Add to Chrome", extension installs.
        Page detects extension via extension-to-page messaging.
     b. "Install desktop helper" → downloads signed .pkg / .msi.
        Candidate runs installer.
        macOS: prompts for Screen Recording permission once.
        Windows: UAC prompt for installer only.
        Helper registers itself with the browser via native messaging manifest.
  6. Page verifies install: extension and helper both detected.
  7. Candidate sees "Ready. Your interview starts at <time>."
  8. Candidate closes the page; extension remembers the session.

  Success metric: steps 2-7 ≤ 90 seconds for experienced users, ≤ 180s first-timers.
  Abandonment measured at each step; page has "Need help?" chat.
```

### 1.2 Candidate — repeat session

```
  1. Email arrives with interview details + install link (same as §1.1).
  2. Candidate clicks link.
  3. Page detects extension + helper are already installed, current versions valid.
  4. Shows only: "You're all set for <interview time with company>."
  5. Candidate closes the page.

  When the interview starts:
  6. Helper tray app shows reminder 5 minutes before.
  7. Candidate joins Meet link as normal.
  8. Helper auto-activates on the calendar event window.
  9. Extension shows status pill: "Sentinel active."
  10. Interview proceeds.

  Total friction for repeat use: 5 seconds. Compared to ~90s first-time.
```

### 1.3 Candidate — appeal

```
  1. Post-session email arrives: "Your session report is available."
  2. Candidate clicks link → candidate report page (HMAC'd URL, 30-day valid).
  3. Sees list of signals with plain-English explanations.
  4. Clicks "Appeal" next to one.
  5. Modal prompts for explanation + optional attachments (e.g., screenshot of 1Password).
  6. Candidate submits.
  7. Appeal enters queue on reviewer side.
  8. Candidate receives email with decision within SLA (default 48h).
  9. Granted appeals: signal removed from score; email explains.
     Denied appeals: signal stands; email explains.
```

### 1.4 Interviewer — conducting an interview

```
  1. Interviewer books normal Meet/Teams/Zoom via their calendar.
  2. If Sentinel is enabled for the org:
     - Calendar plugin (or our server-side calendar sync) detects the event.
     - Sentinel creates a pending session.
     - Candidate is emailed the install link automatically.
     - Interviewer is emailed: "Sentinel is active for this interview."
  3. Interviewer joins the call as normal.
  4. (Optional) Interviewer's Sentinel dashboard widget shows live status during call:
     - Green: no signals
     - Yellow: medium signals observed
     - Red: critical signal observed
  5. After call, interviewer gets post-session email within 30s.
  6. Interviewer submits their own rubric to their ATS.
  7. If Sentinel flagged the session, integrity team picks it up (§1.5).
```

### 1.5 Integrity reviewer — resolving a flagged session

```
  1. Reviewer logs into dashboard.
  2. Dashboard landing page: queue of flagged sessions sorted by score.
  3. Reviewer opens a session.
  4. Session detail page shows:
     - Full signal timeline
     - Each signal with evidence (JSON + visualizations)
     - Candidate's appeal (if submitted)
     - Reviewer decision form
  5. For each signal, reviewer can:
     - Mark as false positive (proposes an allowlist addition)
     - Confirm as real concern
  6. Reviewer submits overall decision:
     - "Confirmed integrity concern"
     - "False positive"
     - "Inconclusive"
  7. If "false positive" with proposed allowlist addition: goes into manifest
     proposal queue (§2.5).
  8. Decision is recorded, audit-logged, webhook fires to customer if configured.
```

### 1.6 Admin — onboarding their org

```
  1. Admin receives invite email; signs up via SSO (Google, Okta, Microsoft).
  2. Onboarding wizard:
     a. Org name + billing contact
     b. Connect calendar (Google Workspace / Microsoft 365)
     c. Select which users' calendars to sync
     d. Configure score thresholds (accept defaults or customize)
     e. Configure notification preferences (email, Slack webhook)
     f. Invite team (interviewers + reviewers)
  3. Test run: admin can mark themselves as a "test candidate" and run through
     the full install flow to see what candidates will see.
  4. Go live: admin toggles "Enable for all calendar interviews" or chooses a
     more selective rollout (specific calendars only, specific roles only).
```

## 2. System workflows

### 2.1 Calendar sync

```
  Every 5 minutes (or via webhook where provider supports it):
  ┌─────────────────────────────────────────────────────────┐
  │ session-svc :: calendar.sync tick                       │
  └─────────────────────────────────────────────────────────┘
          │
          ▼
  For each calendar_integration where active = true:
      ├── Fetch events updated since last_sync_at (delta query).
      ├── For each event:
      │     - Is it an interview? (heuristic: external attendee, time range,
      │       calendar title keywords, explicit org-configured rules)
      │     - If yes:
      │         - Check if session already exists for (external_event_id).
      │         - If not: create session (state=pending), mint candidate token,
      │           enqueue install-invite email.
      │         - If yes and event changed (moved, cancelled): update session.
      │     - If no: ignore.
      └── Update last_sync_at, persist sync_cursor.

  Error modes:
  - OAuth token expired: surface "reconnect calendar" to admin.
  - Provider rate limit: back off; alert if sustained.
  - Event cancelled: session → state=expired; no install invite sent.
```

### 2.2 Session lifecycle

```
State machine:

            ┌──────────┐
            │  pending │
            └────┬─────┘
                 │  helper attaches via /v1/sessions/:id/attach
                 ▼
            ┌──────────┐
            │  active  │
            └────┬─────┘
                 │
        ┌────────┴────────┬───────────────┐
        │                 │               │
  heartbeat           DELETE          exp < now()
  timeout >60s       /sessions/:id
        │                 │               │
        ▼                 ▼               ▼
  ┌──────────┐      ┌──────────┐   ┌──────────┐
  │ inactive │      │  ended   │   │ expired  │
  └──────────┘      └──────────┘   └──────────┘

  'inactive' is recoverable: next heartbeat (within 5 min) → back to 'active'.
  'ended' and 'expired' are terminal.
```

### 2.3 Signal ingest

```
Sequence:

  helper        api-gw       signal-svc      Postgres      NATS
    │             │              │               │           │
    │ POST        │              │               │           │
    │ /v1/signals│              │               │           │
    ├────────────►│              │               │           │
    │             │ authn        │               │           │
    │             │ rate-limit   │               │           │
    │             ├──────────────►              │           │
    │             │              │ verify sig    │           │
    │             │              │ schema check  │           │
    │             │              │ dedupe        │           │
    │             │              │               │           │
    │             │              │ INSERT        │           │
    │             │              ├───────────────►           │
    │             │              │ OK            │           │
    │             │              │◄──────────────┤           │
    │             │              │                           │
    │             │              │ publish signals.new       │
    │             │              ├───────────────────────────►
    │             │              │ 202           │           │
    │             │◄─────────────┤               │           │
    │ 202         │              │               │           │
    │◄────────────┤              │               │           │
```

### 2.4 Scoring and threshold events

```
  scoring-svc consumes signals.new:
    for each signal:
      w = weight_for(signal.kind, signal.severity, signal.matched_allowlist)
      if w == 0: continue
      new_score = session.running_score + w
      old_tier = session.score_tier
      new_tier = tier_of(new_score)  // clean|flag|alert|critical

      UPDATE sessions SET risk_score, score_tier WHERE id = session_id

      if new_tier != old_tier:
        publish scores.threshold_crossed(session_id, old_tier, new_tier)

  session-svc consumes scores.threshold_crossed:
    - Persist event to dashboard push queue (Postgres LISTEN/NOTIFY)
    - Enqueue email notifications per org config
    - Enqueue webhook deliveries per org config
```

### 2.5 Manifest publish

```
  1. Reviewer A opens manifest-proposal page.
  2. Adds entries (allowlist additions, denylist additions, archetype pattern updates).
  3. Submits rationale.
  4. Manifest service persists as proposed (status='proposed').
  5. Reviewer B opens proposal → reviews diff → approves.
  6. After 2nd approval:
     - HSM-sign the manifest body.
     - Upload signed manifest + sig to S3.
     - Update targets.json with new version entry.
     - HSM-sign targets.json (or rotate if approaching expiry).
     - Invalidate CDN for /v1/manifest/targets.
     - Emit audit_log entry.
     - Status → 'published'.
  7. Helpers refresh on next interval (up to 30 min); verify signatures;
     switch to new manifest.
```

## 3. State machines

### 3.1 Session

```
States: pending, active, inactive, ended, expired

pending ──(attach)──> active
active ──(heartbeat_timeout 60s)──> inactive
inactive ──(heartbeat)──> active
inactive ──(5min_silence)──> expired
active ──(DELETE /sessions/:id)──> ended
active ──(expected_end + 10min)──> ended
active ──(exp reached)──> expired
```

### 3.2 Signal (dedupe behavior)

```
For each incoming signal:
  if (session_id, dedup_key) already exists:
    UPDATE signals.last_seen = incoming.agent_time
    UPDATE signals.evidence IF evidence diff considered material
    do not re-score
  else:
    INSERT and publish
```

### 3.3 Appeal

```
submitted ──(reviewer decision)──> granted | denied
granted ──(system)──> signal.weight_override = 0, recompute score
```

### 3.4 Manifest

```
proposed ──(approval #1)──> proposed (still)
proposed ──(approval #2)──> approved
approved ──(HSM sign + publish)──> published
published ──(new published)──> superseded
```

### 3.5 Helper process

```
            ┌──────┐
            │ cold │  (process not running)
            └───┬──┘
                │ extension calls connectNative
                ▼
            ┌──────┐
            │ idle │
            └───┬──┘
                │ ext sends start_session
                ▼
            ┌──────────┐
            │pre_flight│  (verify signature, pull manifest)
            └───┬──────┘
                │
                ▼
            ┌──────┐
            │active│
            └──┬───┘
               │
       ┌───────┴──────┬────────────────┐
       │              │                │
   ext sends      token exp       integrity fail
   stop_session
       │              │                │
       ▼              ▼                ▼
      exit           exit             exit
```

## 4. Sequence diagrams

### 4.1 First-time candidate install + session

```
  Candidate   Browser   Sentinel-Page   Ext   Helper   Sentinel-API
     │           │           │            │       │          │
     │  click install link   │            │       │          │
     ├──────────►│           │            │       │          │
     │           │ GET /s/<t>│            │       │          │
     │           ├──────────►│            │       │          │
     │           │ 200       │            │       │          │
     │           │◄──────────┤            │       │          │
     │           │ disclosure│            │       │          │
     │◄──────────┤           │            │       │          │
     │  scroll, click Install│            │       │          │
     ├──────────►│           │            │       │          │
     │  Chrome Web Store     │            │       │          │
     │  install extension    │            │       │          │
     │           │           │            │       │          │
     │  click Install Helper │            │       │          │
     ├──────────►│           │            │       │          │
     │           │ download  │            │       │          │
     │◄──────────┼ signed pkg│            │       │          │
     │  run installer        │            │       │          │
     │           │           │            │       │          │
     │   later: join Meet    │            │       │          │
     │           │           │            │       │          │
     │     at interview time │            │       │          │
     │           │           │            │       │          │
     │           │           │ext content │       │          │
     │           │           │script detects       │          │
     │           │           │interview URL       │          │
     │           │           ├───────────►│       │          │
     │           │           │            │ connectNative   │
     │           │           │            ├──────►│          │
     │           │           │            │ stdio opens     │
     │           │           │            │◄──────┤          │
     │           │           │            │ start_session   │
     │           │           │            ├──────►│          │
     │           │           │            │       │ verify sig
     │           │           │            │       │ GET /manifest/targets
     │           │           │            │       ├────────►│
     │           │           │            │       │ GET /manifest/:v
     │           │           │            │       ├────────►│
     │           │           │            │       │ POST /sessions/:id/attach
     │           │           │            │       ├────────►│
     │           │           │            │       │ 200 signed_token
     │           │           │            │       │◄────────┤
     │           │           │            │ session_started │
     │           │           │            │◄──────┤          │
     │           │           │            │       │          │
     │           │           │            │       │ POST /signals (batches)
     │           │           │            │       ├─────────►│
     │           │           │            │       │ ...      │
     │           │           │            │       │          │
     │   end of call         │            │       │          │
     │           │           │            │ stop_session    │
     │           │           │            ├──────►│          │
     │           │           │            │       │ session_stopped
     │           │           │            │◄──────┤          │
     │           │           │            │       │ exit     │
```

### 4.2 Threshold-crossed → notifications

```
signal-svc ──publish──► NATS ──deliver──► scoring-svc
                                                 │
                                                 │ compute new_tier
                                                 │ if changed:
                                                 ▼
                                              publish scores.threshold_crossed
                                                 │
                                    ┌────────────┼─────────────┐
                                    ▼            ▼             ▼
                              dashboard-    email worker    webhook worker
                              push-queue      │                 │
                                │             │ render mail    │ HMAC-sign POST
                                │             ▼                 ▼
                              dashboard   mail provider    customer URL
                              WS clients
```

## 5. Business workflows

### 5.1 Customer onboarding (sales → live)

```
  1. Customer signs up (self-serve) or is onboarded (sales).
  2. Admin creates org, picks plan.
  3. Connects SSO.
  4. Connects calendar provider (OAuth consent).
  5. Invites team.
  6. Configures notification preferences.
  7. Runs a self-test interview.
  8. Enables Sentinel for a pilot calendar or role.
  9. Observes in shadow mode: signals captured but no candidate notification.
  10. After 2-4 weeks of calibration: flip to flag mode (candidate sees
      results, team sees alerts).
  11. Eventually: live mode (real-time alerts during interviews).
```

### 5.2 Billing and usage

```
  - Plans: starter (flat fee), team (seat + usage), enterprise (annual contract).
  - Metered usage: sessions/month, signals/month (for cost accounting).
  - Monthly invoicing via Stripe.
  - Dashboard shows current-period usage continuously.
  - Soft caps: at 90% of plan limit → notification; at 100% → optional overage
    billing or hard cap depending on plan.
```

### 5.3 Incident response (security incident)

```
  1. Incident detected (compromised helper release, key compromise,
     data breach, etc.).
  2. On-call triages, creates incident in internal tracker.
  3. Severity classified:
     - P0 — active exploitation, customer impact
     - P1 — compromise without confirmed exploitation
     - P2 — vulnerability disclosure, no evidence of exploit
  4. P0/P1:
     - Rotate affected keys (HSM-managed).
     - Publish revocation metadata if helper/manifest key.
     - Force minimum helper version at backend; block older.
     - Notify affected customers per SLA.
  5. Root cause analysis, postmortem, corrective actions.
  6. Public disclosure if customer-impacting.
```
