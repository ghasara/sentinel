#!/usr/bin/env -S node --import=tsx
/**
 * Seed dev auth users into local Supabase.
 *
 * Run after `supabase start` + `supabase db reset`:
 *   pnpm -w tsx scripts/seed-auth.ts
 *
 * Creates two users per sso_domain seeded in supabase/seed.sql. The
 * handle_new_auth_user trigger links them to the matching organization
 * and populates app_metadata for RLS.
 *
 * Never run against production — uses the local service-role key printed
 * by `supabase start`.
 */

import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321';
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SERVICE_ROLE_KEY) {
  console.error(
    'SUPABASE_SERVICE_ROLE_KEY is unset. Grab it from `supabase start` output ' +
      'and export it before running this script.',
  );
  process.exit(1);
}

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

type Seed = { email: string; password: string; role: 'admin' | 'reviewer' | 'interviewer' };

const seeds: Seed[] = [
  { email: 'admin@acme.test', password: 'sentinel-dev-acme', role: 'admin' },
  { email: 'review@acme.test', password: 'sentinel-dev-acme', role: 'reviewer' },
  { email: 'iv@acme.test', password: 'sentinel-dev-acme', role: 'interviewer' },
  { email: 'admin@globex.test', password: 'sentinel-dev-globex', role: 'admin' },
  { email: 'review@globex.test', password: 'sentinel-dev-globex', role: 'reviewer' },
  { email: 'iv@globex.test', password: 'sentinel-dev-globex', role: 'interviewer' },
];

async function main() {
  for (const s of seeds) {
    // createUser is idempotent-friendly — on duplicate it errors; we catch and skip.
    const { data, error } = await admin.auth.admin.createUser({
      email: s.email,
      password: s.password,
      email_confirm: true,
    });
    if (error && !/already/i.test(error.message)) {
      console.error(`[seed-auth] failed for ${s.email}:`, error.message);
      continue;
    }
    const userId = data?.user?.id;
    if (!userId) continue;

    // Upgrade the role assigned by the trigger (which defaults to
    // 'interviewer' based on sso_domain match).
    const { error: roleErr } = await admin
      .from('users')
      .update({ role: s.role })
      .eq('auth_user_id', userId);
    if (roleErr) {
      console.error(`[seed-auth] role update failed for ${s.email}:`, roleErr.message);
      continue;
    }

    // Sync app_metadata.role so JWTs minted on next login carry the right role.
    const { error: metaErr } = await admin.auth.admin.updateUserById(userId, {
      app_metadata: { role: s.role } as Record<string, unknown>,
    });
    if (metaErr) {
      console.error(`[seed-auth] app_metadata sync failed for ${s.email}:`, metaErr.message);
    }

    console.log(`[seed-auth] ok: ${s.email} (${s.role})`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
