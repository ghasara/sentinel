import Link from 'next/link';
import type { Route } from 'next';
import { createServerSupabaseClient } from '../../lib/supabase/server';
import { ScorePill } from '../_components/score-pill';
import type { Database, ScoreTier, SessionState } from '../../lib/types/database';
import { SessionListRealtime } from './_realtime';

type SessionRow = Database['public']['Tables']['sessions']['Row'];

export const dynamic = 'force-dynamic';

/**
 * Sessions list — org-scoped via RLS.
 *
 * Filters come from query string: ?tier=alert&state=active. Phase 11 adds a
 * proper filter UI with URL sync.
 */
export default async function SessionsPage({
  searchParams,
}: {
  searchParams: { tier?: string; state?: string };
}) {
  const supabase = createServerSupabaseClient();

  let q = supabase
    .from('sessions')
    .select('id, candidate_email, started_at, ended_at, state, risk_score, score_tier, helper_os')
    .order('started_at', { ascending: false })
    .limit(100);

  if (searchParams.tier && isTier(searchParams.tier)) {
    q = q.eq('score_tier', searchParams.tier);
  }
  if (searchParams.state && isState(searchParams.state)) {
    q = q.eq('state', searchParams.state);
  }

  const { data: rows, error } = await q;
  if (error) {
    return (
      <div className="rounded border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        Failed to load sessions: {error.message}
      </div>
    );
  }

  const sessions = (rows ?? []) as Pick<
    SessionRow,
    | 'id'
    | 'candidate_email'
    | 'started_at'
    | 'ended_at'
    | 'state'
    | 'risk_score'
    | 'score_tier'
    | 'helper_os'
  >[];

  return (
    <div className="space-y-4">
      <header className="flex items-end justify-between">
        <div>
          <h1 className="text-lg font-semibold">Sessions</h1>
          <p className="text-xs text-neutral-500">
            {sessions.length} session{sessions.length === 1 ? '' : 's'} visible in your
            organization.
          </p>
        </div>
        <FilterBar tier={searchParams.tier} state={searchParams.state} />
      </header>

      {sessions.length === 0 ? (
        <div className="rounded border border-neutral-200 bg-neutral-50 p-6 text-sm text-neutral-600">
          No sessions match your filters.
        </div>
      ) : (
        <div className="overflow-hidden rounded border border-neutral-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500">
              <tr>
                <th className="px-4 py-2 text-left">Session</th>
                <th className="px-4 py-2 text-left">Candidate</th>
                <th className="px-4 py-2 text-left">Started</th>
                <th className="px-4 py-2 text-left">State</th>
                <th className="px-4 py-2 text-left">Score</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => (
                <tr key={s.id} className="border-t border-neutral-100 hover:bg-neutral-50">
                  <td className="px-4 py-2">
                    <Link
                      className="font-mono text-xs text-blue-700 hover:underline"
                      href={`/sessions/${s.id}` as Route}
                    >
                      {s.id.slice(0, 14)}…
                    </Link>
                  </td>
                  <td className="px-4 py-2 text-neutral-700">{s.candidate_email ?? '—'}</td>
                  <td className="px-4 py-2 text-neutral-600 tabular-nums">
                    {s.started_at ? new Date(s.started_at).toLocaleString() : '(pending)'}
                  </td>
                  <td className="px-4 py-2">
                    <StateBadge state={s.state} />
                  </td>
                  <td className="px-4 py-2">
                    <ScorePill tier={s.score_tier} score={s.risk_score} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <SessionListRealtime />
    </div>
  );
}

function FilterBar({ tier, state }: { tier?: string; state?: string }) {
  const tiers: Array<ScoreTier | 'any'> = ['any', 'clean', 'flag', 'alert', 'critical'];
  const states: Array<SessionState | 'any'> = [
    'any',
    'pending',
    'active',
    'inactive',
    'ended',
    'expired',
  ];
  return (
    <form className="flex items-center gap-2 text-xs text-neutral-600" role="search">
      <label className="flex items-center gap-1">
        Tier
        <select
          name="tier"
          defaultValue={tier ?? 'any'}
          className="rounded border border-neutral-300 px-1 py-0.5"
        >
          {tiers.map((t) => (
            <option key={t} value={t === 'any' ? '' : t}>
              {t}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-1">
        State
        <select
          name="state"
          defaultValue={state ?? 'any'}
          className="rounded border border-neutral-300 px-1 py-0.5"
        >
          {states.map((s) => (
            <option key={s} value={s === 'any' ? '' : s}>
              {s}
            </option>
          ))}
        </select>
      </label>
      <button
        type="submit"
        className="rounded border border-neutral-300 px-2 py-0.5 hover:bg-neutral-50"
      >
        Apply
      </button>
    </form>
  );
}

function StateBadge({ state }: { state: SessionState }) {
  const style = {
    pending: 'bg-neutral-100 text-neutral-700',
    active: 'bg-blue-100 text-blue-800',
    inactive: 'bg-amber-100 text-amber-800',
    ended: 'bg-neutral-200 text-neutral-700',
    expired: 'bg-red-100 text-red-700',
  }[state];
  return <span className={`rounded px-2 py-0.5 text-xs font-medium ${style}`}>{state}</span>;
}

function isTier(v: string): v is ScoreTier {
  return ['clean', 'flag', 'alert', 'critical'].includes(v);
}

function isState(v: string): v is SessionState {
  return ['pending', 'active', 'inactive', 'ended', 'expired'].includes(v);
}
