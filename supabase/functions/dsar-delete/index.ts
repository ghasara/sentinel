// Edge Function: dsar-delete
//
// POST /functions/v1/dsar-delete
//   body: { organization_id, candidate_email }
//
// GDPR-compliant candidate deletion. Scope:
//   1. NULL candidate_email on every session that matched.
//   2. Delete the matching signals (CASCADE via sessions would also work;
//      we're explicit so the audit trail is meaningful).
//   3. Insert an audit_log entry naming the request id (returned to caller).
//
// Auth: org admin via Supabase Auth JWT.

import { handleOptions, json, error, readJson } from '../_shared/http.ts';
import { serviceClient } from '../_shared/db.ts';
import { bearerFrom } from '../_shared/jwt.ts';
import { log } from '../_shared/log.ts';

type Body = {
  organization_id: string;
  candidate_email: string;
};

Deno.serve(async (req) => {
  const opts = handleOptions(req);
  if (opts) return opts;
  if (req.method !== 'POST') return error('bad_request', 'POST only', 405);

  const token = bearerFrom(req);
  if (!token) return error('unauthorized', 'missing bearer JWT', 401);

  // Verify the JWT belongs to an admin in the named org. We don't have the
  // dashboard cookie here; the Edge Function invoker must be the dashboard
  // backend forwarding the user's access_token.
  const authSb = serviceClient();
  const { data: userRes } = await authSb.auth.getUser(token);
  const authUser = userRes?.user;
  if (!authUser) return error('unauthorized', 'invalid access token', 401);

  let body: Body;
  try {
    body = await readJson<Body>(req);
  } catch (e) {
    return error('bad_request', (e as Error).message);
  }
  if (!body.organization_id || !body.candidate_email) {
    return error('bad_request', 'organization_id + candidate_email required');
  }

  const sb = serviceClient();

  const { data: adminRow } = await sb
    .from('users')
    .select('organization_id, role')
    .eq('auth_user_id', authUser.id)
    .maybeSingle();
  const admin = adminRow as { organization_id: string; role: string } | null;
  if (!admin || admin.role !== 'admin' || admin.organization_id !== body.organization_id) {
    return error('forbidden', 'admin of target org required', 403);
  }

  const { data: matches } = await sb
    .from('sessions')
    .select('id')
    .eq('organization_id', body.organization_id)
    .eq('candidate_email', body.candidate_email);
  const ids = ((matches ?? []) as Array<{ id: string }>).map((r) => r.id);

  let sessionsAffected = 0;
  let signalsDeleted = 0;
  if (ids.length > 0) {
    const { count: sigCount } = await sb
      .from('signals')
      .delete({ count: 'exact' })
      .in('session_id', ids);
    signalsDeleted = sigCount ?? 0;

    const sessionsUpd = await (
      sb.from('sessions') as unknown as {
        update: (vals: Record<string, unknown>) => {
          in: (c: string, vs: string[]) => Promise<{ count: number | null }>;
        };
      }
    )
      .update({
        candidate_email: null,
        metadata: { dsar_redacted_at: new Date().toISOString() },
      })
      .in('id', ids);
    sessionsAffected = (sessionsUpd as { count: number | null } | null)?.count ?? ids.length;
  }

  const { data: reqIdData } = await sb.rpc('make_id' as never, { prefix: 'dsar' } as never);
  const requestId = reqIdData as unknown as string;

  await sb.from('audit_log').insert({
    actor_id: authUser.id,
    actor_type: 'user',
    organization_id: body.organization_id,
    action: 'dsar.delete',
    target_type: 'candidate',
    target_id: requestId,
    details: { sessions_affected: sessionsAffected, signals_deleted: signalsDeleted },
  });

  log.info('dsar_applied', {
    organization_id: body.organization_id,
    request_id: requestId,
    sessions_affected: sessionsAffected,
    signals_deleted: signalsDeleted,
  });

  return json({
    request_id: requestId,
    sessions_affected: sessionsAffected,
    signals_deleted: signalsDeleted,
  });
});
