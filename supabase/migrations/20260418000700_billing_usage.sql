-- Phase 12 — billing + usage metering.
--
-- `billing_subscriptions` tracks the Stripe state per organization. We keep
-- the Stripe ids and the authoritative status separate from `organizations`
-- so we can hot-swap providers (or self-host billing later) without touching
-- tenant tables.
--
-- `usage_counters` rolls up per-org, per-day counts for anything billable.
-- Signals-ingest doesn't touch this table on the hot path; a daily pg_cron
-- job aggregates from `sessions` + `signals`.

create table public.billing_subscriptions (
  id                    char(30)    primary key,
  organization_id       char(30)    unique not null references public.organizations(id) on delete cascade,
  stripe_customer_id    text        unique,
  stripe_subscription_id text       unique,
  plan                  text        not null check (plan in ('starter','team','enterprise')),
  status                text        not null check (status in (
                          'trialing','active','past_due','canceled','unpaid','incomplete'
                        )),
  current_period_start  timestamptz,
  current_period_end    timestamptz,
  canceled_at           timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

alter table public.billing_subscriptions enable row level security;

create policy billing_subscriptions_admin_read on public.billing_subscriptions for select
  using (
    organization_id = public.jwt_org_id()
    and public.jwt_role() = 'admin'
  );
-- Writes go through the Edge Function via service-role; no user write policy.

create table public.usage_counters (
  organization_id char(30)    not null references public.organizations(id) on delete cascade,
  day             date        not null,
  sessions_count  integer     not null default 0,
  signals_count   integer     not null default 0,
  updated_at      timestamptz not null default now(),
  primary key (organization_id, day)
);

alter table public.usage_counters enable row level security;

create policy usage_counters_admin_read on public.usage_counters for select
  using (
    organization_id = public.jwt_org_id()
    and public.jwt_role() in ('admin','reviewer')
  );

-- Aggregator function. Run daily via pg_cron (if enabled); otherwise an
-- Edge Function tick can call it.
create or replace function public.recompute_usage(day_arg date)
returns void
language plpgsql
as $$
begin
  insert into public.usage_counters (organization_id, day, sessions_count, signals_count, updated_at)
  select s.organization_id,
         day_arg,
         count(distinct s.id),
         coalesce(sum((select count(*) from public.signals sig where sig.session_id = s.id)), 0),
         now()
    from public.sessions s
    where s.started_at::date = day_arg
   group by s.organization_id
  on conflict (organization_id, day) do update
    set sessions_count = excluded.sessions_count,
        signals_count  = excluded.signals_count,
        updated_at     = now();
end;
$$;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule(
      'recompute-usage',
      '5 0 * * *',
      'select public.recompute_usage((now() - interval ''1 day'')::date)'
    );
  end if;
end $$;
