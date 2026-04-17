-- Phase 1 — triggers and helper functions.
-- See docs/technical.md §15.

-- ---------------------------------------------------------------------------
-- ULID helper
-- ---------------------------------------------------------------------------
-- Postgres doesn't ship ULID natively. We use a simple prefixed UUIDv4 (hex,
-- 26 chars + 4-char prefix = 30 chars) — lexicographically sortable is nice
-- but not required by the schema. The helper (Rust) emits real ULIDs; the DB
-- accepts any 30-char string.
--
-- Kept as a SECURITY DEFINER function so Edge Functions can mint IDs without
-- exposing pgcrypto directly.

create or replace function public.make_id(prefix text)
returns char(30)
language plpgsql
volatile
as $$
declare
  suffix_len integer;
begin
  if length(prefix) not between 1 and 5 then
    raise exception 'prefix must be 1–5 chars, got: %', prefix;
  end if;
  -- Total width is char(30): prefix + '_' + random suffix. A UUIDv4 rendered
  -- as hex is 32 chars; we truncate to fit. 24 hex chars = 96 bits of
  -- entropy, which is enough for collision resistance at our scale.
  suffix_len := 30 - length(prefix) - 1;
  return (prefix || '_' ||
          substring(replace(gen_random_uuid()::text, '-', '') from 1 for suffix_len)
         )::char(30);
end;
$$;

-- ---------------------------------------------------------------------------
-- Scoring trigger (docs §15.1)
-- ---------------------------------------------------------------------------
-- On signal insert:
--   1. Look up weight from active scoring_configs.
--   2. If matched_allowlist or no weight, skip.
--   3. Update session.risk_score and score_tier.
--   4. If tier changed, insert score_events row (realtime fanout).

create or replace function public.trigger_score_on_signal_insert()
returns trigger
language plpgsql
as $$
declare
  new_weight integer;
  old_tier   text;
  new_tier   text;
  new_score  integer;
  thresholds jsonb;
begin
  -- skip when allowlisted
  if new.matched_allowlist then
    return new;
  end if;

  -- weight lookup from active scoring config
  select (body -> 'weights' -> new.kind ->> 'base')::integer
    into new_weight
    from public.scoring_configs
    where activated_at is not null
    order by activated_at desc
    limit 1;

  if new_weight is null then
    return new;
  end if;

  -- record the weight on the signal itself for audit
  new.weight := new_weight;

  -- read current tier and thresholds
  select score_thresholds
    into thresholds
    from public.organizations
    where id = new.organization_id;

  select score_tier
    into old_tier
    from public.sessions
    where id = new.session_id;

  -- apply weighted sum
  update public.sessions
     set risk_score = risk_score + new_weight,
         score_tier = case
           when risk_score + new_weight >= (thresholds ->> 'critical')::integer then 'critical'
           when risk_score + new_weight >= (thresholds ->> 'alert')::integer    then 'alert'
           when risk_score + new_weight >= (thresholds ->> 'flag')::integer     then 'flag'
           else 'clean'
         end
   where id = new.session_id
   returning score_tier, risk_score into new_tier, new_score;

  -- emit score_events row only on tier change
  if old_tier is distinct from new_tier then
    insert into public.score_events (session_id, organization_id, event_type, old_tier, new_tier, new_score)
    values (new.session_id, new.organization_id, 'threshold_crossed', old_tier, new_tier, new_score);
  end if;

  return new;
end;
$$;

create trigger signals_score_trg
  before insert on public.signals
  for each row execute function public.trigger_score_on_signal_insert();

-- ---------------------------------------------------------------------------
-- auth.users → public.users sync
-- ---------------------------------------------------------------------------
-- On new auth.users row, create a public.users row and populate app_metadata
-- with organization_id + role so RLS JWT claims work on next login.
--
-- Org resolution:
--   1. invite_code in raw_user_meta_data overrides everything (unused in
--      Phase 1 — scaffold).
--   2. match lower(sso_domain) against the email domain.
--   3. otherwise, skip the public.users insert — the user exists in auth
--      but has no tenant context and the dashboard will show the "you're
--      not a member of any organization yet" state.

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  domain        text;
  target_org_id char(30);
  new_user_id   char(30);
  default_role  text;
begin
  domain := lower(split_part(new.email, '@', 2));

  select id
    into target_org_id
    from public.organizations
    where lower(sso_domain) = domain
      and deleted_at is null
    limit 1;

  if target_org_id is null then
    -- Phase 1: surface "no org yet" via empty dashboard state.
    return new;
  end if;

  default_role := 'interviewer';

  new_user_id := public.make_id('usr');

  insert into public.users (id, auth_user_id, organization_id, email, role)
  values (new_user_id, new.id, target_org_id, new.email, default_role);

  -- Write JWT claims so RLS works on next login.
  update auth.users
     set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
       || jsonb_build_object(
            'organization_id', target_org_id,
            'role',            default_role
          )
   where id = new.id;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- ---------------------------------------------------------------------------
-- session timeout cron
-- ---------------------------------------------------------------------------
-- Require pg_cron for this to fire. Supabase enables pg_cron in hosted
-- projects; locally the supabase/config.toml does not. We guard the
-- cron.schedule call so `supabase db reset` works without pg_cron.

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule(
      'session-timeout',
      '* * * * *',
      $cron$
        update public.sessions
           set state = 'inactive'
         where state = 'active'
           and coalesce(
                 (select last_at from public.session_heartbeats h where h.session_id = sessions.id),
                 started_at
               ) < now() - interval '60 seconds'
      $cron$
    );
  end if;
end $$;
