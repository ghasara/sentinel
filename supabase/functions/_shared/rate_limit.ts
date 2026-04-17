/**
 * In-memory rate limiter for Edge Functions.
 *
 * Supabase Edge Functions run per-region per-worker; a simple in-memory token
 * bucket per (key, function) instance is good enough to blunt obvious floods.
 * Real defense in depth adds a Postgres-backed counter (rate_limit_counters
 * table with a UNIQUE (key, window_start) row and UPSERT ... RETURNING count)
 * — deferred to the first real incident, to avoid writing DB round-trips into
 * the hot path prematurely.
 *
 * Key choice:
 *   - signals-ingest: key = session_id (one helper per session anyway).
 *   - session-attach: key = IP address from x-forwarded-for.
 *   - candidate-report: key = token prefix (report URLs fan out per candidate).
 */

type Bucket = { tokens: number; refilledAt: number };

const BUCKETS = new Map<string, Bucket>();

export type RateLimitParams = {
  capacity: number; // max tokens in the bucket
  refillPerSec: number; // tokens refilled per second
};

export function tryConsume(key: string, params: RateLimitParams, cost = 1): boolean {
  const now = Date.now();
  let b = BUCKETS.get(key);
  if (!b) {
    b = { tokens: params.capacity, refilledAt: now };
    BUCKETS.set(key, b);
  }
  const elapsedSec = (now - b.refilledAt) / 1000;
  if (elapsedSec > 0) {
    b.tokens = Math.min(params.capacity, b.tokens + elapsedSec * params.refillPerSec);
    b.refilledAt = now;
  }
  if (b.tokens < cost) return false;
  b.tokens -= cost;
  return true;
}

export function clientIp(req: Request): string {
  const h = req.headers.get('x-forwarded-for');
  if (!h) return 'unknown';
  return h.split(',')[0].trim();
}
