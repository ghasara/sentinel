// Edge Function: appeal-submit
//
// POST /functions/v1/appeal-submit
//   body: { token, signal_id?, candidate_explanation }
//
// Candidate-facing: authenticated by the same HMAC token used for
// candidate-report. Creates an appeals row; a reviewer resolves it via the
// dashboard.

import { handleOptions, json, error, readJson } from '../_shared/http.ts';
import { serviceClient } from '../_shared/db.ts';
import { verifyCandidateReportToken } from '../_shared/hmac.ts';

type Body = {
  token: string;
  signal_id?: string;
  candidate_explanation: string;
};

Deno.serve(async (req) => {
  const opts = handleOptions(req);
  if (opts) return opts;
  if (req.method !== 'POST') return error('bad_request', 'POST only', 405);

  let body: Body;
  try {
    body = await readJson<Body>(req);
  } catch (e) {
    return error('bad_request', (e as Error).message);
  }
  if (!body.token || !body.candidate_explanation?.trim()) {
    return error('bad_request', 'token + candidate_explanation required');
  }

  const v = await verifyCandidateReportToken(body.token);
  if (!v) return error('unauthorized', 'invalid or expired token', 401);

  const sb = serviceClient();

  const { data: session, error: sErr } = await sb
    .from('sessions')
    .select('id, organization_id')
    .eq('id', v.session_id)
    .maybeSingle();
  if (sErr) return error('internal', sErr.message, 500);
  if (!session) return error('not_found', 'session not found', 404);

  if (body.signal_id) {
    // Ensure the signal belongs to this session (prevents cross-session
    // appeal injection via a reused token + guessed signal id).
    const { data: sig } = await sb
      .from('signals')
      .select('id')
      .eq('id', body.signal_id)
      .eq('session_id', session.id)
      .maybeSingle();
    if (!sig) return error('not_found', 'signal not in this session', 404);
  }

  const { data: idData, error: idErr } = await sb.rpc('make_id', { prefix: 'apl' });
  if (idErr) return error('internal', idErr.message, 500);
  const appealId = idData as unknown as string;

  const { error: insErr } = await sb.from('appeals').insert({
    id: appealId,
    session_id: session.id,
    organization_id: session.organization_id,
    signal_id: body.signal_id ?? null,
    candidate_explanation: body.candidate_explanation.trim().slice(0, 4000),
  });
  if (insErr) return error('internal', insErr.message, 500);

  await sb.from('audit_log').insert({
    actor_type: 'system',
    organization_id: session.organization_id,
    action: 'appeal.submit',
    target_type: 'appeal',
    target_id: appealId,
    details: { signal_id: body.signal_id ?? null },
  });

  return json({ id: appealId, status: 'submitted' }, 201);
});
