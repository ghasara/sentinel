// Edge Function: heartbeat
//
// POST /functions/v1/heartbeat
//   Authorization: Bearer <helper_jwt>
//
// Updates session_heartbeats.last_at. The pg_cron job transitions sessions
// to 'inactive' if no heartbeat arrives within 60s.

import { handleOptions, json, error } from '../_shared/http.ts';
import { serviceClient } from '../_shared/db.ts';
import { bearerFrom, verifyHelperJwt } from '../_shared/jwt.ts';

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

  const sb = serviceClient();

  const { error: upErr } = await sb
    .from('session_heartbeats')
    .upsert({ session_id: claims.sub, last_at: new Date().toISOString() });
  if (upErr) return error('internal', upErr.message, 500);

  return json({ ok: true });
});
