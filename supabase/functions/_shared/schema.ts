/**
 * JSON Schema validation for the signal envelope.
 *
 * The schema lives in packages/signal-schema; Deno imports it directly.
 * We compile once per function instance (module scope) and reuse.
 */

import Ajv2020 from 'https://esm.sh/ajv@8.17.1/dist/2020';
import addFormats from 'https://esm.sh/ajv-formats@3.0.1';
import { signalEnvelopeSchema } from '../../../packages/signal-schema/src/envelope.ts';

// @ts-expect-error — Ajv's default export interop differs between CJS and ESM
const ajv = new Ajv2020.default({ allErrors: true, strict: false });
// @ts-expect-error — addFormats' CJS default export type is off
addFormats.default(ajv);

const _validate = ajv.compile(signalEnvelopeSchema as unknown as object);

export function validateEnvelope(body: unknown): { ok: true } | { ok: false; errors: unknown[] } {
  if (_validate(body)) return { ok: true };
  return { ok: false, errors: (_validate.errors ?? []) as unknown[] };
}
