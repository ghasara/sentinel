import Link from 'next/link';
import type { Route } from 'next';
import { createServerSupabaseClient } from '../../lib/supabase/server';
import { TopNav } from '../_components/nav';

export const dynamic = 'force-dynamic';

export default async function AppealsPage() {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: rows, error } = await supabase
    .from('appeals')
    .select(
      'id, session_id, signal_id, candidate_explanation, submitted_at, resolution, resolved_at',
    )
    .order('submitted_at', { ascending: false })
    .limit(200);

  return (
    <>
      <TopNav email={user?.email ?? ''} orgName={null} role={null} />
      <main className="mx-auto max-w-4xl px-6 py-6">
        <header className="mb-4">
          <h1 className="text-lg font-semibold">Appeals</h1>
          <p className="text-xs text-neutral-500">
            Candidate-filed appeals against a signal. Granting zeroes the signal&apos;s weight and
            recomputes the session score.
          </p>
        </header>

        {error ? (
          <div className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            {error.message}
          </div>
        ) : !rows || rows.length === 0 ? (
          <div className="rounded border border-neutral-200 bg-neutral-50 p-4 text-sm text-neutral-600">
            No appeals yet.
          </div>
        ) : (
          <ul className="space-y-3">
            {(
              rows as Array<{
                id: string;
                session_id: string;
                signal_id: string | null;
                candidate_explanation: string;
                submitted_at: string;
                resolution: 'granted' | 'denied' | null;
                resolved_at: string | null;
              }>
            ).map((a) => (
              <li key={a.id} className="rounded border border-neutral-200 bg-white p-4 text-sm">
                <div className="flex items-center justify-between">
                  <Link
                    href={`/sessions/${a.session_id}` as Route}
                    className="font-mono text-xs text-blue-700 hover:underline"
                  >
                    {a.session_id.slice(0, 14)}…
                  </Link>
                  <span className="text-xs text-neutral-500">
                    {new Date(a.submitted_at).toLocaleString()}
                  </span>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-neutral-800">
                  {a.candidate_explanation}
                </p>
                <div className="mt-3 flex items-center justify-between">
                  <span className="text-xs text-neutral-500">
                    {a.resolution
                      ? `Resolved ${a.resolution} · ${new Date(a.resolved_at!).toLocaleString()}`
                      : 'Pending'}
                  </span>
                  {!a.resolution ? <ResolveButtons appealId={a.id} /> : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}

function ResolveButtons({ appealId }: { appealId: string }) {
  // Server actions live in a sibling route handler for simplicity in Phase 9.
  // When the reviewer clicks grant/deny, the browser POSTs to /api/appeals/:id.
  return (
    <div className="flex gap-2">
      <form action={`/api/appeals/${appealId}/resolve?r=granted`} method="post">
        <button
          type="submit"
          className="rounded border border-green-300 bg-green-50 px-3 py-1 text-xs font-medium text-green-800 hover:bg-green-100"
        >
          Grant (zero weight)
        </button>
      </form>
      <form action={`/api/appeals/${appealId}/resolve?r=denied`} method="post">
        <button
          type="submit"
          className="rounded border border-neutral-300 px-3 py-1 text-xs font-medium hover:bg-neutral-50"
        >
          Deny
        </button>
      </form>
    </div>
  );
}
