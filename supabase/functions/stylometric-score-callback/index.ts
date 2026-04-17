// Edge Function: stylometric-score-callback
//
// POST /functions/v1/stylometric-score-callback
//   Authorization: Bearer <STYLOMETRIC_CALLBACK_TOKEN>
//   body: { session_id, organization_id, signal }
//
// Called by the stylometric service (Fly.io Python) when it scores a
// session's answers and wants to emit a stylometric_score_high signal.
// Uses service-role to insert directly into public.signals. Scoring
// trigger updates risk_score as usual.

import { handleOptions, json, error, readJson } from '../_shared/http.ts';
import { serviceClient } from '../_shared/db.ts';
import { requireEnv } from '../_shared/env.ts';

type Body = {
  session_id: string;
  organization_id: string;
  signal: {
    id: string;
    kind: 'stylometric_score_high';
    severity: 'info' | 'low' | 'medium' | 'high';
    first_seen: string;
    last_seen: string;
    evidence: Record<string, unknown>;
    dedup_key: string;
  };
};

Deno.serve(async (req) => {
  const opts = handleOptions(req);
  if (opts) return opts;
  if (req.method !== 'POST') return error('bad_request', 'POST only', 405);

  const expected = requireEnv('STYLOMETRIC_CALLBACK_TOKEN');
  if (req.headers.get('authorization') !== `Bearer ${expected}`) {
    return error('unauthorized', 'bad callback token', 401);
  }

  let body: Body;
  try {
    body = await readJson<Body>(req);
  } catch (e) {
    return error('bad_request', (e as Error).message);
  }

  const sb = serviceClient();

  // Verify the session belongs to the claimed org.
  const { data: session } = await sb
    .from('sessions')
    .select('id, organization_id')
    .eq('id', body.session_id)
    .maybeSingle();
  if (!session) return error('not_found', 'session not found', 404);
  if (session.organization_id !== body.organization_id) {
    return error('forbidden', 'org mismatch', 403);
  }

  const { error: insErr } = await sb.from('signals').insert({
    id: body.signal.id,
    session_id: body.session_id,
    organization_id: body.organization_id,
    kind: body.signal.kind,
    severity: body.signal.severity,
    first_seen: body.signal.first_seen,
    last_seen: body.signal.last_seen,
    evidence: body.signal.evidence,
    matched_allowlist: false,
    dedup_key: body.signal.dedup_key,
  });
  if (insErr) {
    if (insErr.code === '23505') return json({ ok: true, deduped: true });
    return error('internal', insErr.message, 500);
  }

  return json({ ok: true });
});
