import { notFound } from 'next/navigation';
import { createServerSupabaseClient } from '../../../lib/supabase/server';
import { ScorePill } from '../../_components/score-pill';
import { EvidenceView } from '../../_components/evidence-view';
import { SessionDetailRealtime } from './_realtime';
import { ReviewerDecision } from './_reviewer-decision';

export const dynamic = 'force-dynamic';

type Params = { id: string };

export default async function SessionDetailPage({ params }: { params: Params }) {
  const supabase = createServerSupabaseClient();

  type SessionRowPick = {
    id: string;
    candidate_email: string | null;
    started_at: string | null;
    ended_at: string | null;
    state: 'pending' | 'active' | 'inactive' | 'ended' | 'expired';
    risk_score: number;
    score_tier: 'clean' | 'flag' | 'alert' | 'critical';
    helper_version: string | null;
    helper_os: string | null;
  };
  const { data: rawSession, error } = await supabase
    .from('sessions')
    .select(
      'id, candidate_email, started_at, ended_at, state, risk_score, score_tier, helper_version, helper_os, metadata',
    )
    .eq('id', params.id)
    .maybeSingle();

  if (error) {
    return (
      <div className="rounded border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        Failed to load session: {error.message}
      </div>
    );
  }
  if (!rawSession) return notFound();
  const session = rawSession as SessionRowPick;

  type SignalRow = {
    id: string;
    kind: string;
    severity: 'info' | 'low' | 'medium' | 'high';
    first_seen: string;
    last_seen: string;
    evidence: Record<string, unknown>;
    matched_allowlist: boolean;
    matched_denylist_entry: string | null;
    weight: number;
  };
  const { data: rawSignals, error: sigErr } = await supabase
    .from('signals')
    .select(
      'id, kind, severity, first_seen, last_seen, evidence, matched_allowlist, matched_denylist_entry, weight',
    )
    .eq('session_id', params.id)
    .order('first_seen', { ascending: true })
    .limit(500);

  if (sigErr) {
    return (
      <div className="rounded border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        Failed to load signals: {sigErr.message}
      </div>
    );
  }
  const signals = (rawSignals ?? []) as SignalRow[];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-mono text-xs text-neutral-500">{session.id}</p>
          <h1 className="text-lg font-semibold">
            {session.candidate_email ?? '(unknown candidate)'}
          </h1>
          <p className="text-xs text-neutral-500">
            {session.helper_os ? `${session.helper_os} · ` : ''}
            {session.helper_version ? `helper ${session.helper_version} · ` : ''}
            {session.started_at
              ? `started ${new Date(session.started_at).toLocaleString()}`
              : 'not started'}
            {session.ended_at ? ` · ended ${new Date(session.ended_at).toLocaleString()}` : ''}
          </p>
        </div>
        <ScorePill tier={session.score_tier} score={session.risk_score} className="text-sm" />
      </header>

      <section aria-labelledby="timeline-heading">
        <h2 id="timeline-heading" className="mb-2 text-sm font-medium">
          Signal timeline ({signals.length})
        </h2>
        {signals.length === 0 ? (
          <p className="rounded border border-neutral-200 bg-neutral-50 p-4 text-sm text-neutral-600">
            No signals yet. The helper emits signals every 2 seconds during an active session.
          </p>
        ) : (
          <ol className="space-y-2">
            {signals.map((s) => (
              <li key={s.id} className="rounded border border-neutral-200 bg-white p-3">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <SeverityDot severity={s.severity} />
                    <span className="font-medium">{s.kind}</span>
                    {s.matched_allowlist ? (
                      <span className="rounded bg-green-50 px-1.5 py-0.5 text-[10px] text-green-800">
                        allowlisted
                      </span>
                    ) : null}
                    {s.matched_denylist_entry ? (
                      <span className="rounded bg-red-50 px-1.5 py-0.5 text-[10px] text-red-800">
                        denylisted: {s.matched_denylist_entry}
                      </span>
                    ) : null}
                  </div>
                  <span className="tabular-nums text-neutral-500">
                    {new Date(s.first_seen).toLocaleTimeString()}
                    {s.weight > 0 ? (
                      <span className="ml-2 text-neutral-400">+{s.weight}</span>
                    ) : null}
                  </span>
                </div>
                <div className="mt-2 rounded bg-neutral-50 p-2">
                  <EvidenceView evidence={s.evidence as Record<string, unknown>} />
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      <ReviewerDecision sessionId={params.id} />

      <SessionDetailRealtime sessionId={params.id} />
    </div>
  );
}

function SeverityDot({ severity }: { severity: 'info' | 'low' | 'medium' | 'high' }) {
  const color = {
    info: 'bg-neutral-400',
    low: 'bg-blue-500',
    medium: 'bg-amber-500',
    high: 'bg-red-600',
  }[severity];
  return (
    <span
      aria-label={`severity ${severity}`}
      className={`inline-block h-2 w-2 rounded-full ${color}`}
    />
  );
}
