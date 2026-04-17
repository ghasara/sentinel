/**
 * Ed25519 verification for helper signal uploads.
 *
 * The helper signs the canonicalized JSON body (everything except the `sig`
 * field) with its per-session ephemeral private key; we verify against
 * sessions.helper_pubkey registered at session-attach time.
 */

import { ed25519 } from 'https://esm.sh/@noble/curves@1.4.0/ed25519';

/**
 * RFC 8785–style canonical JSON: sort object keys, serialize with no
 * insignificant whitespace, UTF-8 encode. This must match the helper's
 * canonicalization byte-for-byte.
 */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) {
    return '[' + value.map(canonicalJson).join(',') + ']';
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalJson(obj[k])).join(',') + '}';
}

/**
 * Verify an ed25519 signature over the canonical JSON of `body` minus its
 * `sig` field. Returns true iff the signature matches the provided pubkey.
 *
 * pubkey: 32-byte Uint8Array.
 * sig: 64-byte Uint8Array (base64 from the envelope is decoded by caller).
 */
export function verifyEnvelopeSignature(
  body: Record<string, unknown> & { sig: string },
  pubkey: Uint8Array,
): boolean {
  const { sig, ...rest } = body;
  const msg = new TextEncoder().encode(canonicalJson(rest));
  const sigBytes = base64ToBytes(sig);
  if (sigBytes.length !== 64) return false;
  try {
    return ed25519.verify(sigBytes, msg, pubkey);
  } catch {
    return false;
  }
}

export function base64ToBytes(b64: string): Uint8Array {
  // Accept both base64 and base64url.
  const s = b64.replace(/-/g, '+').replace(/_/g, '/');
  const pad = s.length % 4 === 0 ? '' : '='.repeat(4 - (s.length % 4));
  const bin = atob(s + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function bytesToHex(b: Uint8Array): string {
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

export async function pubkeyFingerprint(pubkey: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', pubkey));
  return bytesToHex(digest.slice(0, 8));
}
