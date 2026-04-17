-- RLS policy tests.
--
-- Run against a reset local DB:
--   supabase db reset
--   pnpm supabase:rls-test
--
-- All work runs inside a single transaction and ROLLBACKs at the end so the
-- database is left untouched. Each check sets request.jwt.claims to simulate
-- a specific identity, then asserts expected visibility.

begin;

-- Create helpers schema (safe if exists).
create schema if not exists tests;

create or replace function tests.as_user(auth_id uuid, org_id char(30), role_ text)
returns void language plpgsql as $$
begin
  perform set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub',  auth_id::text,
      'role', 'authenticated',
      'app_metadata', jsonb_build_object(
        'organization_id', org_id,
        'role',            role_
      )
    )::text,
    true
  );
end;
$$;

create or replace function tests.as_helper(session_id char(30), org_id char(30))
returns void language plpgsql as $$
begin
  perform set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub',  session_id,
      'role', 'helper',
      'app_metadata', jsonb_build_object('organization_id', org_id)
    )::text,
    true
  );
end;
$$;

-- -----------------------------------------------------------------------
-- Fixtures (run as superuser to bypass RLS during setup)
-- -----------------------------------------------------------------------
do $$
declare
  org_a  char(30) := public.make_id('org');
  org_b  char(30) := public.make_id('org');
  user_a char(30) := public.make_id('usr');
  user_b char(30) := public.make_id('usr');
  sess_a char(30) := public.make_id('sess');
  sess_b char(30) := public.make_id('sess');
  auth_a uuid     := gen_random_uuid();
  auth_b uuid     := gen_random_uuid();
begin
  insert into public.organizations (id, name, sso_domain) values (org_a, 'RLS Org A', 'rls-a.test');
  insert into public.organizations (id, name, sso_domain) values (org_b, 'RLS Org B', 'rls-b.test');

  -- Bypass the auth → users trigger for this test; we insert public.users
  -- directly to pin the ids we're checking against.
  alter table auth.users disable trigger on_auth_user_created;
  insert into auth.users (id, email, instance_id)
    values (auth_a, 'a@rls-a.test', '00000000-0000-0000-0000-000000000000');
  insert into auth.users (id, email, instance_id)
    values (auth_b, 'b@rls-b.test', '00000000-0000-0000-0000-000000000000');
  alter table auth.users enable trigger on_auth_user_created;

  insert into public.users (id, auth_user_id, organization_id, email, role)
    values (user_a, auth_a, org_a, 'a@rls-a.test', 'reviewer');
  insert into public.users (id, auth_user_id, organization_id, email, role)
    values (user_b, auth_b, org_b, 'b@rls-b.test', 'reviewer');

  insert into public.sessions (id, organization_id, candidate_email, state)
    values (sess_a, org_a, 'a-cand@ext.test', 'ended');
  insert into public.sessions (id, organization_id, candidate_email, state)
    values (sess_b, org_b, 'b-cand@ext.test', 'ended');

  perform set_config('tests.org_a',  org_a,  false);
  perform set_config('tests.org_b',  org_b,  false);
  perform set_config('tests.user_a', user_a, false);
  perform set_config('tests.user_b', user_b, false);
  perform set_config('tests.sess_a', sess_a, false);
  perform set_config('tests.sess_b', sess_b, false);
  perform set_config('tests.auth_a', auth_a::text, false);
  perform set_config('tests.auth_b', auth_b::text, false);
end $$;

-- -----------------------------------------------------------------------
-- Switch to the `authenticated` role to actually exercise RLS.
-- -----------------------------------------------------------------------
set local role authenticated;

-- 1. Org A reviewer sees exactly 1 session (their own).
do $$
declare
  visible_count integer;
begin
  perform tests.as_user(
    current_setting('tests.auth_a')::uuid,
    current_setting('tests.org_a'),
    'reviewer'
  );
  select count(*) into visible_count from public.sessions;
  if visible_count <> 1 then
    raise exception 'RLS fail: Org A reviewer sees % sessions, expected 1', visible_count;
  end if;
  if not exists (
    select 1 from public.sessions where id = current_setting('tests.sess_a')
  ) then
    raise exception 'RLS fail: Org A reviewer cannot see their own session';
  end if;
end $$;

-- 2. Org A reviewer cannot see Org B session.
do $$
begin
  perform tests.as_user(
    current_setting('tests.auth_a')::uuid,
    current_setting('tests.org_a'),
    'reviewer'
  );
  if exists (
    select 1 from public.sessions where id = current_setting('tests.sess_b')
  ) then
    raise exception 'RLS fail: Org A reviewer can see Org B session';
  end if;
end $$;

-- 3. Helper JWT sees only its own session.
do $$
declare
  visible_count integer;
begin
  perform tests.as_helper(
    current_setting('tests.sess_a'),
    current_setting('tests.org_a')
  );
  select count(*) into visible_count from public.sessions;
  if visible_count <> 1 then
    raise exception 'RLS fail: helper sees % sessions, expected 1', visible_count;
  end if;
end $$;

-- 4. Helper JWT cannot insert a signal for a different session.
do $$
declare
  errored boolean := false;
begin
  perform tests.as_helper(
    current_setting('tests.sess_a'),
    current_setting('tests.org_a')
  );
  begin
    insert into public.signals (
      id, session_id, organization_id, kind, severity,
      first_seen, last_seen, evidence, dedup_key
    ) values (
      public.make_id('sig'),
      current_setting('tests.sess_b'),  -- WRONG session
      current_setting('tests.org_b'),
      'protected_window',
      'high',
      now(), now(),
      '{}'::jsonb,
      'x'
    );
  exception when others then
    errored := true;
  end;
  if not errored then
    raise exception 'RLS fail: helper inserted a signal on the wrong session';
  end if;
end $$;

-- 5. Admin sees exactly their own organization.
do $$
declare
  visible_orgs integer;
begin
  perform tests.as_user(
    current_setting('tests.auth_a')::uuid,
    current_setting('tests.org_a'),
    'admin'
  );
  select count(*) into visible_orgs from public.organizations;
  if visible_orgs <> 1 then
    raise exception 'RLS fail: admin sees % orgs, expected exactly 1', visible_orgs;
  end if;
end $$;

-- 6. Any authenticated user can read scoring_configs (global config).
do $$
begin
  perform tests.as_user(
    current_setting('tests.auth_a')::uuid,
    current_setting('tests.org_a'),
    'interviewer'
  );
  if not exists (select 1 from public.scoring_configs where activated_at is not null) then
    raise exception 'RLS fail: authenticated user cannot read scoring_configs';
  end if;
end $$;

reset role;

select 'ALL RLS TESTS PASSED' as result;

rollback;
