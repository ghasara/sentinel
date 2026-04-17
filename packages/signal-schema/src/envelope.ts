/**
 * JSON Schema for the signal envelope uploaded by the helper.
 *
 * In Phase 2 this is compiled by AJV in the signals-ingest Edge Function for
 * input validation. Unknown properties are rejected (additionalProperties=false).
 *
 * Kept as a plain object (not JSON-file) so TypeScript can type it.
 */

export const signalEnvelopeSchema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  type: 'object',
  additionalProperties: false,
  required: ['session_id', 'agent_time', 'signals', 'sig'],
  properties: {
    // CHAR(30) IDs: 'sess_' (5) + 10–25 chars of entropy. Accepts both ULIDs
    // (base32 Crockford, 26 upper chars — too long; truncated at the DB) and
    // the hex suffixes produced by public.make_id() (24 hex chars).
    session_id: { type: 'string', pattern: '^sess_[A-Za-z0-9_-]{10,30}$' },
    agent_time: { type: 'string', format: 'date-time' },
    signals: {
      type: 'array',
      maxItems: 200,
      items: { $ref: '#/$defs/Signal' },
    },
    sig: { type: 'string' },
  },
  $defs: {
    Signal: {
      type: 'object',
      additionalProperties: false,
      required: ['id', 'kind', 'severity', 'first_seen', 'last_seen', 'evidence', 'dedup_key'],
      properties: {
        id: { type: 'string', pattern: '^sig_[A-Za-z0-9_-]{10,30}$' },
        kind: {
          enum: [
            'protected_window',
            'audio_loopback_session',
            'denylisted_bundle_present',
            'archetype_overlay',
            'custom_url_scheme',
            'virtual_audio_device_active',
            'helper_integrity_failure',
            'heartbeat',
            'session_end',
          ],
        },
        severity: { enum: ['info', 'low', 'medium', 'high'] },
        first_seen: { type: 'string', format: 'date-time' },
        last_seen: { type: 'string', format: 'date-time' },
        evidence: { type: 'object' },
        dedup_key: { type: 'string', maxLength: 128 },
      },
    },
  },
} as const;
