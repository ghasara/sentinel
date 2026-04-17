import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.43.0';
import { env } from './env.ts';

/**
 * Service-role Supabase client. Bypasses RLS. Use ONLY in audited paths —
 * session-create (platform-authenticated), signals-ingest (helper-authenticated
 * with ed25519), heartbeat, and calendar-sync.
 */
export function serviceClient(): SupabaseClient {
  return createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
