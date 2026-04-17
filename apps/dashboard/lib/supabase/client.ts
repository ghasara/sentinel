'use client';

import { createBrowserClient } from '@supabase/ssr';
import type { Database } from '../types/database';

/**
 * Browser-side Supabase client. Use from client components for Realtime
 * subscriptions or when RSC isn't feasible. RLS still applies — the anon
 * key only lets the client act as the logged-in user.
 */
export function createBrowserSupabaseClient() {
  return createBrowserClient<Database>(
    requireEnv('NEXT_PUBLIC_SUPABASE_URL'),
    requireEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY'),
  );
}

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) {
    throw new Error(`Missing ${name}. See apps/dashboard/.env.example.`);
  }
  return v;
}
