-- Dev seed data. Re-applied by `supabase db reset`.
-- Creates 2 orgs + 10 sample sessions to exercise RLS and the dashboard
-- session list. Auth users / public.users are created via
-- scripts/seed-auth.ts (Phase 1) once Supabase is running — the trigger
-- handle_new_auth_user does the linking.

do $$
declare
  org_acme   char(30);
  org_globex char(30);
  sess_id    char(30);
  i          integer;
begin
  -- Orgs
  org_acme   := public.make_id('org');
  org_globex := public.make_id('org');

  insert into public.organizations (id, name, sso_domain, plan, region)
    values (org_acme,   'Acme',   'acme.test',   'team',    'us');

  insert into public.organizations (id, name, sso_domain, plan, region)
    values (org_globex, 'Globex', 'globex.test', 'starter', 'us');

  -- Sample sessions across both orgs, exercising every score tier.
  for i in 1..10 loop
    sess_id := public.make_id('sess');
    insert into public.sessions (
      id, organization_id, candidate_email, state, started_at, ended_at,
      risk_score, score_tier
    ) values (
      sess_id,
      case when i <= 6 then org_acme else org_globex end,
      format('candidate%s@applicant.example', i),
      case when i % 4 = 0 then 'active' else 'ended' end,
      now() - (i || ' hours')::interval,
      case when i % 4 = 0 then null else now() - ((i - 1) || ' hours')::interval end,
      case
        when i = 1 then 145  -- critical, for UI demo
        when i = 3 then  62  -- flag
        when i = 5 then  92  -- alert
        else               0  -- clean
      end,
      case
        when i = 1 then 'critical'
        when i = 3 then 'flag'
        when i = 5 then 'alert'
        else             'clean'
      end
    );
  end loop;
end $$;

-- Sanity check: scoring config must be active post-migrations.
do $$
begin
  if (select count(*) from public.scoring_configs where activated_at is not null) = 0 then
    raise exception 'No active scoring_config after migrations — seed failed';
  end if;
end $$;
