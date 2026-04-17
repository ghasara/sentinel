import Ajv2020 from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import { describe, expect, it } from 'vitest';
import { signalEnvelopeSchema } from './envelope.js';

const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats(ajv);
const validate = ajv.compile(signalEnvelopeSchema as unknown as object);

const goodEnvelope = {
  session_id: 'sess_0123456789abcdef01234567',
  agent_time: '2026-04-18T10:00:00.000Z',
  signals: [
    {
      id: 'sig_abc1234567890def0123ffff',
      kind: 'protected_window',
      severity: 'high',
      first_seen: '2026-04-18T10:00:00.000Z',
      last_seen: '2026-04-18T10:00:02.000Z',
      evidence: { bundle_id: 'com.test.app' },
      dedup_key: 'protected_window:com.test.app',
    },
  ],
  sig: 'zm9vYmFy',
};

describe('signalEnvelopeSchema', () => {
  it('accepts a well-formed envelope', () => {
    expect(validate(goodEnvelope)).toBe(true);
  });

  it('rejects unknown top-level properties', () => {
    const bad = { ...goodEnvelope, extra_field: 'nope' };
    expect(validate(bad)).toBe(false);
  });

  it('rejects a signal with an unknown kind', () => {
    const bad = {
      ...goodEnvelope,
      signals: [{ ...goodEnvelope.signals[0], kind: 'made_up_kind' }],
    };
    expect(validate(bad)).toBe(false);
  });

  it('rejects a signal with invalid severity', () => {
    const bad = {
      ...goodEnvelope,
      signals: [{ ...goodEnvelope.signals[0], severity: 'catastrophic' }],
    };
    expect(validate(bad)).toBe(false);
  });

  it('rejects a malformed session_id', () => {
    const bad = { ...goodEnvelope, session_id: 'not_a_session_id' };
    expect(validate(bad)).toBe(false);
  });

  it('accepts a heartbeat-kind signal', () => {
    const ok = {
      ...goodEnvelope,
      signals: [{ ...goodEnvelope.signals[0], kind: 'heartbeat' }],
    };
    expect(validate(ok)).toBe(true);
  });

  it('caps batch size at 200 signals', () => {
    const bigBatch = Array.from({ length: 201 }, (_, i) => ({
      ...goodEnvelope.signals[0],
      id: `sig_${i.toString().padStart(24, '0')}`,
      dedup_key: `k-${i}`,
    }));
    const bad = { ...goodEnvelope, signals: bigBatch };
    expect(validate(bad)).toBe(false);
  });
});
