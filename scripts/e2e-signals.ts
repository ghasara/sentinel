#!/usr/bin/env -S node --import=tsx
/**
 * End-to-end Phase 2 smoke test.
 *
 * Against a running local Supabase (`supabase start` + migrations applied +
 * seed-auth run), this:
 *   1. Creates a session via session-create (dev SDK token).
 *   2. Generates an ed25519 keypair for a fake helper.
 *   3. Attaches via session-attach.
 *   4. Posts a signed signal envelope with 3 signals.
 *   5. Reads sessions.risk_score back and asserts it's non-zero and tiered.
 *
 * Run:
 *   DEV_SDK_TOKEN=dev-sdk-token \
 *   SUPABASE_URL=http://127.0.0.1:54321 \
 *   SUPABASE_SERVICE_ROLE_KEY=... \
 *   pnpm -w tsx scripts/e2e-signals.ts
 */

import { createClient } from '@supabase/supabase-js';
import { ed25519 } from '@noble/curves/ed25519';
import { randomBytes } from 'node:crypto';

const BASE =
  process.env.SUPABASE_FUNCTIONS_URL ??
  `${process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321'}/functions/v1`;
const SRK = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const SDK = process.env.DEV_SDK_TOKEN ?? 'dev-sdk-token';

if (!SRK) {
  console.error('SUPABASE_SERVICE_ROLE_KEY required');
  process.exit(1);
}

const admin = createClient(process.env.SUPABASE_URL!, SRK);

function b64(u8: Uint8Array): string {
  return Buffer.from(u8).toString('base64');
}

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

async function main() {
  // 1. Pick any org to target
  const { data: orgs, error: orgErr } = await admin.from('organizations').select('id').limit(1);
  if (orgErr || !orgs?.length) throw new Error(`no orgs seeded: ${orgErr?.message}`);
  const organization_id = orgs[0].id as string;

  // 2. session-create
  const createRes = await fetch(`${BASE}/session-create`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${SDK}` },
    body: JSON.stringify({
      organization_id,
      candidate_email: 'e2e@applicant.example',
    }),
  });
  if (!createRes.ok)
    throw new Error(`session-create: ${createRes.status} ${await createRes.text()}`);
  const { session_id, candidate_session_token } = (await createRes.json()) as {
    session_id: string;
    candidate_session_token: string;
  };
  console.log('session-create →', session_id);

  // 3. keypair + attach
  const sk = randomBytes(32);
  const pk = ed25519.getPublicKey(sk);
  const attachRes = await fetch(`${BASE}/session-attach`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      session_id,
      candidate_session_token,
      helper_pubkey: b64(pk),
      helper_version: '0.0.1-e2e',
      helper_os: 'macos',
      helper_build_hash: 'sha256:e2e',
    }),
  });
  if (!attachRes.ok)
    throw new Error(`session-attach: ${attachRes.status} ${await attachRes.text()}`);
  const { helper_jwt } = (await attachRes.json()) as { helper_jwt: string };
  console.log('session-attach → JWT minted');

  // 4. craft + sign envelope
  const now = new Date().toISOString();
  const sigs = [
    {
      id: `sig_${randomBytes(12).toString('hex')}`,
      kind: 'protected_window',
      severity: 'high',
      first_seen: now,
      last_seen: now,
      evidence: { bundle_id: 'com.electron.interviewAlly' },
      dedup_key: 'pw:interviewAlly',
    },
    {
      id: `sig_${randomBytes(12).toString('hex')}`,
      kind: 'audio_loopback_session',
      severity: 'high',
      first_seen: now,
      last_seen: now,
      evidence: { process: 'Interview Ally.app' },
      dedup_key: 'al:interviewAlly',
    },
    {
      id: `sig_${randomBytes(12).toString('hex')}`,
      kind: 'custom_url_scheme',
      severity: 'medium',
      first_seen: now,
      last_seen: now,
      evidence: { scheme: 'interviewally' },
      dedup_key: 'us:interviewally',
    },
  ];
  const envelopeUnsigned = { session_id, agent_time: now, signals: sigs };
  const msg = new TextEncoder().encode(canonicalJson(envelopeUnsigned));
  const sig = ed25519.sign(msg, sk);
  const envelope = { ...envelopeUnsigned, sig: b64(sig) };

  const ingestRes = await fetch(`${BASE}/signals-ingest`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${helper_jwt}`,
    },
    body: JSON.stringify(envelope),
  });
  if (!ingestRes.ok)
    throw new Error(`signals-ingest: ${ingestRes.status} ${await ingestRes.text()}`);
  console.log('signals-ingest →', await ingestRes.json());

  // 5. Read back the risk score
  const { data: row, error: rowErr } = await admin
    .from('sessions')
    .select('risk_score, score_tier')
    .eq('id', session_id)
    .single();
  if (rowErr) throw rowErr;
  console.log('risk_score =', row.risk_score, 'tier =', row.score_tier);

  // Expected: 80 + 70 + 40 = 190 → critical.
  if (row.risk_score !== 190) {
    throw new Error(`expected risk_score=190, got ${row.risk_score}`);
  }
  if (row.score_tier !== 'critical') {
    throw new Error(`expected score_tier=critical, got ${row.score_tier}`);
  }

  // 6. Tamper test — resend the SAME envelope with a different sig; must 401.
  const tamper = { ...envelope, sig: b64(new Uint8Array(64)) };
  const badRes = await fetch(`${BASE}/signals-ingest`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${helper_jwt}`,
    },
    body: JSON.stringify(tamper),
  });
  if (badRes.status !== 401) {
    throw new Error(`expected 401 on bad sig, got ${badRes.status}`);
  }
  console.log('tamper test → rejected (401) ✓');

  console.log('\n✅ Phase 2 end-to-end smoke passed.');
}

main().catch((e) => {
  console.error('\n❌', e);
  process.exit(1);
});
