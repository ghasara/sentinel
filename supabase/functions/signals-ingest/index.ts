// Edge Function: signals-ingest
//
// POST /functions/v1/signals-ingest
//
// Phase 2 target — see docs/development-plan.md.
//
// Responsibilities:
//   - Authenticate helper JWT.
//   - Verify ed25519 signature on body against session.helper_pubkey.
//   - Validate payload against JSON Schema.
//   - Dedupe on (session_id, dedup_key).
//   - Insert into signals table (Postgres trigger handles scoring).
//
// Read: docs/technical.md §7.2 for request/response shape and error codes.
//       docs/security.md §4-5 for authn/crypto invariants.
//       packages/signal-schema for the envelope schema.

import { corsHeaders } from '../_shared/cors.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  // TODO(Phase 2):
  //   1. Extract + verify Bearer JWT (scope includes 'signals:upload')
  //   2. Load session.helper_pubkey from DB
  //   3. Canonicalize body, verify ed25519 signature
  //   4. Schema-validate
  //   5. Dedupe-insert in a single transaction

  return new Response(
    JSON.stringify({ error: { code: 'not_implemented', message: 'Phase 2 scaffold' } }),
    { status: 501, headers: { ...corsHeaders, 'content-type': 'application/json' } },
  );
});
