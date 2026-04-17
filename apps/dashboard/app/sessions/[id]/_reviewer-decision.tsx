import { createServerSupabaseClient } from '../../../lib/supabase/server';

/**
 * Reviewer decision form for a session.
 * Posts to /api/sessions/:id/review with the chosen decision + optional notes.
 * Hidden if the current user isn't a reviewer or admin (per RLS on reviews).
 */
export async function ReviewerDecision({ sessionId }: { sessionId: string }) {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from('users')
    .select('role')
    .eq('auth_user_id', user.id)
    .maybeSingle();
  const role = (profile as { role: string } | null)?.role;
  if (role !== 'reviewer' && role !== 'admin') return null;

  const { data: existing } = await supabase
    .from('reviews')
    .select('decision, notes, decided_at')
    .eq('session_id', sessionId)
    .order('decided_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  const prior = existing as { decision: string; notes: string | null; decided_at: string } | null;

  return (
    <section className="rounded border border-neutral-200 bg-white p-4">
      <h2 className="text-sm font-medium">Reviewer decision</h2>
      {prior ? (
        <p className="mt-1 text-xs text-neutral-600">
          Last decision: <strong>{prior.decision}</strong> on{' '}
          {new Date(prior.decided_at).toLocaleString()}
          {prior.notes ? ` — "${prior.notes}"` : ''}
        </p>
      ) : null}
      <form
        action={`/api/sessions/${sessionId}/review`}
        method="post"
        className="mt-3 space-y-2 text-sm"
      >
        <fieldset className="flex flex-wrap gap-4">
          {(['confirmed', 'false_positive', 'inconclusive'] as const).map((d) => (
            <label key={d} className="flex items-center gap-1">
              <input
                type="radio"
                name="decision"
                value={d}
                required
                defaultChecked={prior?.decision === d}
              />
              {d.replace('_', ' ')}
            </label>
          ))}
        </fieldset>
        <textarea
          name="notes"
          rows={3}
          placeholder="Notes (optional)"
          defaultValue={prior?.notes ?? ''}
          className="w-full rounded border border-neutral-300 p-2 text-sm"
        />
        <button
          type="submit"
          className="rounded bg-neutral-900 px-3 py-1 text-sm font-medium text-white hover:bg-neutral-800"
        >
          Submit decision
        </button>
      </form>
    </section>
  );
}
