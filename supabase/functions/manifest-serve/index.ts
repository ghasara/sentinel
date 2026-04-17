// Edge Function: manifest-serve
//
// GET /functions/v1/manifest-serve?version=<n>
//
// Returns the signed manifest (body + signature). Helper verifies against
// its pinned TUF root.
//
// Phase 6 target.

import { corsHeaders } from '../_shared/cors.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  return new Response(
    JSON.stringify({ error: { code: 'not_implemented', message: 'Phase 6 scaffold' } }),
    { status: 501, headers: { ...corsHeaders, 'content-type': 'application/json' } },
  );
});
