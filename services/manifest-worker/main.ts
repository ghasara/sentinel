// Manifest worker.
//
// Runs every 5 minutes. Reads `manifests` rows with status='approved',
// signs the canonical body with an ed25519 key, uploads the signed manifest
// to Supabase Storage, and marks the row status='published'.
//
// Signing:
// - Phase 6 default: a local ed25519 keypair on disk (env
//   SENTINEL_MANIFEST_SIGNING_KEY, 32-byte raw secret, base64). The user
//   deferred HSM integration; this path stays runnable for local / CI use.
// - Prod path: PKCS#11 via AWS CloudHSM or equivalent. Swap the body of
//   `sign()`; the rest of the worker is unchanged. See ADR-007.
//
// Supabase access: service-role (bypasses RLS; every action is audited).

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.43.0';
import { ed25519 } from 'https://esm.sh/@noble/curves@1.4.0/ed25519';

const INTERVAL_MS = 5 * 60 * 1000;

const SUPABASE_URL = req('SUPABASE_URL');
const SERVICE_ROLE = req('SUPABASE_SERVICE_ROLE_KEY');
const SIGNING_KEY_B64 = Deno.env.get('SENTINEL_MANIFEST_SIGNING_KEY') ?? '';
const SIGNING_KEY_ID = Deno.env.get('SENTINEL_MANIFEST_SIGNING_KEY_ID') ?? 'dev-ed25519-v1';
const STORAGE_BUCKET = Deno.env.get('SENTINEL_MANIFESTS_BUCKET') ?? 'manifests';

const sb = createClient(SUPABASE_URL, SERVICE_ROLE, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function tick() {
  console.log(`[manifest-worker] tick at ${new Date().toISOString()}`);

  const { data: rows, error: selErr } = await sb
    .from('manifests')
    .select('id, version, body, status')
    .eq('status', 'approved');
  if (selErr) {
    console.error('[manifest-worker] select failed', selErr);
    return;
  }

  for (const row of (rows ?? []) as Array<{
    id: string;
    version: number;
    body: unknown;
    status: string;
  }>) {
    try {
      await publish(row);
    } catch (e) {
      console.error(`[manifest-worker] publish ${row.id} failed`, e);
    }
  }
}

async function publish(row: { id: string; version: number; body: unknown }) {
  const canonical = canonicalJson(row.body);
  const message = new TextEncoder().encode(canonical);

  const signature = sign(message);
  if (!signature) {
    console.warn(
      `[manifest-worker] SENTINEL_MANIFEST_SIGNING_KEY unset — skipping version ${row.version}`,
    );
    return;
  }

  const artifact = {
    version: row.version,
    body: row.body,
    signature_b64: bytesToB64(signature),
    signing_keyid: SIGNING_KEY_ID,
    published_at: new Date().toISOString(),
  };
  const path = `${row.version}.json`;
  const { error: upErr } = await sb.storage
    .from(STORAGE_BUCKET)
    .upload(path, new Blob([JSON.stringify(artifact, null, 2)]), {
      upsert: true,
      contentType: 'application/json',
    });
  if (upErr) {
    console.error('[manifest-worker] storage upload failed', upErr);
    return;
  }

  // Supersede any currently-published manifest.
  await sb.from('manifests').update({ status: 'superseded' }).eq('status', 'published');

  const { error: pubErr } = await sb
    .from('manifests')
    .update({
      status: 'published',
      signature: signature,
      signing_keyid: SIGNING_KEY_ID,
      published_at: new Date().toISOString(),
    })
    .eq('id', row.id);
  if (pubErr) {
    console.error('[manifest-worker] publish update failed', pubErr);
    return;
  }

  await sb.from('audit_log').insert({
    actor_type: 'system',
    action: 'manifest.publish',
    target_type: 'manifest',
    target_id: row.id,
    details: { version: row.version, keyid: SIGNING_KEY_ID, path },
  });

  console.log(`[manifest-worker] published version ${row.version}`);
}

function sign(message: Uint8Array): Uint8Array | null {
  if (!SIGNING_KEY_B64) return null;
  const key = b64ToBytes(SIGNING_KEY_B64);
  if (key.length !== 32) {
    throw new Error('SENTINEL_MANIFEST_SIGNING_KEY must decode to 32 bytes (ed25519 secret key).');
  }
  return ed25519.sign(message, key);
}

// RFC 8785 canonical JSON — same algorithm as helper / edge function / dashboard.
function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']';
  const obj = value as Record<string, unknown>;
  return (
    '{' +
    Object.keys(obj)
      .sort()
      .map((k) => JSON.stringify(k) + ':' + canonicalJson(obj[k]))
      .join(',') +
    '}'
  );
}

function b64ToBytes(s: string): Uint8Array {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToB64(u8: Uint8Array): string {
  let s = '';
  for (const b of u8) s += String.fromCharCode(b);
  return btoa(s);
}

function req(name: string): string {
  const v = Deno.env.get(name);
  if (!v) {
    console.error(`Missing env var: ${name}`);
    Deno.exit(1);
  }
  return v;
}

await tick();
setInterval(tick, INTERVAL_MS);
