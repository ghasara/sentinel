# Technical Reference

Engineering reference. Supabase schema, RLS policies, Edge Function APIs, helper protocol, shared types.

Companions: [`architecture.md`](architecture.md), [`security.md`](security.md).

---

## Table of contents

1. URL and versioning conventions
2. Authentication tokens
3. Supabase Auth — dashboard users
4. Custom JWT — helpers
5. Edge Function inventory
6. Edge Function API — platform-facing
7. Edge Function API — candidate/helper-facing
8. Dashboard data access (Supabase client + RLS)
9. Realtime subscriptions
10. Signal envelope schema
11. Signal kinds and evidence schemas
12. Manifest schema
13. Postgres schema (with RLS)
14. RLS policies
15. Database triggers
16. Error codes
17. Rate limits
18. Webhooks (outbound)
19. Helper update policy

---

## 1. URL and versioning conventions

**Public domain:** `sentinel.example`.
**API:** Edge Functions at `https://<project-ref>.supabase.co/functions/v1/<fn-name>`. For production, fronted by `https://api.sentinel.example/v1/<fn-name>` via Vercel rewrites or Supabase custom domain.

- All public endpoints prefixed `/v1/`.
- Breaking changes bump path prefix.
- Deprecation via `Sunset` and `Deprecation` headers; 12-month minimum support.
- Timestamps: ISO 8601 UTC.

### Regions

EU customers use a separate Supabase project (`eu.api.sentinel.example`). Same schema, different data. SDK tokens encode the region.

## 2. Authentication tokens

| Token                                  | Audience                             | Format                                | Lifetime                     | Purpose                   |
| -------------------------------------- | ------------------------------------ | ------------------------------------- | ---------------------------- | ------------------------- |
| Supabase Auth session                  | Dashboard users                      | JWT (managed by Supabase)             | 1h access + 7d refresh       | Dashboard + server RSC    |
| Candidate session token (SDK→platform) | Interview platform backend           | Opaque UUID, emailed to candidate     | Until interview end + 10m    | Kick off install flow     |
| Helper session JWT                     | Helper → Edge Functions              | JWT (RS256), minted by session-attach | Interview window + 10m grace | Signal uploads, heartbeat |
| Helper ephemeral keypair               | Sign signal uploads                  | Ed25519                               | Session lifetime             | Authenticates signals     |
| SDK token                              | Customer platform backend → Sentinel | Opaque `sk_live_...`                  | Until rotated                | S2S for session creation  |

## 3. Supabase Auth — dashboard users

### 3.1 Providers

OIDC via:

- Google Workspace
- Microsoft (Entra ID / Azure AD)
- Okta
- Generic OIDC (customer-configured)
- Magic link (fallback)

### 3.2 User identity mapping

On first sign-in:

1. Supabase Auth creates an `auth.users` row.
2. A trigger creates a `public.users` row with `organization_id` resolved by email domain (for SSO customers) or by invitation code.
3. If domain doesn't match a known org, user is rejected.

### 3.3 JWT claims used by RLS

Supabase Auth JWT includes:

```json
{
  "sub": "<auth_user_id>",
  "email": "user@example.com",
  "app_metadata": {
    "organization_id": "org_...",
    "role": "admin | reviewer | interviewer"
  }
}
```

`organization_id` and `role` are written to `app_metadata` by a server-side admin function on user creation or role change. RLS policies reference these via `auth.jwt() -> 'app_metadata' ->> 'organization_id'`.

## 4. Custom JWT — helpers

The helper can't use Supabase Auth (no interactive user). Flow:

1. Candidate clicks install link → server mints a one-time `candidate_session_token` (opaque UUID) and stores it in the `sessions` row.
2. Candidate installs helper. The install page writes the token into the helper's keychain (via OS URL scheme `sentinel://attach?token=...`).
3. At interview time, helper reads the token and POSTs to `/functions/v1/session-attach` with its ed25519 pubkey.
4. The `session-attach` Edge Function exchanges the opaque token for a short-lived RS256 JWT with claims:

```json
{
  "sub": "<session_id>",
  "org": "<organization_id>",
  "role": "helper",
  "hpk": "base64(ed25519_pubkey_fingerprint)",
  "exp": 1713365400,
  "scope": ["signals:upload", "heartbeat", "manifest:read"]
}
```

5. Helper uses this JWT as `Authorization: Bearer <jwt>` for all subsequent requests.

### 4.1 Verification

Edge Functions verify the JWT signature using a Supabase secret (JWT signing key). `organization_id` and `session_id` are used in RLS queries so tenant isolation holds even for helper traffic.

## 5. Edge Function inventory

| Function                     | Method     | Auth                          | Purpose                           |
| ---------------------------- | ---------- | ----------------------------- | --------------------------------- |
| `session-create`             | POST       | SDK bearer                    | Platform creates session          |
| `session-attach`             | POST       | Opaque token                  | Helper registers pubkey; gets JWT |
| `session-end`                | POST       | SDK bearer                    | Platform ends session early       |
| `signals-ingest`             | POST       | Helper JWT + ed25519 body sig | Batched signal upload             |
| `heartbeat`                  | POST       | Helper JWT                    | Liveness                          |
| `signals-score`              | (internal) | Service role                  | Invoked by DB trigger             |
| `manifest-serve`             | GET        | Helper JWT                    | Return current signed manifest    |
| `manifest-targets`           | GET        | Helper JWT                    | TUF targets.json                  |
| `calendar-sync`              | (cron)     | Service role                  | Poll calendars                    |
| `candidate-report`           | GET        | HMAC URL                      | Candidate post-session report     |
| `appeal-submit`              | POST       | HMAC URL                      | Candidate appeals                 |
| `webhook-dispatch`           | (queue)    | Service role                  | Deliver customer webhooks         |
| `stylometric-score-callback` | POST       | Service role                  | Stylometric service reports back  |

## 6. Edge Function API — Platform-facing

Auth: `Authorization: Bearer sk_live_...`.

### 6.1 `POST /v1/session-create`

**Request:**

```json
{
  "candidate_email": "candidate@example.com",
  "interview_external_id": "interview-123",
  "expected_start": "2026-04-18T14:00:00Z",
  "expected_end": "2026-04-18T15:00:00Z",
  "metadata": { "role": "Senior SWE" }
}
```

Headers: optional `Idempotency-Key`.

**Response 201:**

```json
{
  "session_id": "sess_01HW...",
  "candidate_session_token": "cst_01HW...",
  "candidate_install_url": "https://install.sentinel.example/s/cst_01HW..."
}
```

### 6.2 `POST /v1/session-end`

End a session early. **Response 204.**

### 6.3 Webhooks registered via dashboard (not via API at launch).

## 7. Edge Function API — Candidate / helper-facing

### 7.1 `POST /v1/session-attach`

Auth: opaque candidate_session_token in request body.

**Request:**

```json
{
  "candidate_session_token": "cst_01HW...",
  "helper_pubkey": "base64(ed25519_32B)",
  "helper_version": "1.0.3",
  "helper_build_hash": "sha256:...",
  "os": "darwin",
  "os_version": "14.4.1"
}
```

**Response 200:**

```json
{
  "session_jwt": "eyJ...",
  "api_base": "https://api.sentinel.example",
  "manifest_version": 47,
  "server_time": "2026-04-18T13:59:45Z"
}
```

### 7.2 `POST /v1/signals-ingest`

Auth: `Authorization: Bearer <session_jwt>`.

**Request:**

```json
{
  "session_id": "sess_01HW...",
  "agent_time": "2026-04-18T14:12:05.213Z",
  "signals": [
    {
      "id": "sig_01HW...",
      "kind": "protected_window",
      "severity": "high",
      "first_seen": "2026-04-18T14:12:00Z",
      "last_seen": "2026-04-18T14:12:05Z",
      "evidence": {
        /* per §11 */
      },
      "dedup_key": "pw:bundle_id:com.example.app"
    }
  ],
  "sig": "base64(ed25519_signature_over_canonical_body_minus_sig)"
}
```

**Response 202:** `{ "accepted": 1, "rejected": 0 }`

Errors:

- 401 `invalid_token` / `signature_invalid`
- 403 `session_not_active`
- 409 `schema_violation`
- 429 `rate_limited`

### 7.3 `POST /v1/heartbeat`

**Request:**

```json
{
  "session_id": "sess_01HW...",
  "agent_time": "2026-04-18T14:12:05Z",
  "state": "active",
  "signals_emitted": 3
}
```

**Response 204.**

### 7.4 `GET /v1/manifest-targets`

Returns TUF `targets.json`.

### 7.5 `GET /v1/manifest-serve?version=47`

Returns the signed manifest body for a specific version.

### 7.6 `GET /v1/candidate-report?token=<hmac>`

Candidate's post-session report. No Supabase Auth required; HMAC'd link validates.

### 7.7 `POST /v1/appeal-submit`

Candidate appeals a signal.

## 8. Dashboard data access

The dashboard uses the Supabase client SDK to read/write tables directly. RLS enforces authz.

### 8.1 Next.js server components (RSC)

```ts
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

export async function getSessions(orgId: string) {
  const supabase = createServerClient(/* ... */);
  const { data, error } = await supabase
    .from('sessions')
    .select('id, started_at, ended_at, risk_score, score_tier, candidate_email')
    .eq('organization_id', orgId)
    .order('started_at', { ascending: false })
    .limit(50);
  return data;
}
```

RLS ensures the user's JWT's `organization_id` matches; trying to pass a different orgId would return empty.

### 8.2 Client components

Live-updating views use `@supabase/supabase-js` subscription API.

## 9. Realtime subscriptions

### 9.1 Session detail page

```ts
const channel = supabase
  .channel(`session:${sessionId}`)
  .on(
    'postgres_changes',
    {
      event: 'INSERT',
      schema: 'public',
      table: 'signals',
      filter: `session_id=eq.${sessionId}`,
    },
    (payload) => {
      // Append to timeline
    },
  )
  .on(
    'postgres_changes',
    {
      event: 'UPDATE',
      schema: 'public',
      table: 'sessions',
      filter: `id=eq.${sessionId}`,
    },
    (payload) => {
      // Update score
    },
  )
  .subscribe();
```

RLS is applied to Realtime — the client receives only rows for its org.

### 9.2 Active sessions feed

Subscribe to `sessions` WHERE `organization_id=<from-jwt>` AND `state='active'`. Server-side filter via RLS; client also provides a filter hint.

## 10. Signal envelope schema

JSON Schema snippet (full schema in `packages/signal-schema/schema.json`):

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "required": ["session_id", "agent_time", "signals", "sig"],
  "additionalProperties": false,
  "properties": {
    "session_id": { "type": "string", "pattern": "^sess_[A-Z0-9]{26}$" },
    "agent_time": { "type": "string", "format": "date-time" },
    "signals": { "type": "array", "maxItems": 200, "items": { "$ref": "#/$defs/Signal" } },
    "sig": { "type": "string" }
  },
  "$defs": {
    "Signal": {
      "type": "object",
      "required": ["id", "kind", "severity", "first_seen", "last_seen", "evidence", "dedup_key"],
      "additionalProperties": false,
      "properties": {
        "id": { "type": "string", "pattern": "^sig_[A-Z0-9]{26}$" },
        "kind": {
          "enum": [
            "protected_window",
            "audio_loopback_session",
            "denylisted_bundle_present",
            "archetype_overlay",
            "custom_url_scheme",
            "virtual_audio_device_active",
            "helper_integrity_failure",
            "heartbeat",
            "session_end",
            "latency_bimodality",
            "stylometric_score_high"
          ]
        },
        "severity": { "enum": ["info", "low", "medium", "high"] },
        "first_seen": { "type": "string", "format": "date-time" },
        "last_seen": { "type": "string", "format": "date-time" },
        "evidence": { "type": "object" },
        "dedup_key": { "type": "string", "maxLength": 128 }
      }
    }
  }
}
```

## 11. Signal kinds and evidence schemas

(Same as [previous iteration](detection-signals.md §3-5). Enumerated. Unknown properties rejected.)

Key kinds:

- `protected_window` — bundle_id, exe_path, process_signer, layer, bounds, sharing_state, os_specific.
- `audio_loopback_session` — pid, process_signer, process_exe_path, endpoint_id, stream_flags.
- `denylisted_bundle_present` — pid, bundle_id, exe_path, process_signer, denylist_entry_id.
- `archetype_overlay` — matched_pattern_id, window_id, flags_observed.
- `custom_url_scheme` — scheme, handler_exe_path, handler_signer.
- `virtual_audio_device_active` — device_name, transport_type, is_default_output.
- `helper_integrity_failure` — failure_code, detail.
- `heartbeat` — (empty).
- `session_end` — reason.

Server-side kinds (populated by backend):

- `latency_bimodality` — p_value, sample_count.
- `stylometric_score_high` — model_version, score.
- `candidate_declined_install` — (empty).
- `helper_never_attached` — (empty).
- `helper_heartbeat_timeout` — timeout_ms.

## 12. Manifest schema

TUF-style. `root.json` pinned at helper install. `targets.json` updated on each publish. Per-version manifests enumerated in targets.

Full schema in `packages/signal-schema/manifest.json`. Structure:

```json
{
  "version": 47,
  "generated_at": "2026-04-17T00:00:00Z",
  "allowlist": {
    "windows": [ { "id", "publisher", "product_name", "reason" } ],
    "macos": [ { "id", "team_id", "bundle_id", "reason" } ]
  },
  "denylist": {
    "bundles": [ { "id", "match_type", "value", "reason" } ],
    "url_schemes": [ { "id", "scheme", "reason" } ]
  },
  "archetype_patterns": [ { "id", "platform", "conditions": [...] } ]
}
```

## 13. Postgres schema

All tables in `public` schema. Naming: snake_case. IDs: ULID-formatted CHAR(30) with prefix.

```sql
-- Organizations
CREATE TABLE organizations (
  id          char(30) PRIMARY KEY,      -- 'org_...'
  name        text NOT NULL,
  plan        text NOT NULL DEFAULT 'starter',
  region      text NOT NULL DEFAULT 'us',
  sso_domain  text,
  score_thresholds jsonb NOT NULL DEFAULT '{"flag":40,"alert":80,"critical":100}',
  created_at  timestamptz NOT NULL DEFAULT now(),
  deleted_at  timestamptz
);

-- Users (linked 1:1 with auth.users)
CREATE TABLE users (
  id                char(30) PRIMARY KEY,  -- 'usr_...'
  auth_user_id      uuid UNIQUE NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id   char(30) NOT NULL REFERENCES organizations(id),
  email             citext UNIQUE NOT NULL,
  role              text NOT NULL CHECK (role IN ('admin','reviewer','interviewer')),
  disabled_at       timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now()
);

-- Trigger: on auth.users insert, create public.users row
-- (resolves organization_id via email domain or invite code)

-- Integrations (interview platform SDK — optional)
CREATE TABLE integrations (
  id                char(30) PRIMARY KEY,
  organization_id   char(30) NOT NULL REFERENCES organizations(id),
  platform          text NOT NULL,
  sdk_token_hash    text NOT NULL,
  url_patterns      jsonb NOT NULL DEFAULT '[]',
  active            boolean NOT NULL DEFAULT true,
  created_at        timestamptz NOT NULL DEFAULT now()
);

-- Calendar integrations
CREATE TABLE calendar_integrations (
  id                char(30) PRIMARY KEY,
  organization_id   char(30) NOT NULL REFERENCES organizations(id),
  provider          text NOT NULL CHECK (provider IN ('google','microsoft','apple')),
  encrypted_refresh_token bytea NOT NULL,  -- KMS-encrypted via Supabase Vault
  last_sync_at      timestamptz,
  sync_cursor       text,
  created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE calendar_user_links (
  id                       char(30) PRIMARY KEY,
  calendar_integration_id  char(30) NOT NULL REFERENCES calendar_integrations(id),
  user_id                  char(30) NOT NULL REFERENCES users(id),
  external_user_id         text NOT NULL,
  include_in_sync          boolean NOT NULL DEFAULT true
);

-- Sessions
CREATE TABLE sessions (
  id                    char(30) PRIMARY KEY,  -- 'sess_...'
  organization_id       char(30) NOT NULL REFERENCES organizations(id),
  integration_id        char(30) REFERENCES integrations(id),
  candidate_email       text,
  interview_external_id text,
  expected_start        timestamptz,
  expected_end          timestamptz,
  started_at            timestamptz,
  ended_at              timestamptz,
  state                 text NOT NULL CHECK (state IN ('pending','active','inactive','ended','expired')),
  helper_pubkey         bytea,
  helper_version        text,
  helper_os             text,
  risk_score            integer NOT NULL DEFAULT 0,
  score_tier            text NOT NULL DEFAULT 'clean',
  candidate_session_token text UNIQUE,  -- hashed
  metadata              jsonb NOT NULL DEFAULT '{}',
  created_at            timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_sessions_org_started ON sessions (organization_id, started_at DESC);
CREATE INDEX idx_sessions_active ON sessions (state) WHERE state = 'active';

-- Signals (partitioned by hash of session_id)
CREATE TABLE signals (
  id                      char(30) PRIMARY KEY,  -- 'sig_...'
  session_id              char(30) NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  organization_id         char(30) NOT NULL,    -- denormalized for RLS perf
  kind                    text NOT NULL,
  severity                text NOT NULL,
  first_seen              timestamptz NOT NULL,
  last_seen               timestamptz NOT NULL,
  evidence                jsonb NOT NULL,
  matched_allowlist       boolean NOT NULL DEFAULT false,
  matched_denylist_entry  text,
  weight                  integer NOT NULL DEFAULT 0,
  dedup_key               text NOT NULL,
  created_at              timestamptz NOT NULL DEFAULT now()
) PARTITION BY HASH (session_id);

-- 16 partitions
DO $$
BEGIN
  FOR i IN 0..15 LOOP
    EXECUTE format(
      'CREATE TABLE signals_p%s PARTITION OF signals FOR VALUES WITH (MODULUS 16, REMAINDER %s)', i, i
    );
  END LOOP;
END $$;

CREATE UNIQUE INDEX uq_signals_dedup ON signals (session_id, dedup_key);
CREATE INDEX idx_signals_session_kind ON signals (session_id, kind);

-- Score events (realtime fanout)
CREATE TABLE score_events (
  id               bigserial PRIMARY KEY,
  session_id       char(30) NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  organization_id  char(30) NOT NULL,
  event_type       text NOT NULL CHECK (event_type IN ('threshold_crossed','recomputed')),
  old_tier         text,
  new_tier         text,
  new_score        integer NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now()
);

-- Reviews
CREATE TABLE reviews (
  id          char(30) PRIMARY KEY,
  session_id  char(30) NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  organization_id char(30) NOT NULL,
  reviewer_id char(30) NOT NULL REFERENCES users(id),
  decision    text NOT NULL CHECK (decision IN ('confirmed','false_positive','inconclusive')),
  notes       text,
  decided_at  timestamptz NOT NULL DEFAULT now()
);

-- Appeals
CREATE TABLE appeals (
  id                    char(30) PRIMARY KEY,
  session_id            char(30) NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  organization_id       char(30) NOT NULL,
  signal_id             char(30) REFERENCES signals(id),
  candidate_explanation text NOT NULL,
  attachments           jsonb NOT NULL DEFAULT '[]',
  submitted_at          timestamptz NOT NULL DEFAULT now(),
  resolution            text CHECK (resolution IN ('granted','denied')),
  resolved_by           char(30) REFERENCES users(id),
  resolved_at           timestamptz,
  resolution_notes      text
);

-- Manifests
CREATE TABLE manifests (
  id             char(30) PRIMARY KEY,
  version        integer UNIQUE NOT NULL,
  body           jsonb NOT NULL,
  signature      bytea,
  signing_keyid  text,
  status         text NOT NULL CHECK (status IN ('proposed','approved','published','superseded','revoked')),
  proposed_by    char(30) REFERENCES users(id),
  proposed_at    timestamptz NOT NULL DEFAULT now(),
  approved_by    char(30)[] NOT NULL DEFAULT '{}',
  published_at   timestamptz,
  rationale      text
);

-- Scoring configs
CREATE TABLE scoring_configs (
  id            char(30) PRIMARY KEY,
  version       integer UNIQUE NOT NULL,
  body          jsonb NOT NULL,
  signature     bytea,
  activated_at  timestamptz
);

-- Webhooks
CREATE TABLE webhooks (
  id                  char(30) PRIMARY KEY,
  organization_id     char(30) NOT NULL REFERENCES organizations(id),
  url                 text NOT NULL,
  events              text[] NOT NULL,
  signing_secret_hash text NOT NULL,
  active              boolean NOT NULL DEFAULT true,
  created_at          timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE webhook_deliveries (
  id                  char(30) PRIMARY KEY,
  webhook_id          char(30) NOT NULL REFERENCES webhooks(id),
  event_type          text NOT NULL,
  payload             jsonb NOT NULL,
  attempt_count       integer NOT NULL DEFAULT 0,
  last_status_code    integer,
  last_response_body  text,
  delivered_at        timestamptz,
  next_retry_at       timestamptz
);

-- Audit log (append-only)
CREATE TABLE audit_log (
  id          bigserial PRIMARY KEY,
  ts          timestamptz NOT NULL DEFAULT now(),
  actor_id    char(30),
  actor_type  text CHECK (actor_type IN ('user','system','helper')),
  organization_id char(30),
  action      text NOT NULL,
  target_type text,
  target_id   text,
  details     jsonb,
  ip_address  inet
);
```

## 14. RLS policies

Every tenant table has RLS enabled. Example policies:

```sql
-- Organizations: users see their own org only
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;

CREATE POLICY org_read ON organizations FOR SELECT
USING (
  id = ((auth.jwt() -> 'app_metadata' ->> 'organization_id'))
);

-- Sessions: org-scoped
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY sessions_read ON sessions FOR SELECT
USING (
  organization_id = ((auth.jwt() -> 'app_metadata' ->> 'organization_id'))
  OR
  -- Helper JWT path: helper reads only its own session
  (
    (auth.jwt() ->> 'role') = 'helper'
    AND id = (auth.jwt() ->> 'sub')
  )
);

CREATE POLICY sessions_helper_update ON sessions FOR UPDATE
USING (
  (auth.jwt() ->> 'role') = 'helper'
  AND id = (auth.jwt() ->> 'sub')
)
WITH CHECK (
  (auth.jwt() ->> 'role') = 'helper'
  AND id = (auth.jwt() ->> 'sub')
);

-- Signals: org-scoped + helper-insert-only-own-session
ALTER TABLE signals ENABLE ROW LEVEL SECURITY;

CREATE POLICY signals_read ON signals FOR SELECT
USING (
  organization_id = ((auth.jwt() -> 'app_metadata' ->> 'organization_id'))
);

CREATE POLICY signals_helper_insert ON signals FOR INSERT
WITH CHECK (
  (auth.jwt() ->> 'role') = 'helper'
  AND session_id = (auth.jwt() ->> 'sub')
);

-- Reviews: only reviewer or admin, within org
ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;

CREATE POLICY reviews_read ON reviews FOR SELECT
USING (
  organization_id = ((auth.jwt() -> 'app_metadata' ->> 'organization_id'))
);

CREATE POLICY reviews_write ON reviews FOR INSERT
WITH CHECK (
  organization_id = ((auth.jwt() -> 'app_metadata' ->> 'organization_id'))
  AND (auth.jwt() -> 'app_metadata' ->> 'role') IN ('admin','reviewer')
);

-- Appeals: submitted by candidates via HMAC URL (bypasses RLS via service role)
-- Reviewed via dashboard with org-scoped read
ALTER TABLE appeals ENABLE ROW LEVEL SECURITY;

CREATE POLICY appeals_read ON appeals FOR SELECT
USING (
  organization_id = ((auth.jwt() -> 'app_metadata' ->> 'organization_id'))
);
```

Pattern: every table's policies are tested with unit tests that run as different JWT identities and assert correct visibility.

## 15. Database triggers

### 15.1 Signal insert → score update

```sql
CREATE FUNCTION trigger_score_on_signal_insert() RETURNS trigger AS $$
DECLARE
  new_weight  integer;
  new_score   integer;
  old_tier    text;
  new_tier    text;
  thresholds  jsonb;
BEGIN
  -- Lookup weight from active scoring_configs
  SELECT (body -> 'weights' -> NEW.kind ->> 'base')::integer INTO new_weight
    FROM scoring_configs WHERE activated_at IS NOT NULL ORDER BY activated_at DESC LIMIT 1;

  IF NEW.matched_allowlist OR new_weight IS NULL THEN
    RETURN NEW;
  END IF;

  -- Update session running score
  SELECT score_thresholds INTO thresholds FROM organizations
    WHERE id = NEW.organization_id;

  UPDATE sessions
    SET risk_score = risk_score + new_weight,
        score_tier = CASE
          WHEN risk_score + new_weight >= (thresholds ->> 'critical')::integer THEN 'critical'
          WHEN risk_score + new_weight >= (thresholds ->> 'alert')::integer    THEN 'alert'
          WHEN risk_score + new_weight >= (thresholds ->> 'flag')::integer     THEN 'flag'
          ELSE 'clean'
        END
    WHERE id = NEW.session_id
    RETURNING score_tier INTO new_tier;

  SELECT score_tier INTO old_tier FROM sessions WHERE id = NEW.session_id;

  -- If tier changed, emit score_event for realtime fanout
  IF old_tier IS DISTINCT FROM new_tier THEN
    INSERT INTO score_events (session_id, organization_id, event_type, old_tier, new_tier, new_score)
    VALUES (NEW.session_id, NEW.organization_id, 'threshold_crossed', old_tier, new_tier, (SELECT risk_score FROM sessions WHERE id = NEW.session_id));
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER signal_insert_score_trigger
  AFTER INSERT ON signals
  FOR EACH ROW EXECUTE FUNCTION trigger_score_on_signal_insert();

-- Also update weight column on the inserted row for audit
CREATE TRIGGER signal_insert_weight_trigger
  BEFORE INSERT ON signals
  FOR EACH ROW EXECUTE FUNCTION compute_signal_weight();
```

### 15.2 Session timeout

A pg_cron job runs every minute and transitions `active` sessions to `inactive` if last heartbeat is > 60s old.

```sql
SELECT cron.schedule('session-timeout', '* * * * *', $$
  UPDATE sessions
    SET state = 'inactive'
    WHERE state = 'active'
    AND id IN (
      SELECT session_id FROM session_heartbeats
      GROUP BY session_id
      HAVING max(last_at) < now() - interval '60 seconds'
    )
$$);
```

## 16. Error codes

Response envelope for Edge Functions:

```json
{
  "error": {
    "code": "session_not_active",
    "message": "Session has ended or expired.",
    "request_id": "req_01HW..."
  }
}
```

Same codes as [previous iteration]; full list in `packages/types/errors.ts`.

## 17. Rate limits

Enforced by Edge Function middleware. Limits:

| Endpoint               | Limit                            |
| ---------------------- | -------------------------------- |
| `signals-ingest`       | 30 req/sec per session; burst 60 |
| `heartbeat`            | 6 req/min per session            |
| `session-create`       | 100 req/sec per SDK token        |
| `manifest-serve`       | 1 req/sec per session            |
| Dashboard via Supabase | 300 req/min per user             |

Over-limit: 429 with `Retry-After` header.

## 18. Webhooks (outbound)

Configured via dashboard. Dispatched by `webhook-dispatch` queue worker.

Signature header:

```
X-Sentinel-Signature-v1: t=<unix_ts>,v1=<base64_hmac_sha256>
```

Payload:

```json
{
  "id": "evt_01HW...",
  "type": "score.threshold_crossed",
  "created": "2026-04-18T14:12:05Z",
  "data": { "session_id": "...", "old_tier": "clean", "new_tier": "alert", "risk_score": 85 }
}
```

Retry: 1m, 5m, 15m, 1h, 6h, 24h. At-least-once.

## 19. Helper update policy

Helper never auto-updates. On version check:

- If minimum version floor (stored in `system_config` table) exceeds installed version: helper refuses to run, prompts user via tray.
- If a newer version is available but not forced: helper emits `helper_update_available` signal and shows a tray notification with download link.
- User downloads + runs installer themselves.

This is a trust/security decision: candidates who audited the binary on install should not see it silently replaced.
