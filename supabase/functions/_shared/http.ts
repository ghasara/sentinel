import { corsHeaders } from './cors.ts';

export type ErrorCode =
  | 'not_implemented'
  | 'bad_request'
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'conflict'
  | 'rate_limited'
  | 'invalid_signature'
  | 'schema_validation_failed'
  | 'session_inactive'
  | 'internal';

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'content-type': 'application/json' },
  });
}

export function error(
  code: ErrorCode,
  message: string,
  status = 400,
  extra?: Record<string, unknown>,
): Response {
  return json({ error: { code, message, ...extra } }, status);
}

export function handleOptions(req: Request): Response | null {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  return null;
}

export async function readJson<T = unknown>(req: Request): Promise<T> {
  const ct = req.headers.get('content-type') ?? '';
  if (!ct.includes('application/json')) {
    throw new Error('content-type must be application/json');
  }
  return (await req.json()) as T;
}
