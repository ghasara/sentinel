-- Phase 1 — RLS policies.
-- See docs/technical.md §14 and docs/security.md.
--
-- Pattern: every tenant table checks
--   app_metadata.organization_id claim for dashboard users,
--   plus a helper-role escape for signals/session writes bound to auth.jwt() ->> 'sub'.
--
-- Helper JWTs (minted in Phase 2's session-attach Edge Function) carry:
--   role = 'helper', sub = session_id, org_id claim in app_metadata.

-- Helper: extract org_id from JWT. Kept in one place so policies stay terse.
create or replace function public.jwt_org_id() returns char(30) language sql stable as $$
  select coalesce(
    (auth.jwt() -> 'app_metadata' ->> 'organization_id'),
    (auth.jwt() ->> 'organization_id')
  )::char(30)
$$;

create or replace function public.jwt_role() returns text language sql stable as $$
  select coalesce(
    (auth.jwt() -> 'app_metadata' ->> 'role'),
    (auth.jwt() ->> 'role')
  )
$$;

create or replace function public.jwt_is_helper() returns boolean language sql stable as $$
  select (auth.jwt() ->> 'role') = 'helper'
$$;

-- ---------------------------------------------------------------------------
-- organizations
-- ---------------------------------------------------------------------------
alter table public.organizations enable row level security;

create policy organizations_read on public.organizations for select
  using (id = public.jwt_org_id());

create policy organizations_admin_update on public.organizations for update
  using  (id = public.jwt_org_id() and public.jwt_role() = 'admin')
  with check (id = public.jwt_org_id() and public.jwt_role() = 'admin');

-- ---------------------------------------------------------------------------
-- users
-- ---------------------------------------------------------------------------
alter table public.users enable row level security;

create policy users_read on public.users for select
  using (organization_id = public.jwt_org_id());

create policy users_self_update on public.users for update
  using  (auth_user_id = auth.uid())
  with check (auth_user_id = auth.uid() and organization_id = public.jwt_org_id());

create policy users_admin_manage on public.users for all
  using  (organization_id = public.jwt_org_id() and public.jwt_role() = 'admin')
  with check (organization_id = public.jwt_org_id() and public.jwt_role() = 'admin');

-- ---------------------------------------------------------------------------
-- integrations
-- ---------------------------------------------------------------------------
alter table public.integrations enable row level security;

create policy integrations_read on public.integrations for select
  using (organization_id = public.jwt_org_id());

create policy integrations_admin_write on public.integrations for all
  using  (organization_id = public.jwt_org_id() and public.jwt_role() = 'admin')
  with check (organization_id = public.jwt_org_id() and public.jwt_role() = 'admin');

-- ---------------------------------------------------------------------------
-- calendar integrations
-- ---------------------------------------------------------------------------
alter table public.calendar_integrations enable row level security;

create policy calendar_integrations_read on public.calendar_integrations for select
  using (organization_id = public.jwt_org_id());

create policy calendar_integrations_admin_write on public.calendar_integrations for all
  using  (organization_id = public.jwt_org_id() and public.jwt_role() = 'admin')
  with check (organization_id = public.jwt_org_id() and public.jwt_role() = 'admin');

alter table public.calendar_user_links enable row level security;

create policy calendar_user_links_read on public.calendar_user_links for select
  using (
    exists (
      select 1 from public.calendar_integrations ci
      where ci.id = calendar_user_links.calendar_integration_id
        and ci.organization_id = public.jwt_org_id()
    )
  );

create policy calendar_user_links_admin_write on public.calendar_user_links for all
  using (
    public.jwt_role() = 'admin' and exists (
      select 1 from public.calendar_integrations ci
      where ci.id = calendar_user_links.calendar_integration_id
        and ci.organization_id = public.jwt_org_id()
    )
  )
  with check (
    public.jwt_role() = 'admin' and exists (
      select 1 from public.calendar_integrations ci
      where ci.id = calendar_user_links.calendar_integration_id
        and ci.organization_id = public.jwt_org_id()
    )
  );

-- ---------------------------------------------------------------------------
-- sessions
-- ---------------------------------------------------------------------------
alter table public.sessions enable row level security;

create policy sessions_read on public.sessions for select
  using (
    organization_id = public.jwt_org_id()
    or (public.jwt_is_helper() and id = (auth.jwt() ->> 'sub'))
  );

create policy sessions_helper_update on public.sessions for update
  using  (public.jwt_is_helper() and id = (auth.jwt() ->> 'sub'))
  with check (public.jwt_is_helper() and id = (auth.jwt() ->> 'sub'));

-- Dashboard writes happen through service-role / Edge Functions. No direct
-- user-role write policy on sessions.

-- ---------------------------------------------------------------------------
-- signals
-- ---------------------------------------------------------------------------
alter table public.signals enable row level security;

create policy signals_read on public.signals for select
  using (organization_id = public.jwt_org_id());

create policy signals_helper_insert on public.signals for insert
  with check (
    public.jwt_is_helper()
    and session_id = (auth.jwt() ->> 'sub')
  );

-- ---------------------------------------------------------------------------
-- score_events
-- ---------------------------------------------------------------------------
alter table public.score_events enable row level security;

create policy score_events_read on public.score_events for select
  using (organization_id = public.jwt_org_id());

-- ---------------------------------------------------------------------------
-- reviews
-- ---------------------------------------------------------------------------
alter table public.reviews enable row level security;

create policy reviews_read on public.reviews for select
  using (organization_id = public.jwt_org_id());

create policy reviews_write on public.reviews for insert
  with check (
    organization_id = public.jwt_org_id()
    and public.jwt_role() in ('admin','reviewer')
    and exists (
      select 1 from public.users u
      where u.id = reviewer_id
        and u.auth_user_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- appeals
-- ---------------------------------------------------------------------------
alter table public.appeals enable row level security;

create policy appeals_read on public.appeals for select
  using (organization_id = public.jwt_org_id());

create policy appeals_reviewer_update on public.appeals for update
  using  (organization_id = public.jwt_org_id() and public.jwt_role() in ('admin','reviewer'))
  with check (organization_id = public.jwt_org_id() and public.jwt_role() in ('admin','reviewer'));

-- ---------------------------------------------------------------------------
-- manifests (global — all orgs see the current published manifest)
-- ---------------------------------------------------------------------------
alter table public.manifests enable row level security;

create policy manifests_read on public.manifests for select
  using (status in ('published','superseded','revoked') or public.jwt_role() in ('admin','reviewer'));

create policy manifests_reviewer_propose on public.manifests for insert
  with check (public.jwt_role() in ('admin','reviewer'));

create policy manifests_reviewer_update on public.manifests for update
  using  (public.jwt_role() in ('admin','reviewer'))
  with check (public.jwt_role() in ('admin','reviewer'));

-- ---------------------------------------------------------------------------
-- scoring_configs: global read, no user writes (service role only)
-- ---------------------------------------------------------------------------
alter table public.scoring_configs enable row level security;

create policy scoring_configs_read on public.scoring_configs for select
  using (true);

-- ---------------------------------------------------------------------------
-- webhooks
-- ---------------------------------------------------------------------------
alter table public.webhooks enable row level security;

create policy webhooks_admin_rw on public.webhooks for all
  using  (organization_id = public.jwt_org_id() and public.jwt_role() = 'admin')
  with check (organization_id = public.jwt_org_id() and public.jwt_role() = 'admin');

alter table public.webhook_deliveries enable row level security;

create policy webhook_deliveries_admin_read on public.webhook_deliveries for select
  using (
    exists (
      select 1 from public.webhooks w
      where w.id = webhook_deliveries.webhook_id
        and w.organization_id = public.jwt_org_id()
        and public.jwt_role() = 'admin'
    )
  );

-- ---------------------------------------------------------------------------
-- session_heartbeats — helper writes own row only
-- ---------------------------------------------------------------------------
alter table public.session_heartbeats enable row level security;

create policy session_heartbeats_read on public.session_heartbeats for select
  using (
    exists (
      select 1 from public.sessions s
      where s.id = session_heartbeats.session_id
        and s.organization_id = public.jwt_org_id()
    )
  );

create policy session_heartbeats_helper_upsert on public.session_heartbeats for insert
  with check (public.jwt_is_helper() and session_id = (auth.jwt() ->> 'sub'));

create policy session_heartbeats_helper_update on public.session_heartbeats for update
  using  (public.jwt_is_helper() and session_id = (auth.jwt() ->> 'sub'))
  with check (public.jwt_is_helper() and session_id = (auth.jwt() ->> 'sub'));

-- ---------------------------------------------------------------------------
-- audit_log — org-scoped read for admins only
-- ---------------------------------------------------------------------------
alter table public.audit_log enable row level security;

create policy audit_log_admin_read on public.audit_log for select
  using (organization_id = public.jwt_org_id() and public.jwt_role() = 'admin');

-- Service role (Edge Functions) bypasses RLS; inserts via service role are
-- the intended write path for audit_log.
