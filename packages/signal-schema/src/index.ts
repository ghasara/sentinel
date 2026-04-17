/**
 * Sentinel signal schema — source of truth.
 *
 * See docs/technical.md §10-11 for the full specification.
 * Phase 2 will flesh this out (schema validation, AJV compiled validator,
 * TypeScript types derived from schema).
 */

export { signalEnvelopeSchema } from './envelope.js';
export type { SignalKind, Severity, Signal, SignalEnvelope } from './types.js';
