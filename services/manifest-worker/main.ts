// Manifest worker.
//
// Runs every 5 minutes. Reads `manifests` rows with status='approved',
// HSM-signs the body, uploads the signed manifest + TUF targets.json
// to Supabase Storage, and marks the row status='published'.
//
// Runs outside Supabase because it needs HSM (PKCS#11) credentials. Hosted
// on Fly.io.
//
// Phase 6 target. See docs/development-plan.md Phase 6 and
// docs/architecture.md ADR-007.

const INTERVAL_MS = 5 * 60 * 1000;

async function tick() {
  // TODO(Phase 6):
  //   1. SELECT * FROM manifests WHERE status='approved'
  //   2. For each, sign via HSM
  //   3. Upload to Supabase Storage
  //   4. Update targets.json (TUF metadata)
  //   5. UPDATE manifests SET status='published'
  //   6. Emit audit_log
  console.log(`[manifest-worker] tick at ${new Date().toISOString()} — scaffold, no-op`);
}

await tick();
setInterval(tick, INTERVAL_MS);
