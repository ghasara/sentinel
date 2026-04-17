-- Phase 9 — recompute session score on granted appeal.
--
-- When appeals.resolution transitions to 'granted' for a specific signal,
-- zero that signal's weight and recompute sessions.risk_score + score_tier
-- from the weighted sum of remaining non-allowlisted, non-zeroed signals.
--
-- We also emit a score_events row (event_type='recomputed') so the
-- dashboard refreshes via Realtime.

create or replace function public.trigger_apply_appeal_grant()
returns trigger
language plpgsql
as $$
declare
  sess_org    char(30);
  new_score   integer;
  old_tier    text;
  new_tier    text;
  thresholds  jsonb;
begin
  -- Only fire when resolution becomes 'granted' for a signal-bound appeal.
  if new.resolution is not distinct from old.resolution then
    return new;
  end if;
  if new.resolution <> 'granted' or new.signal_id is null then
    return new;
  end if;

  -- Zero the signal's weight.
  update public.signals
     set weight = 0,
         matched_allowlist = true
   where id = new.signal_id;

  -- Recompute the session's risk_score as the sum of remaining non-
  -- allowlisted weights.
  select organization_id into sess_org from public.sessions where id = new.session_id;
  select score_thresholds into thresholds from public.organizations where id = sess_org;

  select coalesce(sum(weight), 0) into new_score
    from public.signals
    where session_id = new.session_id
      and matched_allowlist = false;

  select score_tier into old_tier from public.sessions where id = new.session_id;

  update public.sessions
     set risk_score = new_score,
         score_tier = case
           when new_score >= (thresholds ->> 'critical')::integer then 'critical'
           when new_score >= (thresholds ->> 'alert')::integer    then 'alert'
           when new_score >= (thresholds ->> 'flag')::integer     then 'flag'
           else 'clean'
         end
   where id = new.session_id
   returning score_tier into new_tier;

  insert into public.score_events
    (session_id, organization_id, event_type, old_tier, new_tier, new_score)
    values (new.session_id, sess_org, 'recomputed', old_tier, new_tier, new_score);

  return new;
end;
$$;

create trigger appeals_apply_grant_trg
  after update of resolution on public.appeals
  for each row execute function public.trigger_apply_appeal_grant();
