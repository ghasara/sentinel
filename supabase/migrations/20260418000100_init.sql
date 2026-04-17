-- Phase 1 — initial schema.
-- See docs/technical.md §13. All tenant tables get RLS in 20260418000200_rls.sql.

create extension if not exists citext;
create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- organizations
-- ---------------------------------------------------------------------------
create table public.organizations (
  id                char(30)    primary key,                    -- 'org_...'
  name              text        not null,
  plan              text        not null default 'starter' check (plan in ('starter','team','enterprise')),
  region            text        not null default 'us'     check (region in ('us','eu')),
  sso_domain        text,                                       -- e.g. 'acme.com' — lowercased
  score_thresholds  jsonb       not null default '{"flag":40,"alert":80,"critical":100}',
  created_at        timestamptz not null default now(),
  deleted_at        timestamptz
);

create unique index organizations_sso_domain_key
  on public.organizations (lower(sso_domain))
  where sso_domain is not null;

-- ---------------------------------------------------------------------------
-- users (linked 1:1 with auth.users)
-- ---------------------------------------------------------------------------
create table public.users (
  id              char(30)    primary key,                      -- 'usr_...'
  auth_user_id    uuid        unique not null references auth.users(id) on delete cascade,
  organization_id char(30)    not null references public.organizations(id),
  email           citext      unique not null,
  role            text        not null check (role in ('admin','reviewer','interviewer')),
  disabled_at     timestamptz,
  created_at      timestamptz not null default now()
);

create index users_org_idx on public.users (organization_id);

-- ---------------------------------------------------------------------------
-- integrations (optional SDK-mode)
-- ---------------------------------------------------------------------------
create table public.integrations (
  id              char(30)    primary key,                      -- 'int_...'
  organization_id char(30)    not null references public.organizations(id) on delete cascade,
  platform        text        not null check (platform in ('coderpad','hackerrank','custom')),
  sdk_token_hash  text        not null,
  url_patterns    jsonb       not null default '[]',
  active          boolean     not null default true,
  created_at      timestamptz not null default now()
);

create index integrations_org_idx on public.integrations (organization_id);

-- ---------------------------------------------------------------------------
-- calendar integrations
-- ---------------------------------------------------------------------------
create table public.calendar_integrations (
  id                      char(30)    primary key,              -- 'cal_...'
  organization_id         char(30)    not null references public.organizations(id) on delete cascade,
  provider                text        not null check (provider in ('google','microsoft','apple')),
  encrypted_refresh_token bytea       not null,
  last_sync_at            timestamptz,
  sync_cursor             text,
  created_at              timestamptz not null default now()
);

create index calendar_integrations_org_idx
  on public.calendar_integrations (organization_id);

create table public.calendar_user_links (
  id                      char(30)    primary key,              -- 'cul_...'
  calendar_integration_id char(30)    not null references public.calendar_integrations(id) on delete cascade,
  user_id                 char(30)    not null references public.users(id) on delete cascade,
  external_user_id        text        not null,
  include_in_sync         boolean     not null default true
);

create unique index calendar_user_links_unique
  on public.calendar_user_links (calendar_integration_id, user_id);

-- ---------------------------------------------------------------------------
-- sessions
-- ---------------------------------------------------------------------------
create table public.sessions (
  id                      char(30)    primary key,              -- 'sess_...'
  organization_id         char(30)    not null references public.organizations(id) on delete cascade,
  integration_id          char(30)    references public.integrations(id) on delete set null,
  candidate_email         text,
  interview_external_id   text,
  expected_start          timestamptz,
  expected_end            timestamptz,
  started_at              timestamptz,
  ended_at                timestamptz,
  state                   text        not null default 'pending' check (state in ('pending','active','inactive','ended','expired')),
  helper_pubkey           bytea,
  helper_version          text,
  helper_os               text,
  risk_score              integer     not null default 0,
  score_tier              text        not null default 'clean' check (score_tier in ('clean','flag','alert','critical')),
  candidate_session_token text        unique,
  metadata                jsonb       not null default '{}',
  created_at              timestamptz not null default now()
);

create index sessions_org_started_idx
  on public.sessions (organization_id, started_at desc);

create index sessions_active_idx
  on public.sessions (state) where state = 'active';

-- ---------------------------------------------------------------------------
-- signals (partitioned by hash(session_id))
-- ---------------------------------------------------------------------------
create table public.signals (
  id                     char(30)    not null,                  -- 'sig_...'
  session_id             char(30)    not null references public.sessions(id) on delete cascade,
  organization_id        char(30)    not null,                  -- denormalized for RLS perf
  kind                   text        not null,
  severity               text        not null check (severity in ('info','low','medium','high')),
  first_seen             timestamptz not null,
  last_seen              timestamptz not null,
  evidence               jsonb       not null,
  matched_allowlist      boolean     not null default false,
  matched_denylist_entry text,
  weight                 integer     not null default 0,
  dedup_key              text        not null,
  created_at             timestamptz not null default now(),
  primary key (session_id, id)
) partition by hash (session_id);

-- 16 partitions. Phase 2 scoring trigger writes into these via the parent.
do $$
begin
  for i in 0..15 loop
    execute format(
      'create table public.signals_p%s partition of public.signals for values with (modulus 16, remainder %s)',
      i, i
    );
  end loop;
end $$;

create unique index signals_dedup_uk on public.signals (session_id, dedup_key);
create index signals_session_kind_idx on public.signals (session_id, kind);

-- ---------------------------------------------------------------------------
-- score_events (realtime fanout for dashboard)
-- ---------------------------------------------------------------------------
create table public.score_events (
  id              bigserial   primary key,
  session_id      char(30)    not null references public.sessions(id) on delete cascade,
  organization_id char(30)    not null,
  event_type      text        not null check (event_type in ('threshold_crossed','recomputed')),
  old_tier        text,
  new_tier        text,
  new_score       integer     not null,
  created_at      timestamptz not null default now()
);

create index score_events_session_idx on public.score_events (session_id, id desc);

-- ---------------------------------------------------------------------------
-- reviews
-- ---------------------------------------------------------------------------
create table public.reviews (
  id              char(30)    primary key,
  session_id      char(30)    not null references public.sessions(id) on delete cascade,
  organization_id char(30)    not null,
  reviewer_id     char(30)    not null references public.users(id),
  decision        text        not null check (decision in ('confirmed','false_positive','inconclusive')),
  notes           text,
  decided_at      timestamptz not null default now()
);

create index reviews_session_idx on public.reviews (session_id);

-- ---------------------------------------------------------------------------
-- appeals
-- ---------------------------------------------------------------------------
create table public.appeals (
  id                    char(30)    primary key,
  session_id            char(30)    not null references public.sessions(id) on delete cascade,
  organization_id       char(30)    not null,
  signal_id             char(30),
  candidate_explanation text        not null,
  attachments           jsonb       not null default '[]',
  submitted_at          timestamptz not null default now(),
  resolution            text        check (resolution in ('granted','denied')),
  resolved_by           char(30)    references public.users(id),
  resolved_at           timestamptz,
  resolution_notes      text
);

create index appeals_session_idx  on public.appeals (session_id);
create index appeals_unresolved_idx
  on public.appeals (organization_id, submitted_at desc)
  where resolution is null;

-- ---------------------------------------------------------------------------
-- manifests (allowlist/denylist, signed)
-- ---------------------------------------------------------------------------
create table public.manifests (
  id            char(30)    primary key,
  version       integer     unique not null,
  body          jsonb       not null,
  signature     bytea,
  signing_keyid text,
  status        text        not null check (status in ('proposed','approved','published','superseded','revoked')),
  proposed_by   char(30)    references public.users(id),
  proposed_at   timestamptz not null default now(),
  approved_by   char(30)[]  not null default '{}',
  published_at  timestamptz,
  rationale     text
);

create index manifests_status_idx on public.manifests (status, version desc);

-- ---------------------------------------------------------------------------
-- scoring configs
-- ---------------------------------------------------------------------------
create table public.scoring_configs (
  id           char(30)    primary key,
  version      integer     unique not null,
  body         jsonb       not null,
  signature    bytea,
  activated_at timestamptz
);

create index scoring_configs_active_idx
  on public.scoring_configs (activated_at desc);

-- ---------------------------------------------------------------------------
-- webhooks
-- ---------------------------------------------------------------------------
create table public.webhooks (
  id                  char(30)    primary key,
  organization_id     char(30)    not null references public.organizations(id) on delete cascade,
  url                 text        not null,
  events              text[]      not null,
  signing_secret_hash text        not null,
  active              boolean     not null default true,
  created_at          timestamptz not null default now()
);

create table public.webhook_deliveries (
  id                 char(30)    primary key,
  webhook_id         char(30)    not null references public.webhooks(id) on delete cascade,
  event_type         text        not null,
  payload            jsonb       not null,
  attempt_count      integer     not null default 0,
  last_status_code   integer,
  last_response_body text,
  delivered_at       timestamptz,
  next_retry_at      timestamptz
);

create index webhook_deliveries_pending_idx
  on public.webhook_deliveries (next_retry_at)
  where delivered_at is null;

-- ---------------------------------------------------------------------------
-- session_heartbeats — last helper heartbeat per session, for cron timeout
-- (docs/technical.md §15.2)
-- ---------------------------------------------------------------------------
create table public.session_heartbeats (
  session_id char(30)    primary key references public.sessions(id) on delete cascade,
  last_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- audit_log (append-only)
-- ---------------------------------------------------------------------------
create table public.audit_log (
  id              bigserial   primary key,
  ts              timestamptz not null default now(),
  actor_id        char(30),
  actor_type      text        check (actor_type in ('user','system','helper')),
  organization_id char(30),
  action          text        not null,
  target_type     text,
  target_id       text,
  details         jsonb,
  ip_address      inet
);

create index audit_log_org_ts_idx  on public.audit_log (organization_id, ts desc);
create index audit_log_action_idx  on public.audit_log (action, ts desc);

-- ---------------------------------------------------------------------------
-- comment on tables (shows up in Supabase Studio)
-- ---------------------------------------------------------------------------
comment on table public.organizations  is 'Tenant root. One per customer.';
comment on table public.users          is 'Dashboard users. 1:1 with auth.users via auth_user_id.';
comment on table public.sessions       is 'Interview sessions. Scoped to organization_id. RLS-enforced.';
comment on table public.signals        is 'Detection signals from the helper. Partitioned by hash(session_id).';
comment on table public.score_events   is 'Emitted when a session score crosses a tier threshold. Drives realtime fanout.';
comment on table public.manifests      is 'Signed allowlist/denylist for the helper. 2-reviewer approval.';
comment on table public.scoring_configs is 'Versioned scoring weights. Active version chosen by activated_at desc.';
comment on table public.audit_log       is 'Append-only operational audit. Do not delete rows.';
