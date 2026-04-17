/**
 * HS256 JWT sign/verify using the Supabase project's JWT secret.
 *
 * We mint helper JWTs here rather than using Supabase Auth directly because
 * helpers aren't humans and don't have auth.users rows. Signing with the
 * same HS256 secret means Postgres RLS policies that read auth.jwt() work
 * for helper tokens out of the box — the policy just checks
 * (auth.jwt() ->> 'role') = 'helper'.
 *
 * Using jose (works in Deno; installed via esm.sh).
 */

import { create, verify, getNumericDate } from 'https://deno.land/x/djwt@v3.0.2/mod.ts';
import { env } from './env.ts';

export type HelperClaims = {
  sub: string; // session_id
  role: 'helper';
  aud: string; // Supabase audience, default "authenticated"
  iat: number;
  exp: number;
  app_metadata: {
    organization_id: string;
    helper_pubkey_fp: string; // first 16 hex chars of sha256(pubkey)
  };
};

async function key(): Promise<CryptoKey> {
  const secret = env.SUPABASE_JWT_SECRET;
  const encoder = new TextEncoder();
  return await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

export async function signHelperJwt(params: {
  session_id: string;
  organization_id: string;
  helper_pubkey_fp: string;
  ttlSeconds: number;
}): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const payload: HelperClaims = {
    sub: params.session_id,
    role: 'helper',
    aud: env.SIGNAL_JWT_AUDIENCE,
    iat: now,
    exp: getNumericDate(params.ttlSeconds),
    app_metadata: {
      organization_id: params.organization_id,
      helper_pubkey_fp: params.helper_pubkey_fp,
    },
  };
  return await create({ alg: 'HS256', typ: 'JWT' }, payload, await key());
}

export async function verifyHelperJwt(token: string): Promise<HelperClaims> {
  const payload = (await verify(token, await key())) as unknown as HelperClaims;
  if (payload.role !== 'helper') throw new Error('not a helper JWT');
  return payload;
}

export function bearerFrom(req: Request): string | null {
  const h = req.headers.get('authorization') ?? '';
  const m = h.match(/^Bearer (.+)$/i);
  return m ? m[1] : null;
}
