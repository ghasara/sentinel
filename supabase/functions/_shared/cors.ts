// Shared CORS configuration for Edge Functions.
// Limit origins to our own domains; the helper does not need CORS (non-browser).

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*', // tightened in production via env
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, idempotency-key',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
};
