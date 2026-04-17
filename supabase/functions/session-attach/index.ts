// Edge Function: session-attach
//
// POST /functions/v1/session-attach
//   body: {
//     session_id,                     // sess_...
//     candidate_session_token,        // raw token from session-create
//     helper_pubkey,                  // base64, 32 bytes
//     helper_version,
//     helper_os: 'macos' | 'windows' | 'linux',
//     helper_build_hash
//   }
//
// Response: {
//   helper_jwt,         // HS256 JWT; sub=session_id, role='helper'
//   expires_in,
//   session: { id, organization_id, state }
// }
//
// The helper uses helper_jwt on subsequent signals-ingest and heartbeat calls.
//
// See docs/technical.md §7.1 and ADR-011.

import { handleOptions, json, error, readJson } from '../_shared/http.ts';
import { serviceClient } from '../_shared/db.ts';
import { signHelperJwt } from '../_shared/jwt.ts';
import { base64ToBytes, pubkeyFingerprint } from '../_shared/signature.ts';

type Body = {
  session_id: string;
  candidate_session_token: string;
  helper_pubkey: string;
  helper_version?: string;
  helper_os?: string;
  helper_build_hash?: string;
};

const TTL_SECONDS = 60 * 60 * 3; // 3 hours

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

  if (!body.session_id || !body.candidate_session_token || !body.helper_pubkey) {
    return error('bad_request', 'session_id, candidate_session_token, helper_pubkey required');
  }

  let pubkey: Uint8Array;
  try {
    pubkey = base64ToBytes(body.helper_pubkey);
  } catch {
    return error('bad_request', 'helper_pubkey must be base64-encoded');
  }
  if (pubkey.length !== 32) {
    return error('bad_request', 'helper_pubkey must decode to 32 bytes');
  }

  const tokenHash = await sha256Hex(body.candidate_session_token);
  const sb = serviceClient();

  // Lookup session by token hash + id. Two match criteria to make token
  // enumeration useless on its own.
  const { data: session, error: selErr } = await sb
    .from('sessions')
    .select('id, organization_id, state, helper_pubkey, expected_end')
    .eq('id', body.session_id)
    .eq('candidate_session_token', tokenHash)
    .maybeSingle();

  if (selErr) return error('internal', selErr.message, 500);
  if (!session) return error('not_found', 'session not found', 404);
  if (session.state === 'ended' || session.state === 'expired') {
    return error('session_inactive', `session is ${session.state}`, 409);
  }

  // First attach wins: if a pubkey is already recorded for this session,
  // refuse subsequent attaches unless they present the same key.
  if (
    session.helper_pubkey &&
    !bytesEqual(session.helper_pubkey as unknown as Uint8Array, pubkey)
  ) {
    return error('conflict', 'session already attached to a different helper', 409);
  }

  const fp = await pubkeyFingerprint(pubkey);

  const { error: updErr } = await sb
    .from('sessions')
    .update({
      helper_pubkey: pubkey,
      helper_version: body.helper_version ?? null,
      helper_os: body.helper_os ?? null,
      state: 'active',
      started_at: session.state === 'pending' ? new Date().toISOString() : undefined,
    })
    .eq('id', body.session_id);
  if (updErr) return error('internal', updErr.message, 500);

  const jwtStr = await signHelperJwt({
    session_id: session.id,
    organization_id: session.organization_id,
    helper_pubkey_fp: fp,
    ttlSeconds: TTL_SECONDS,
  });

  await sb.from('audit_log').insert({
    actor_type: 'helper',
    actor_id: session.id,
    organization_id: session.organization_id,
    action: 'session.attach',
    target_type: 'session',
    target_id: session.id,
    details: {
      os: body.helper_os ?? null,
      version: body.helper_version ?? null,
      helper_build_hash: body.helper_build_hash ?? null,
      fp,
    },
  });

  return json({
    helper_jwt: jwtStr,
    expires_in: TTL_SECONDS,
    session: { id: session.id, organization_id: session.organization_id, state: 'active' },
  });
});

function bytesEqual(a: Uint8Array | null, b: Uint8Array): boolean {
  if (!a || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

async function sha256Hex(s: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  return Array.from(digest, (x) => x.toString(16).padStart(2, '0')).join('');
}
