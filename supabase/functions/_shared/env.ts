// Central env access. Edge Functions run in Deno; envs come from the
// Supabase CLI (supabase/functions/.env or platform config).

export function requireEnv(name: string): string {
  const v = Deno.env.get(name);
  if (!v) throw new Error(`Missing env var: ${name}`);
  return v;
}

export function optionalEnv(name: string, fallback: string): string {
  return Deno.env.get(name) ?? fallback;
}

// Supabase automatically injects SUPABASE_URL, SUPABASE_ANON_KEY, and
// SUPABASE_SERVICE_ROLE_KEY into Edge Functions. SUPABASE_JWT_SECRET is
// the HS256 secret Supabase Auth uses to sign JWTs — we reuse it to mint
// our helper JWTs so auth.jwt() accepts them out of the box.
export const env = {
  get SUPABASE_URL() {
    return requireEnv('SUPABASE_URL');
  },
  get SUPABASE_SERVICE_ROLE_KEY() {
    return requireEnv('SUPABASE_SERVICE_ROLE_KEY');
  },
  get SUPABASE_JWT_SECRET() {
    return requireEnv('SUPABASE_JWT_SECRET');
  },
  get SIGNAL_JWT_AUDIENCE() {
    return optionalEnv('SIGNAL_JWT_AUDIENCE', 'authenticated');
  },
};
