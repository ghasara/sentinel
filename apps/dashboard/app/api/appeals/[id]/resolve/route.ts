import { NextResponse, type NextRequest } from 'next/server';
import { createServerSupabaseClient } from '../../../../../lib/supabase/server';

/**
 * Reviewer resolves an appeal.
 *
 * POST /api/appeals/:id/resolve?r=granted|denied
 *
 * RLS guarantees the reviewer can only update appeals in their org
 * (appeals_reviewer_update policy from Phase 1). The Postgres trigger
 * appeals_apply_grant_trg (Phase 9) zeroes the signal's weight and
 * recomputes the session score when resolution becomes 'granted'.
 */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const url = new URL(req.url);
  const resolution = url.searchParams.get('r');
  if (resolution !== 'granted' && resolution !== 'denied') {
    return NextResponse.json({ error: 'bad_resolution' }, { status: 400 });
  }

  const supabase = createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  // Resolve reviewer's public.users.id for resolved_by.
  const { data: profile } = await supabase
    .from('users')
    .select('id')
    .eq('auth_user_id', user.id)
    .maybeSingle();

  // Cast payload: the hand-written Database slice in lib/types isn't
  // exhaustive for write paths. Phase 11 switches to `supabase gen types`.
  const payload = {
    resolution,
    resolved_at: new Date().toISOString(),
    resolved_by: (profile as { id: string } | null)?.id ?? null,
  } as never;

  const { error } = await supabase.from('appeals').update(payload).eq('id', params.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.redirect(new URL('/appeals', req.url), { status: 303 });
}
