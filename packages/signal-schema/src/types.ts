/**
 * Signal types. Source of truth shared across helper (via codegen in Phase 2),
 * Edge Functions, and dashboard.
 *
 * See docs/technical.md §11 for evidence-field schemas per kind.
 */

export type SignalKind =
  | 'protected_window'
  | 'audio_loopback_session'
  | 'denylisted_bundle_present'
  | 'archetype_overlay'
  | 'custom_url_scheme'
  | 'virtual_audio_device_active'
  | 'helper_integrity_failure'
  | 'heartbeat'
  | 'session_end'
  // Server-side emitted
  | 'latency_bimodality'
  | 'stylometric_score_high'
  | 'candidate_declined_install'
  | 'helper_never_attached'
  | 'helper_heartbeat_timeout';

export type Severity = 'info' | 'low' | 'medium' | 'high';

export type Signal = {
  id: string;
  kind: SignalKind;
  severity: Severity;
  first_seen: string;
  last_seen: string;
  evidence: Record<string, unknown>;
  dedup_key: string;
};

export type SignalEnvelope = {
  session_id: string;
  agent_time: string;
  signals: Signal[];
  sig: string;
};
