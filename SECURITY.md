# Security

## Reporting

Report security issues to **security@sentinel.example** (PGP key at
<https://sentinel.example/.well-known/security.txt>).

We acknowledge within 1 business day and commit to:

- Initial assessment within 3 business days.
- A fix or explicit mitigation timeline within 14 business days.
- Coordinated disclosure at your chosen date, within reason.

Please do not file security issues on the public issue tracker.

## Scope

**In scope:** the Sentinel helper, Edge Functions, dashboard, marketing
site, manifest worker, stylometric service, and any infrastructure we
operate at `*.sentinel.example`.

**Out of scope:** third-party services we integrate with (Supabase,
Vercel, Fly.io, Google, Microsoft, Resend, Stripe) — report those to the
respective vendor.

## What the helper can do

The helper is the highest-risk component because it runs on untrusted
endpoints. Its design constraints are enforced at the code level:

- **No screen-content APIs.** `scripts/check-forbidden-symbols.sh` greps
  the compiled binary for `CGWindowListCreateImage`, `BitBlt`,
  `PrintWindow`, `AXObserver*`, `CGEventTap*`, and fails CI on match.
- **No keystroke logging.** Same CI check.
- **No persistent telemetry.** The helper runs only when attached to a
  server-signed session JWT. Every outbound request is part of the
  signal pipeline.
- **Ed25519-signed uploads.** Replay and injection attempts are rejected
  by the server (see `supabase/functions/_shared/signature.ts`).

## Reproducible builds

Helper releases are built from a pinned Rust toolchain
(`apps/helper/rust-toolchain.toml`) and a committed `Cargo.lock`. Two
independent builders should produce the same SHA-256; if they don't, that
is itself a security issue worth reporting.

## Data handling

- No candidate-side data is stored beyond the session retention window
  (signals 90 days; sessions 2 years aggregate, PII redacted at 90d).
- Audit log is append-only and signed.
- EU data residency available via a separate `prod-eu` Supabase project.

## Bug bounty

We plan to run a bug bounty program starting month 12. Until then, good
reports are rewarded with swag + public thanks on the security page.
