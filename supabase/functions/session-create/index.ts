// Edge Function: session-create
//
// POST /functions/v1/session-create
//
// Called by:
//   - Interview platform backend (SDK bearer).
//   - Internal calendar-sync worker.
//
// Phase 2: platform SDK path.
// Phase 5: calendar-sync path.
//
// Read: docs/technical.md §6.1.

import { corsHeaders } from '../_shared/cors.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  return new Response(
    JSON.stringify({ error: { code: 'not_implemented', message: 'Phase 2 scaffold' } }),
    { status: 501, headers: { ...corsHeaders, 'content-type': 'application/json' } },
  );
});
