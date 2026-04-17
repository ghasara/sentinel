// Edge Function: stripe-webhook
//
// POST /functions/v1/stripe-webhook
//   Stripe-Signature: t=...,v1=...
//
// Receives subscription lifecycle events from Stripe and mirrors the state
// into public.billing_subscriptions.
//
// Auth = Stripe signature header. We verify with the webhook signing secret.
// No user JWT required.

import { serviceClient } from '../_shared/db.ts';
import { handleOptions, json, error } from '../_shared/http.ts';
import { optionalEnv, requireEnv } from '../_shared/env.ts';
import { log } from '../_shared/log.ts';

type StripeEvent = {
  id: string;
  type: string;
  data: { object: StripeSubscription };
};

type StripeSubscription = {
  id: string;
  customer: string;
  status: string;
  items: { data: Array<{ price: { lookup_key?: string } }> };
  metadata?: Record<string, string>;
  current_period_start?: number;
  current_period_end?: number;
  canceled_at?: number | null;
};

Deno.serve(async (req) => {
  const opts = handleOptions(req);
  if (opts) return opts;
  if (req.method !== 'POST') return error('bad_request', 'POST only', 405);

  const sig = req.headers.get('stripe-signature') ?? '';
  const secret = optionalEnv('STRIPE_WEBHOOK_SECRET', '');
  if (!secret) {
    log.error('stripe_webhook_secret_missing');
    return error('internal', 'STRIPE_WEBHOOK_SECRET unset', 500);
  }
  const raw = await req.text();
  const ok = await verifyStripeSignature(raw, sig, secret);
  if (!ok) return error('unauthorized', 'bad stripe signature', 401);

  let event: StripeEvent;
  try {
    event = JSON.parse(raw) as StripeEvent;
  } catch {
    return error('bad_request', 'invalid json');
  }

  const sub = event.data.object;
  const orgId = sub.metadata?.organization_id;
  if (!orgId) {
    log.warn('stripe_event_missing_org_id', { event_id: event.id, type: event.type });
    return json({ ok: true, noop: 'no organization_id in metadata' });
  }

  const plan = inferPlan(sub);
  const status = mapStatus(sub.status);

  const sb = serviceClient();

  const { data: idData, error: idErr } = await sb.rpc(
    'make_id' as never,
    { prefix: 'bill' } as never,
  );
  if (idErr) return error('internal', idErr.message, 500);

  const payload = {
    id: idData as unknown as string,
    organization_id: orgId,
    stripe_customer_id: sub.customer,
    stripe_subscription_id: sub.id,
    plan,
    status,
    current_period_start: sub.current_period_start
      ? new Date(sub.current_period_start * 1000).toISOString()
      : null,
    current_period_end: sub.current_period_end
      ? new Date(sub.current_period_end * 1000).toISOString()
      : null,
    canceled_at: sub.canceled_at ? new Date(sub.canceled_at * 1000).toISOString() : null,
  };

  const { error: upErr } = await sb
    .from('billing_subscriptions')
    // deno-lint-ignore no-explicit-any
    .upsert(payload as any, { onConflict: 'organization_id' });
  if (upErr) return error('internal', upErr.message, 500);

  await sb.from('audit_log').insert({
    actor_type: 'system',
    organization_id: orgId,
    action: 'billing.subscription_sync',
    target_type: 'billing_subscription',
    target_id: sub.id,
    details: { event_type: event.type, plan, status },
  });

  log.info('stripe_event_applied', { event_id: event.id, event_type: event.type });
  return json({ ok: true });
});

function mapStatus(stripeStatus: string): string {
  // Map Stripe's statuses onto our check-constrained values.
  const map: Record<string, string> = {
    trialing: 'trialing',
    active: 'active',
    past_due: 'past_due',
    canceled: 'canceled',
    unpaid: 'unpaid',
    incomplete: 'incomplete',
    incomplete_expired: 'canceled',
  };
  return map[stripeStatus] ?? 'incomplete';
}

function inferPlan(sub: StripeSubscription): string {
  const key = sub.items?.data?.[0]?.price?.lookup_key ?? '';
  if (/enterprise/i.test(key)) return 'enterprise';
  if (/team/i.test(key)) return 'team';
  return 'starter';
}

// -----------------------------------------------------------------------
// Stripe signature verification.
// Implements Stripe's HMAC-SHA256 scheme over `${timestamp}.${raw_body}`
// so we don't need the Stripe SDK in Deno.
// -----------------------------------------------------------------------

async function verifyStripeSignature(
  raw: string,
  header: string,
  secret: string,
  toleranceSeconds = 300,
): Promise<boolean> {
  // Header: `t=timestamp,v1=sig,v1=sig2,...`
  const pairs = header.split(',').map((p) => p.split('='));
  const t = pairs.find(([k]) => k === 't')?.[1] ?? '';
  const sigs = pairs.filter(([k]) => k === 'v1').map(([, v]) => v);
  if (!t || sigs.length === 0) return false;

  const ts = parseInt(t, 10);
  if (!ts || Math.abs(Date.now() / 1000 - ts) > toleranceSeconds) return false;

  const payload = `${t}.${raw}`;
  const expected = await hmacHex(payload, secret);

  for (const s of sigs) {
    if (safeEqual(s, expected)) return true;
  }
  return false;
}

async function hmacHex(message: string, keyStr: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(keyStr),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(message)));
  return Array.from(sig, (b) => b.toString(16).padStart(2, '0')).join('');
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// Use requireEnv in a place that won't cold-start trigger it, so the
// webhook handler can fail loudly on missing env at the right moment.
const _assertEnv: unknown = (): string => requireEnv('STRIPE_WEBHOOK_SECRET');
void _assertEnv;
