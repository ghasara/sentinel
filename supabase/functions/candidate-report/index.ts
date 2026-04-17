// Edge Function: candidate-report
//
// GET /functions/v1/candidate-report?token=<hmac-token>
//
// Returns the candidate's post-session report: every signal with evidence,
// the final score, and any appeal status. Anyone with the URL can read the
// report — which is the point (product principle #4, candidate-transparent)
// — but nobody can guess another candidate's report URL.

import { handleOptions, json, error } from '../_shared/http.ts';
import { serviceClient } from '../_shared/db.ts';
import { verifyCandidateReportToken } from '../_shared/hmac.ts';

Deno.serve(async (req) => {
  const opts = handleOptions(req);
  if (opts) return opts;
  if (req.method !== 'GET') return error('bad_request', 'GET only', 405);

  const url = new URL(req.url);
  const token = url.searchParams.get('token');
  if (!token) return error('bad_request', 'token required');

  const v = await verifyCandidateReportToken(token);
  if (!v) return error('unauthorized', 'invalid or expired token', 401);

  const sb = serviceClient();

  const { data: session, error: sErr } = await sb
    .from('sessions')
    .select(
      'id, candidate_email, started_at, ended_at, risk_score, score_tier, helper_os, helper_version',
    )
    .eq('id', v.session_id)
    .maybeSingle();
  if (sErr) return error('internal', sErr.message, 500);
  if (!session) return error('not_found', 'session not found', 404);

  const { data: signals, error: sgErr } = await sb
    .from('signals')
    .select(
      'id, kind, severity, first_seen, last_seen, evidence, weight, matched_allowlist, matched_denylist_entry',
    )
    .eq('session_id', v.session_id)
    .order('first_seen', { ascending: true });
  if (sgErr) return error('internal', sgErr.message, 500);

  const { data: appeals } = await sb
    .from('appeals')
    .select('id, signal_id, candidate_explanation, submitted_at, resolution, resolved_at')
    .eq('session_id', v.session_id);

  return json({
    session,
    signals: signals ?? [],
    appeals: appeals ?? [],
  });
});
