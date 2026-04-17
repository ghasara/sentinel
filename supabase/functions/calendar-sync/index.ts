// Edge Function: calendar-sync
//
// Invoked by pg_cron every 5 minutes. Polls each org's calendar integration,
// detects new/changed interview events, creates/updates sessions, enqueues
// candidate install emails.
//
// Phase 5 target.
//
// Read: docs/workflows.md §2.1.

Deno.serve(async (_req) => {
  // TODO(Phase 5): iterate calendar_integrations, delta-sync, detect interviews,
  // create sessions, send emails.

  return new Response(JSON.stringify({ status: 'scaffold' }), {
    headers: { 'content-type': 'application/json' },
  });
});
