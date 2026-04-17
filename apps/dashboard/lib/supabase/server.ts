import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { cookies } from 'next/headers';
import type { Database } from '../types/database';

/**
 * Server-side Supabase client. Reads/writes auth cookies through Next.js's
 * `cookies()` API. Use from server components, route handlers, and
 * middleware (middleware uses its own flavor — see middleware.ts).
 */
export function createServerSupabaseClient() {
  const cookieStore = cookies();

  return createServerClient<Database>(
    requireEnv('NEXT_PUBLIC_SUPABASE_URL'),
    requireEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY'),
    {
      cookies: {
        get(name: string) {
          return cookieStore.get(name)?.value;
        },
        set(name: string, value: string, options: CookieOptions) {
          try {
            cookieStore.set({ name, value, ...options });
          } catch {
            // `cookies()` is read-only from RSC. In that path, middleware
            // refreshes the session and sets cookies on its response —
            // see middleware.ts. Safe to ignore here.
          }
        },
        remove(name: string, options: CookieOptions) {
          try {
            cookieStore.set({ name, value: '', ...options });
          } catch {
            // See note above.
          }
        },
      },
    },
  );
}

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) {
    throw new Error(
      `Missing ${name}. Copy .env.example to .env.local and fill it in. ` +
        `If running locally, values are printed by \`supabase start\`.`,
    );
  }
  return v;
}
