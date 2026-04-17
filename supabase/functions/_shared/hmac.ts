/**
 * Candidate-report URLs carry an HMAC over the session_id so anyone with
 * the URL can view the report (it was emailed to them) without needing
 * an account — but nobody can guess another candidate's URL.
 *
 * Separate secret from SUPABASE_JWT_SECRET to scope blast radius.
 */
import { optionalEnv } from './env.ts';

function secret(): string {
  return (
    optionalEnv('CANDIDATE_REPORT_HMAC_SECRET', '') || optionalEnv('SUPABASE_JWT_SECRET', '') // dev fallback
  );
}

async function hmacSha256(message: string, keyStr: string): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(keyStr),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return new Uint8Array(sig);
}

function toB64Url(u8: Uint8Array): string {
  let s = '';
  for (const b of u8) s += String.fromCharCode(b);
  return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function fromB64Url(s: string): Uint8Array {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
  const bin = atob(b64 + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * Mint a 30-day HMAC token for a candidate report URL.
 * Token layout: `<session_id>.<expSeconds>.<mac>`.
 */
export async function mintCandidateReportToken(
  session_id: string,
  ttlSeconds = 30 * 24 * 60 * 60,
): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const msg = `${session_id}.${exp}`;
  const mac = await hmacSha256(msg, secret());
  return `${msg}.${toB64Url(mac)}`;
}

export async function verifyCandidateReportToken(
  token: string,
): Promise<{ session_id: string } | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [session_id, expStr, macB64] = parts;
  const exp = parseInt(expStr, 10);
  if (!exp || exp * 1000 < Date.now()) return null;

  const expected = await hmacSha256(`${session_id}.${exp}`, secret());
  const got = fromB64Url(macB64);
  if (expected.length !== got.length) return null;

  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected[i] ^ got[i];
  if (diff !== 0) return null;

  return { session_id };
}
