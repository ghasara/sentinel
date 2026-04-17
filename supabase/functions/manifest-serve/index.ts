// Edge Function: manifest-serve
//
// GET /functions/v1/manifest-serve              → latest published manifest
// GET /functions/v1/manifest-serve?version=N    → that specific version
//
// Returns the signed manifest body. Helper pins a trust root (root.json)
// and verifies the detached signature client-side before applying the
// allowlist/denylist.

import { handleOptions, json, error } from '../_shared/http.ts';
import { serviceClient } from '../_shared/db.ts';

type ManifestRow = {
  id: string;
  version: number;
  body: Record<string, unknown>;
  signature: Uint8Array | null;
  signing_keyid: string | null;
  status: 'proposed' | 'approved' | 'published' | 'superseded' | 'revoked';
  published_at: string | null;
};

Deno.serve(async (req) => {
  const opts = handleOptions(req);
  if (opts) return opts;
  if (req.method !== 'GET') return error('bad_request', 'GET only', 405);

  const url = new URL(req.url);
  const versionStr = url.searchParams.get('version');

  const sb = serviceClient();

  const query = sb
    .from('manifests')
    .select('id, version, body, signature, signing_keyid, status, published_at')
    .eq('status', 'published')
    .order('version', { ascending: false })
    .limit(1);

  const { data: rows, error: selErr } = versionStr
    ? await sb
        .from('manifests')
        .select('id, version, body, signature, signing_keyid, status, published_at')
        .eq('version', parseInt(versionStr, 10))
        .in('status', ['published', 'superseded'])
        .limit(1)
    : await query;

  if (selErr) return error('internal', selErr.message, 500);
  if (!rows || rows.length === 0) return error('not_found', 'no manifest found', 404);

  const m = rows[0] as unknown as ManifestRow;

  return json(
    {
      version: m.version,
      body: m.body,
      signature_b64: m.signature ? toB64(m.signature as Uint8Array) : null,
      signing_keyid: m.signing_keyid,
      published_at: m.published_at,
    },
    200,
  );
});

function toB64(u8: Uint8Array): string {
  // Deno doesn't have Buffer; use btoa on a binary string.
  let s = '';
  for (const b of u8) s += String.fromCharCode(b);
  return btoa(s);
}
