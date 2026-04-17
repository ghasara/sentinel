// Edge Function: heartbeat
//
// POST /functions/v1/heartbeat
//
// Liveness ping from the helper. Updates session.last_heartbeat_at; absence
// of heartbeats transitions session to 'inactive' via pg_cron.
//
// Phase 2 target.

import { corsHeaders } from '../_shared/cors.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  return new Response(
    JSON.stringify({ error: { code: 'not_implemented', message: 'Phase 2 scaffold' } }),
    { status: 501, headers: { ...corsHeaders, 'content-type': 'application/json' } },
  );
});
