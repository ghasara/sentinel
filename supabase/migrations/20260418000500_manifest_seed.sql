-- Phase 6 — seed initial manifest v1.
-- Enters as status='approved' so the manifest-worker publishes it on first
-- tick. Real allowlist entries come from the 2-reviewer approval workflow.

insert into public.manifests (id, version, body, status, proposed_at, rationale)
values (
  public.make_id('mf'),
  1,
  jsonb_build_object(
    'allowlist', jsonb_build_array(
      jsonb_build_object(
        'kind', 'protected_window',
        'match', jsonb_build_object('bundle_id', 'com.1password.1password'),
        'rationale', 'Password manager unlock window legitimately uses kCGWindowSharingStateNone.'
      ),
      jsonb_build_object(
        'kind', 'protected_window',
        'match', jsonb_build_object('bundle_id', 'com.apple.Safari'),
        'rationale', 'Private tabs opt out of capture; expected.'
      ),
      jsonb_build_object(
        'kind', 'protected_window',
        'match', jsonb_build_object('bundle_id', 'com.netflix.Netflix'),
        'rationale', 'DRM content; legitimate.'
      ),
      jsonb_build_object(
        'kind', 'protected_window',
        'match', jsonb_build_object('bundle_id', 'com.agilebits.1Password7'),
        'rationale', '1Password 7 legacy bundle id.'
      ),
      jsonb_build_object(
        'kind', 'protected_window',
        'match', jsonb_build_object('bundle_id', 'com.google.Chrome'),
        'rationale', 'Incognito window capture opt-out.'
      )
    ),
    'denylist', jsonb_build_array(
      jsonb_build_object(
        'kind', 'protected_window',
        'match', jsonb_build_object('bundle_id_prefix', 'com.electron.interviewAlly'),
        'rationale', 'Known covert interview-assistance tool.'
      ),
      jsonb_build_object(
        'kind', 'denylisted_bundle_present',
        'match', jsonb_build_object('bundle_id', 'com.sadshipping.cluely'),
        'rationale', 'Cluely — covert overlay.'
      ),
      jsonb_build_object(
        'kind', 'custom_url_scheme',
        'match', jsonb_build_object('scheme', 'interviewally'),
        'rationale', 'URL scheme of known covert overlay.'
      )
    )
  ),
  'approved',
  now(),
  'Seed manifest: initial allowlist for common legitimate capture-excluded apps + known covert-overlay denylist.'
);
