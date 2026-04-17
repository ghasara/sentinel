// Edge Function: signals-ingest
//
// POST /functions/v1/signals-ingest
//   Authorization: Bearer <helper_jwt>
//   body: SignalEnvelope (packages/signal-schema)
//
// Verifies ed25519 signature over canonical-JSON(body minus `sig`) against
// sessions.helper_pubkey registered at attach. On success, dedup-inserts each
// signal. The BEFORE-INSERT scoring trigger updates session.risk_score and
// emits score_events on tier change (drives realtime fanout).
//
// See docs/technical.md §7.2 and §10-11.

import { handleOptions, json, error, readJson } from '../_shared/http.ts';
import { serviceClient } from '../_shared/db.ts';
import { bearerFrom, verifyHelperJwt } from '../_shared/jwt.ts';
import { verifyEnvelopeSignature, pubkeyFingerprint } from '../_shared/signature.ts';
import { validateEnvelope } from '../_shared/schema.ts';
import { log } from '../_shared/log.ts';
import { tryConsume } from '../_shared/rate_limit.ts';

type Body = {
  session_id: string;
  agent_time: string;
  signals: Array<{
    id: string;
    kind: string;
    severity: 'info' | 'low' | 'medium' | 'high';
    first_seen: string;
    last_seen: string;
    evidence: Record<string, unknown>;
    dedup_key: string;
    matched_allowlist?: boolean;
    matched_denylist_entry?: string | null;
  }>;
  sig: string;
};

Deno.serve(async (req) => {
  const opts = handleOptions(req);
  if (opts) return opts;
  if (req.method !== 'POST') return error('bad_request', 'POST only', 405);

  const token = bearerFrom(req);
  if (!token) return error('unauthorized', 'missing Bearer helper JWT', 401);

  let claims;
  try {
    claims = await verifyHelperJwt(token);
  } catch {
    return error('unauthorized', 'invalid helper JWT', 401);
  }

  let body: Body;
  try {
    body = await readJson<Body>(req);
  } catch (e) {
    return error('bad_request', (e as Error).message);
  }

  // Bind the body's session_id to the JWT's sub — prevents cross-session replay.
  if (body.session_id !== claims.sub) {
    return error('forbidden', 'session_id mismatch vs JWT sub', 403);
  }

  // Per-session rate limit. 30 requests / 60s burst capacity matches the
  // helper's 2s collect + 10s heartbeat cadence with a wide margin.
  if (!tryConsume(`signals-ingest:${body.session_id}`, { capacity: 30, refillPerSec: 0.5 })) {
    log.warn('rate_limited', { session_id: body.session_id });
    return error('rate_limited', 'per-session rate limit', 429);
  }

  const v = validateEnvelope(body);
  if (!v.ok) {
    return error('schema_validation_failed', 'envelope failed schema', 400, { issues: v.errors });
  }

  const sb = serviceClient();

  const { data: session, error: selErr } = await sb
    .from('sessions')
    .select('id, organization_id, state, helper_pubkey')
    .eq('id', body.session_id)
    .maybeSingle();
  if (selErr) return error('internal', selErr.message, 500);
  if (!session) return error('not_found', 'session not found', 404);
  if (session.state !== 'active') {
    return error('session_inactive', `session is ${session.state}`, 409);
  }
  if (!session.helper_pubkey) {
    return error('forbidden', 'session has no registered helper pubkey', 403);
  }

  const pubkey = session.helper_pubkey as unknown as Uint8Array;
  const fp = await pubkeyFingerprint(pubkey);
  if (fp !== claims.app_metadata.helper_pubkey_fp) {
    return error('forbidden', 'JWT does not bind current session pubkey', 403);
  }

  if (
    !verifyEnvelopeSignature(body as unknown as Record<string, unknown> & { sig: string }, pubkey)
  ) {
    return error('invalid_signature', 'ed25519 verify failed', 401);
  }

  // Insert signals with dedup via the unique index (session_id, dedup_key).
  let inserted = 0;
  for (const s of body.signals) {
    // heartbeat/session_end are bookkeeping — skip as signals. The heartbeat
    // Edge Function handles liveness separately.
    if (s.kind === 'heartbeat' || s.kind === 'session_end') continue;

    const { error: insErr } = await sb.from('signals').insert({
      id: s.id,
      session_id: body.session_id,
      organization_id: session.organization_id,
      kind: s.kind,
      severity: s.severity,
      first_seen: s.first_seen,
      last_seen: s.last_seen,
      evidence: s.evidence,
      matched_allowlist: s.matched_allowlist ?? false,
      matched_denylist_entry: s.matched_denylist_entry ?? null,
      dedup_key: s.dedup_key,
    });
    if (insErr) {
      // unique_violation on (session_id, dedup_key) means we already have it.
      if (insErr.code === '23505') continue;
      return error('internal', `insert failed: ${insErr.message}`, 500);
    }
    inserted++;
  }

  log.info('signals_accepted', {
    session_id: body.session_id,
    batch: body.signals.length,
    inserted,
  });
  return json({ accepted: body.signals.length, inserted }, 202);
});
