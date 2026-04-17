import { createServerSupabaseClient } from '../../lib/supabase/server';
import { TopNav } from '../_components/nav';

export const dynamic = 'force-dynamic';

/**
 * Manifests page — lists every manifest version with status and rationale.
 * Phase 6 scaffold: read-only. Propose/approve UI lands when a reviewer
 * flow is needed beyond SQL inserts + admin approval.
 */
export default async function ManifestsPage() {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: rows } = await supabase
    .from('manifests')
    .select('id, version, status, proposed_at, published_at, rationale, approved_by')
    .order('version', { ascending: false });

  const manifests = (rows ?? []) as Array<{
    id: string;
    version: number;
    status: string;
    proposed_at: string;
    published_at: string | null;
    rationale: string | null;
    approved_by: string[];
  }>;

  return (
    <>
      <TopNav email={user?.email ?? ''} orgName={null} role={null} />
      <main className="mx-auto max-w-4xl px-6 py-6">
        <header className="mb-4">
          <h1 className="text-lg font-semibold">Manifests</h1>
          <p className="text-xs text-neutral-500">
            Signed allowlist and denylist distributed to every helper. Each version requires 2
            reviewers to approve before publish.
          </p>
        </header>

        {manifests.length === 0 ? (
          <p className="rounded border border-neutral-200 bg-neutral-50 p-4 text-sm text-neutral-600">
            No manifests yet. The initial seed migration creates version 1 in status=approved; the
            manifest-worker publishes it on its next tick.
          </p>
        ) : (
          <table className="w-full overflow-hidden rounded border border-neutral-200 bg-white text-sm">
            <thead className="bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500">
              <tr>
                <th className="px-3 py-2 text-left">Version</th>
                <th className="px-3 py-2 text-left">Status</th>
                <th className="px-3 py-2 text-left">Proposed</th>
                <th className="px-3 py-2 text-left">Published</th>
                <th className="px-3 py-2 text-left">Rationale</th>
              </tr>
            </thead>
            <tbody>
              {manifests.map((m) => (
                <tr key={m.id} className="border-t border-neutral-100">
                  <td className="px-3 py-2 font-mono text-xs">{m.version}</td>
                  <td className="px-3 py-2">
                    <StatusBadge status={m.status} />
                  </td>
                  <td className="px-3 py-2 tabular-nums text-neutral-600">
                    {new Date(m.proposed_at).toLocaleString()}
                  </td>
                  <td className="px-3 py-2 tabular-nums text-neutral-600">
                    {m.published_at ? new Date(m.published_at).toLocaleString() : '—'}
                  </td>
                  <td className="px-3 py-2 text-neutral-700">{m.rationale ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </main>
    </>
  );
}

function StatusBadge({ status }: { status: string }) {
  const style =
    {
      proposed: 'bg-neutral-100 text-neutral-700',
      approved: 'bg-blue-100 text-blue-800',
      published: 'bg-green-100 text-green-800',
      superseded: 'bg-neutral-200 text-neutral-700',
      revoked: 'bg-red-100 text-red-700',
    }[status] ?? 'bg-neutral-100 text-neutral-700';
  return <span className={`rounded px-2 py-0.5 text-xs font-medium ${style}`}>{status}</span>;
}
