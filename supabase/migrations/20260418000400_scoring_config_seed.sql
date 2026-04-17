-- Phase 1 — seed initial scoring config (version 1).
-- Weights from docs/detection-signals.md §6. Kept in a versioned row so we
-- can hot-swap without redeploying; Phase 6 adds HSM signing for this.

insert into public.scoring_configs (id, version, body, signature, activated_at)
values (
  public.make_id('scfg'),
  1,
  '{
    "weights": {
      "protected_window":           { "base": 80,  "allowlist_kill": true, "independent": true },
      "denylisted_bundle_present":  { "base": 100, "allowlist_kill": false, "independent": true },
      "audio_loopback_session":     { "base": 70,  "allowlist_kill": true, "independent": true },
      "custom_url_scheme":          { "base": 40,  "allowlist_kill": true, "independent": true },
      "archetype_overlay":          { "base": 60,  "allowlist_kill": true, "independent": true },
      "virtual_audio_device_active":{ "base": 20,  "allowlist_kill": true, "independent": true },
      "latency_bimodality":         { "base": 30,  "allowlist_kill": false, "independent": true },
      "stylometric_score_high":     { "base": 30,  "allowlist_kill": false, "independent": true },
      "probe_followup_failure":     { "base": 30,  "allowlist_kill": false, "independent": true },
      "eye_gaze_off_center":        { "base": 15,  "allowlist_kill": false, "independent": true },
      "helper_integrity_failure":   { "base": 100, "allowlist_kill": false, "independent": true },
      "heartbeat":                  { "base": 0,   "allowlist_kill": false, "independent": false },
      "session_end":                { "base": 0,   "allowlist_kill": false, "independent": false }
    }
  }'::jsonb,
  null,
  now()
);
