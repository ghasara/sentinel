# Runbooks

Per-incident playbooks. Every alert links back to one of these.

## Conventions

Each runbook has:

- **Trigger** — what fires the page.
- **Blast radius** — who/what is affected.
- **First 5 minutes** — immediate triage.
- **Mitigation** — steps to stop the bleed.
- **Postmortem** — what to record.

## 1. Signal ingest outage

**Trigger.** `signals-ingest p99 > 2s for 5m` **or** `signals-ingest 5xx rate > 1% for 5m`.

**Blast radius.** Live interview sessions can't upload signals. The helper buffers locally and retries; data loss is bounded by the helper's 10-min buffer (product-design.md §7.3).

**First 5 minutes.**

1. Check Supabase status at <https://status.supabase.com>.
2. `gh workflow view ci.yml` — was a signals-ingest change merged in the past hour?
3. Tail Supabase function logs for the last 10 min; grep `rate_limited` and `internal`.

**Mitigation.**

- If caused by a recent deploy: rollback the Edge Function
  (`supabase functions deploy --no-verify-jwt signals-ingest --ref <previous>`).
- If Supabase itself is degraded: status page, set dashboard banner, wait.
- If a single org is the noisy neighbor: tighten the rate_limit for
  `signals-ingest:{session_id}` or add a per-org cap at the DB layer.

**Postmortem.** Capture: first error timestamp, signals buffered but not uploaded, affected session count, fix commit.

## 2. Manifest publish failure

**Trigger.** `manifest-worker tick failed for 3 consecutive runs` **or** `manifests.status stuck in 'approved' > 15m`.

**Blast radius.** New allowlist / denylist entries don't reach helpers. Running sessions keep the cached manifest.

**First 5 minutes.**

1. Check Fly.io machine logs: `flyctl logs -a sentinel-manifest-worker`.
2. Verify HSM (or local-key) reachability: on the worker host,
   `ed25519 sign test` round-trip.

**Mitigation.**

- If worker crashed: `flyctl apps restart sentinel-manifest-worker`.
- If signing key is unavailable: do **not** sign manifests in-band from
  somewhere else — manifests are trust-anchored. Roll the incident to the
  security on-call; the customer impact is low (old manifest still
  published).

## 3. False-positive flood

**Trigger.** A reviewer marks ≥ 5 sessions `false_positive` on the same signal
kind + evidence pattern within 1 hour.

**Blast radius.** Reviewer trust. If unchecked, propagates into appeals.

**First 5 minutes.**

1. Identify the common evidence prefix (bundle_id or signer).
2. Propose an allowlist entry through the normal flow; a second reviewer
   approves; worker publishes. Cache TTL is 30 min so fleet picks up quickly.

**Mitigation.**

- If the FP rate is above 5% fleet-wide, lower the weight of that signal
  kind in `scoring_configs` (requires a new version + activation), not
  the detection logic itself — detection stays open, scoring is the tuning
  surface.

## 4. Helper binary compromise

**Trigger.** Supply-chain or signing-key compromise disclosed.

**Blast radius.** All candidate installs of the affected version.

**First 5 minutes.**

1. Revoke the signing key at the CA / Apple Developer portal.
2. Publish TUF revocation metadata for the affected version.
3. Set `MIN_HELPER_VERSION` env on signals-ingest above the affected version;
   all uploads from compromised binaries start failing.

**Mitigation.**

- Ship a rebuilt, resigned helper. Force prompt update through the
  extension.
- Notify every customer in the incident window (not public until signed
  build ships).

## 5. Appeal SLA breach

**Trigger.** `appeals.resolution IS NULL AND submitted_at < now() - interval '5 days'` — alert when count > 0.

**Blast radius.** Candidate trust + GDPR obligations.

**First 5 minutes.**

1. Open the dashboard `/appeals` page; sort by oldest.
2. Page the integrity-team on-call reviewer.

## 6. Auth outage

**Trigger.** Dashboard login redirects fail for 5+ users in a 5-min window.

**Blast radius.** Reviewers can't work.

**First 5 minutes.**

1. Check if the SSO provider is the problem (Google / Microsoft status).
2. Verify Supabase Auth service: `/auth/v1/settings` returns 200.
3. If the callback route is broken, add the magic-link sign-in path as a
   fallback via user-visible banner.

## 7. Scoring trigger loop

**Trigger.** `signals.weight` updates spike unexpectedly; session scores
oscillate in dashboard Realtime.

**Blast radius.** Risk tier is unreliable.

**First 5 minutes.**

1. `SELECT COUNT(*) FROM score_events WHERE created_at > now() - interval '5m';`
   > 5× baseline.
2. Disable the appeal-grant trigger via
   `ALTER TABLE appeals DISABLE TRIGGER appeals_apply_grant_trg;`
3. Investigate: most common cause is a trigger recursion introduced by a
   recent migration.
