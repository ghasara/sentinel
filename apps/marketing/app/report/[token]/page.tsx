import type { Metadata } from 'next';
import { AppealForm } from './_appeal-form';

export const metadata: Metadata = {
  title: 'Your Sentinel session report',
  robots: { index: false, follow: false },
};

type Params = { token: string };

type ReportResponse = {
  session: {
    id: string;
    candidate_email: string | null;
    started_at: string | null;
    ended_at: string | null;
    risk_score: number;
    score_tier: 'clean' | 'flag' | 'alert' | 'critical';
    helper_os: string | null;
    helper_version: string | null;
  };
  signals: Array<{
    id: string;
    kind: string;
    severity: 'info' | 'low' | 'medium' | 'high';
    first_seen: string;
    last_seen: string;
    evidence: Record<string, unknown>;
    weight: number;
    matched_allowlist: boolean;
    matched_denylist_entry: string | null;
  }>;
  appeals: Array<{
    id: string;
    signal_id: string | null;
    candidate_explanation: string;
    submitted_at: string;
    resolution: 'granted' | 'denied' | null;
    resolved_at: string | null;
  }>;
};

function apiBase(): string {
  return process.env.NEXT_PUBLIC_SUPABASE_URL
    ? `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1`
    : 'http://127.0.0.1:54321/functions/v1';
}

async function fetchReport(token: string): Promise<ReportResponse | null> {
  const res = await fetch(`${apiBase()}/candidate-report?token=${encodeURIComponent(token)}`, {
    cache: 'no-store',
  });
  if (!res.ok) return null;
  return (await res.json()) as ReportResponse;
}

export default async function ReportPage({ params }: { params: Params }) {
  const report = await fetchReport(params.token);

  if (!report) {
    return (
      <main className="mx-auto max-w-xl px-6 py-16">
        <h1 className="text-xl font-semibold">Report unavailable</h1>
        <p className="mt-2 text-sm text-neutral-600">
          This report link has expired or is invalid. Reports are available for 30 days after the
          interview. If you still need access, contact your interviewer.
        </p>
      </main>
    );
  }

  const { session, signals, appeals } = report;
  const appealBySignal = new Map(appeals.filter((a) => a.signal_id).map((a) => [a.signal_id, a]));

  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <header className="border-b border-neutral-200 pb-4">
        <h1 className="text-2xl font-semibold">Your session report</h1>
        <p className="mt-1 text-sm text-neutral-600">
          This is everything Sentinel collected during your interview. The same view is visible to
          your reviewer. You can appeal any signal below.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-4 text-sm">
          <ScorePill tier={session.score_tier} score={session.risk_score} />
          <span className="text-neutral-600">
            {session.started_at
              ? `Started ${new Date(session.started_at).toLocaleString()}`
              : 'Not started'}
          </span>
          {session.helper_os ? (
            <span className="text-neutral-500">
              · helper {session.helper_version ?? ''} on {session.helper_os}
            </span>
          ) : null}
        </div>
      </header>

      <section className="mt-8">
        <h2 className="text-lg font-medium">Signals ({signals.length})</h2>
        {signals.length === 0 ? (
          <p className="mt-2 rounded border border-neutral-200 bg-neutral-50 p-4 text-sm text-neutral-600">
            Sentinel recorded no flagged signals during your interview.
          </p>
        ) : (
          <ol className="mt-4 space-y-3">
            {signals.map((s) => {
              const appeal = appealBySignal.get(s.id);
              return (
                <li key={s.id} className="rounded border border-neutral-200 bg-white p-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="text-sm font-medium">{s.kind}</h3>
                      <p className="text-xs text-neutral-500">
                        {new Date(s.first_seen).toLocaleTimeString()} · severity {s.severity}
                        {s.weight > 0 ? ` · +${s.weight}` : ''}
                        {s.matched_allowlist ? ' · allowlisted' : ''}
                      </p>
                    </div>
                  </div>
                  <pre className="mt-2 overflow-x-auto rounded bg-neutral-50 p-2 text-xs text-neutral-800">
                    {JSON.stringify(s.evidence, null, 2)}
                  </pre>

                  {appeal ? (
                    <div className="mt-2 rounded border border-blue-200 bg-blue-50 p-2 text-xs text-blue-900">
                      Appeal {appeal.resolution ?? 'pending'} —{' '}
                      {appeal.resolved_at
                        ? new Date(appeal.resolved_at).toLocaleString()
                        : `submitted ${new Date(appeal.submitted_at).toLocaleDateString()}`}
                    </div>
                  ) : (
                    <AppealForm token={params.token} signalId={s.id} />
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <section className="mt-10 rounded border border-neutral-200 bg-neutral-50 p-4 text-xs text-neutral-600">
        <p>
          <strong>Raw JSON.</strong> The full signal envelope is available below for your records.
          This is the same data held by the reviewer.
        </p>
        <details className="mt-2">
          <summary className="cursor-pointer">Show raw JSON</summary>
          <pre className="mt-2 overflow-x-auto text-[11px]">
            {JSON.stringify({ session, signals }, null, 2)}
          </pre>
        </details>
      </section>
    </main>
  );
}

function ScorePill({
  tier,
  score,
}: {
  tier: 'clean' | 'flag' | 'alert' | 'critical';
  score: number;
}) {
  const style = {
    clean: 'bg-green-50 text-green-700 border-green-200',
    flag: 'bg-amber-50 text-amber-800 border-amber-200',
    alert: 'bg-orange-50 text-orange-800 border-orange-200',
    critical: 'bg-red-50 text-red-700 border-red-200',
  }[tier];
  const label = { clean: 'Clean', flag: 'Flag', alert: 'Alert', critical: 'Critical' }[tier];
  return (
    <span
      className={`inline-flex items-center gap-2 rounded border px-2 py-0.5 text-xs font-medium ${style}`}
    >
      <span>{label}</span>
      <span className="tabular-nums opacity-70">{score}</span>
    </span>
  );
}
