// Edge Function: session-create
//
// POST /functions/v1/session-create
//   Authorization: Bearer <sdk_token>   — platform-facing
//   body: { organization_id, candidate_email?, interview_external_id?,
//           expected_start?, expected_end?, integration_id? }
//
// Response: { session_id, candidate_session_token, expires_at }
//
// The candidate_session_token is returned ONCE and stored hashed on the row.
// The platform forwards it to the candidate (email link / extension
// postMessage) who hands it to the helper via session-attach.
//
// See docs/technical.md §6.1.

import { handleOptions, json, error, readJson } from '../_shared/http.ts';
import { serviceClient } from '../_shared/db.ts';
import { optionalEnv } from '../_shared/env.ts';

type Body = {
  organization_id?: string;
  integration_id?: string;
  candidate_email?: string;
  interview_external_id?: string;
  expected_start?: string;
  expected_end?: string;
};

Deno.serve(async (req) => {
  const opts = handleOptions(req);
  if (opts) return opts;
  if (req.method !== 'POST') return error('bad_request', 'POST only', 405);

  // Phase 2 accepts a single DEV_SDK_TOKEN env var as the SDK-mode auth.
  // Phase 5+ replaces this with per-integration hashed-token lookup.
  const auth = req.headers.get('authorization') ?? '';
  const devToken = optionalEnv('DEV_SDK_TOKEN', '');
  if (devToken === '' || auth !== `Bearer ${devToken}`) {
    return error('unauthorized', 'missing or invalid SDK token', 401);
  }

  let body: Body;
  try {
    body = await readJson<Body>(req);
  } catch (e) {
    return error('bad_request', (e as Error).message);
  }

  if (!body.organization_id) {
    return error('bad_request', 'organization_id is required');
  }

  const sb = serviceClient();

  // Mint IDs via the DB helper so the char(30) format is consistent.
  const { data: idData, error: idErr } = await sb.rpc('make_id', { prefix: 'sess' });
  if (idErr) return error('internal', idErr.message, 500);
  const sessionId = idData as unknown as string;

  const rawToken = generateToken(32);
  const tokenHash = await sha256Hex(rawToken);

  const { error: sessErr } = await sb.from('sessions').insert({
    id: sessionId,
    organization_id: body.organization_id,
    integration_id: body.integration_id ?? null,
    candidate_email: body.candidate_email ?? null,
    interview_external_id: body.interview_external_id ?? null,
    expected_start: body.expected_start ?? null,
    expected_end: body.expected_end ?? null,
    state: 'pending',
    candidate_session_token: tokenHash,
  });
  if (sessErr) return error('internal', sessErr.message, 500);

  await sb.from('audit_log').insert({
    actor_type: 'system',
    organization_id: body.organization_id,
    action: 'session.create',
    target_type: 'session',
    target_id: sessionId,
    details: { interview_external_id: body.interview_external_id ?? null },
  });

  // 2-hour default TTL; Phase 5 ties this to the calendar event.
  const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();

  return json(
    { session_id: sessionId, candidate_session_token: rawToken, expires_at: expiresAt },
    201,
  );
});

function generateToken(bytes: number): string {
  const b = new Uint8Array(bytes);
  crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
}

async function sha256Hex(s: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  return Array.from(digest, (x) => x.toString(16).padStart(2, '0')).join('');
}
