import { NextResponse, type NextRequest } from 'next/server';
import { createServerSupabaseClient } from '../../../../../lib/supabase/server';

/**
 * POST /api/sessions/:id/review
 *   body: form-encoded decision=confirmed|false_positive|inconclusive, notes
 *
 * RLS enforces org-scope + role in ('admin','reviewer').
 */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const form = await req.formData();
  const decision = form.get('decision');
  const notes = form.get('notes');

  if (
    typeof decision !== 'string' ||
    !['confirmed', 'false_positive', 'inconclusive'].includes(decision)
  ) {
    return NextResponse.json({ error: 'bad_decision' }, { status: 400 });
  }

  const supabase = createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const { data: profile } = await supabase
    .from('users')
    .select('id, organization_id')
    .eq('auth_user_id', user.id)
    .maybeSingle();

  const reviewer = profile as { id: string; organization_id: string } | null;
  if (!reviewer) return NextResponse.json({ error: 'no_profile' }, { status: 403 });

  // Mint review id via public.make_id.
  const { data: idData, error: idErr } = await supabase.rpc(
    'make_id' as never,
    { prefix: 'rv' } as never,
  );
  if (idErr) return NextResponse.json({ error: idErr.message }, { status: 500 });

  const reviewPayload = {
    id: idData as unknown as string,
    session_id: params.id,
    organization_id: reviewer.organization_id,
    reviewer_id: reviewer.id,
    decision,
    notes: typeof notes === 'string' && notes.length > 0 ? notes : null,
  } as never;

  const { error } = await supabase.from('reviews').insert(reviewPayload);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.redirect(new URL(`/sessions/${params.id}`, req.url), { status: 303 });
}
