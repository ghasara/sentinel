// Edge Function: session-attach
//
// POST /functions/v1/session-attach
//
// Called by the helper once it has a candidate_session_token. Exchanges the
// opaque token + helper pubkey for a short-lived helper JWT scoped to this
// session.
//
// Phase 2 target.
//
// Read: docs/technical.md §7.1, §4.

import { corsHeaders } from '../_shared/cors.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  return new Response(
    JSON.stringify({ error: { code: 'not_implemented', message: 'Phase 2 scaffold' } }),
    { status: 501, headers: { ...corsHeaders, 'content-type': 'application/json' } },
  );
});
