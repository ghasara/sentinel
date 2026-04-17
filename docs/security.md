# Security

Security documentation for Sentinel itself — threat model, controls, crypto, key management, compliance. Note this is about Sentinel-the-platform's security posture; for the _threat the platform detects_, see [`threat-analysis.md`](threat-analysis.md).

Stack context: Supabase-backed. Most data-layer security is enforced via Postgres RLS policies; see [`technical.md`](technical.md) §14. This doc covers the controls that wrap that.

---

## Table of contents

1. Threat model
2. Trust boundaries
3. Authentication
4. Authorization
5. Cryptography
6. Key management
7. Secrets management
8. Network security
9. Application security (OWASP)
10. Supply chain security
11. Helper-specific security
12. Privacy controls
13. Audit logging
14. Incident response
15. Compliance

---

## 1. Threat model

### 1.1 Assets

Ranked by sensitivity:

1. **Helper signing keys (code-signing)** — compromise lets an attacker publish a "trusted" helper that candidates install.
2. **Manifest signing keys (TUF root + targets)** — compromise lets an attacker replace the allowlist/denylist.
3. **Candidate PII** — email addresses, session metadata.
4. **Session signals** — evidence of what was running on candidates' machines.
5. **Stylometric model weights** — proprietary trained model.
6. **Customer SSO tokens + OAuth refresh tokens (calendar)** — lateral access to their systems.
7. **SDK tokens** — session-creation authority for customer organizations.
8. **Dashboard user sessions** — integrity reviewer capability.

### 1.2 Adversaries

| Adversary                    | Capability                | Primary goal                 |
| ---------------------------- | ------------------------- | ---------------------------- |
| Candidate under assessment   | User-mode on own machine  | Evade detection              |
| External attacker (internet) | Standard web attacks      | Steal keys / data / access   |
| Insider (Sentinel employee)  | Privileged backend access | Unauthorized data access     |
| Insider (customer admin)     | Customer-org privileges   | Exfiltrate cross-org data    |
| Supply chain attacker        | Compromise a dependency   | Ship malicious update        |
| Nation-state-ish             | Targeted, well-resourced  | Any of the above, determined |

### 1.3 Key threats and mitigations

| #   | Threat                                         | Mitigation                                                                                                                                   |
| --- | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| T1  | Compromised helper release ships to candidates | HSM-backed code signing; reproducible builds; SBOM published; transparency log (Rekor); forced minimum version on backend                    |
| T2  | Manifest poisoned to allowlist a cheating tool | TUF root+targets; 2-reviewer proposal workflow; root key offline in HSM                                                                      |
| T3  | Forged signals uploaded                        | Ed25519 session-bound signature; pubkey locked at attach                                                                                     |
| T4  | Replay of old signals                          | Agent-time bounds + clock-skew check + dedup_key uniqueness                                                                                  |
| T5  | SDK token leak                                 | Hash-stored; rotatable; per-integration scope; no long-lived production keys beyond necessary                                                |
| T6  | Dashboard session hijack                       | HttpOnly+Secure+SameSite cookies; CSRF token on state-changing POSTs; re-auth for sensitive actions                                          |
| T7  | Extension compromised via Chrome Web Store     | Narrow permissions; no detection logic in extension (signals flow helper→backend directly); tamper detection on extension updates            |
| T8  | Database exfiltration                          | Encryption at rest; IAM-scoped DB access; no service has read access to another service's rows beyond its API; audit trails on admin queries |
| T9  | Compromised dependency                         | Dependabot; cargo-audit; SBOM; pinned versions; build in locked-down CI                                                                      |
| T10 | Insider abuse of reviewer role                 | Audit log; 2-person workflows on manifest publish; separation of duties between customer-support and integrity-review tooling                |
| T11 | Cross-tenant data leakage                      | Row-level security enforced at app layer on every query; per-query org_id injection verified in code review                                  |
| T12 | Customer calendar token compromise             | Tokens encrypted at rest with KMS; short-lived in-memory only; scope minimized to calendar.readonly                                          |

## 2. Trust boundaries

```
  untrusted ←────────────→ untrusted but authenticated ←────→ trusted
  -----------------------------------------------------------------
  candidate browser          helper                         sentinel backend
  candidate machine          extension                      (our VPC, mTLS, IAM)
  public internet            interview platform frontend
                             interview platform backend     signed manifest
                             customer webhook endpoint       HSM
                             customer calendar provider
```

Rules crossed between boundaries:

- Nothing from untrusted is trusted without signature verification.
- Nothing from "untrusted but authenticated" is auto-privileged: scopes apply.
- Communication across boundaries is always TLS 1.2+.
- HSM access requires multi-party authentication.

## 3. Authentication

### 3.1 Dashboard (humans)

- Supabase Auth (Gotrue) with external OIDC providers: Google, Microsoft, Okta, generic OIDC.
- MFA enforced for admin role (P1).
- JWT stored in HttpOnly + Secure + SameSite=Lax cookie, managed by `@supabase/ssr`. Access token 1h; refresh token 7d with rotation.
- Sign-out revokes refresh token.
- Email sign-in (magic link) as fallback.

### 3.2 SDK (customer backends)

- Bearer token. Format: `sk_live_<26-char base32>`. Generated by our HSM's PRNG.
- Stored SHA-256 hashed.
- Rotatable per-integration without downtime (two active tokens permitted during rotation).

### 3.3 Candidate session (JWT)

- RS256-signed.
- Short-lived (interview window + 10 min grace).
- Bound to `org_id` + `session_id` + helper public key.
- Revocable server-side (JWT `jti` check against a revocation list on every request; list TTL=max_token_lifetime).

### 3.4 Helper signals

- Each upload signed with the helper's ephemeral ed25519 key whose pubkey was registered at attach.
- Server rejects signatures not matching the registered pubkey for the session.

### 3.5 Webhook receivers (customer)

- Outbound HMAC-SHA256 signature (`X-Sentinel-Signature-v1` header).
- Signing secret per webhook, revealed once at creation.
- Receivers validate signature + timestamp (reject > 5 min old).

## 4. Authorization

### 4.1 Roles (dashboard)

| Role        | Can                                                      | Cannot                                                          |
| ----------- | -------------------------------------------------------- | --------------------------------------------------------------- |
| admin       | Everything within their org                              | Cross-org access                                                |
| reviewer    | Read sessions, resolve appeals, propose manifest changes | Team management, billing                                        |
| interviewer | Read their own sessions, read summary reports            | Full session evidence access (configurable); appeals management |

### 4.2 Scopes (machine tokens)

JWT `scope` claim restricts endpoints:

- `signals:upload` — POST /v1/signals
- `manifest:read` — GET /v1/manifest/\*
- `heartbeat` — POST /v1/heartbeat
- `session:create` — POST /v1/sessions (SDK only)
- `session:manage` — DELETE /v1/sessions/:id (SDK only)

### 4.3 Cross-tenant protection (RLS as primary)

Primary mechanism: **Postgres Row-Level Security** policies on every tenant table. The authenticated user's JWT carries `app_metadata.organization_id` (populated server-side; immutable client-side). RLS policies read this claim and filter rows.

See [`technical.md`](technical.md) §14 for policy examples.

Defense in depth:

- Supabase service role (bypass RLS) is used only in audited paths: calendar sync, manifest worker, stylometric callback. Each service role usage is logged.
- Dashboard uses only the user's JWT; never service role.
- CI test: RLS policy test suite runs multiple JWT identities against the DB and asserts correct visibility (including negative tests — user A cannot see user B's org's rows).

## 5. Cryptography

### 5.1 Algorithms

| Purpose                                 | Algorithm                                               |
| --------------------------------------- | ------------------------------------------------------- |
| TLS                                     | TLS 1.3 preferred; 1.2 minimum; strict ciphersuite list |
| Signal upload signing                   | Ed25519                                                 |
| JWT (candidate session)                 | RS256 (RSA-SHA256), 2048-bit minimum                    |
| Webhook signing                         | HMAC-SHA256                                             |
| Manifest signing                        | Ed25519 (TUF)                                           |
| Code signing                            | Platform-native (Apple Developer ID, Authenticode)      |
| Data at rest (object storage)           | AES-256-GCM via AWS KMS                                 |
| Data at rest (Postgres)                 | AWS RDS encryption (AES-256)                            |
| OAuth refresh tokens                    | AES-256-GCM with app-layer KMS-wrapped DEKs             |
| Password hashing (if any fallback auth) | Argon2id                                                |

No custom crypto. No bespoke cipher combinations. Use libsodium / BoringSSL / platform TLS.

### 5.2 Randomness

- HSM PRNG for token material and ephemeral keys on the server side.
- Platform CSPRNG (`getrandom`, `SystemRandom`) on the helper.

## 6. Key management

### 6.1 Key hierarchy

```
Root CA (AWS KMS root)
  ├── TUF manifest root key pair        (HSM, offline, quorum of N)
  │     └── TUF targets signing key     (HSM, online, rotated quarterly)
  ├── Helper code-signing keys
  │     ├── macOS Developer ID          (Apple notarization, HSM-backed)
  │     └── Windows Authenticode        (EV cert, HSM-backed)
  ├── JWT signing key (RS256)           (KMS, rotated every 90 days)
  ├── Webhook signing secret (per-webhook) (KMS-wrapped DEK per webhook)
  ├── OAuth refresh token DEKs          (per-integration, KMS-wrapped)
  └── Postgres TDE key                  (managed by Aurora)
```

### 6.2 Root key ceremony

TUF root key and helper code-signing keys are generated in a multi-party ceremony:

- N-of-M quorum for signing.
- Air-gapped HSM during ceremony.
- Signed attestation of ceremony retained.

### 6.3 Rotation

| Key                             | Rotation cadence            | Method                                               |
| ------------------------------- | --------------------------- | ---------------------------------------------------- |
| TUF targets key                 | Quarterly                   | Signed delegation from root                          |
| TUF root key                    | Annually (or on compromise) | Quorum ceremony                                      |
| Code-signing keys               | 3 years (EV certs)          | HSM rotation                                         |
| JWT signing key                 | 90 days                     | Publish new JWKS entry; old key valid during overlap |
| SDK tokens                      | Customer-initiated          | Two tokens valid during transition                   |
| OAuth refresh tokens (customer) | On customer action          | —                                                    |

### 6.4 Compromise response

- Helper code-signing key: revoke via transparency log; force minimum helper version at backend; publish revocation manifest; customer communication within 24h.
- TUF root key: full re-issuance; all helpers must update to new root via out-of-band-verified channel.
- JWT signing key: immediate rotation; old key's JKU entry removed; active JWTs forcibly expired via revocation list.

## 7. Secrets management

- AWS Secrets Manager for service secrets.
- IAM per-service scoping: each service's IAM role can read only its own secrets.
- No plaintext secrets in env vars in production; only encrypted via AWS SDK at startup.
- No secrets in Git. Repo has a pre-commit hook running `gitleaks`.
- Developer laptops: secrets pulled via SSO; never stored locally in plaintext.

## 8. Network security

### 8.1 Perimeter

- All public endpoints behind API gateway with WAF (AWS WAF ruleset + custom rules).
- TLS termination at gateway.
- Rate limiting at gateway (per §13 of [`technical.md`](technical.md)).
- DDoS mitigation via CloudFront + AWS Shield.

### 8.2 Internal

- Service-to-service communication: mTLS within Kubernetes cluster (via service mesh or cert-manager).
- Postgres and NATS: private subnets only; no public IP.
- IAM-authenticated connections to AWS services (RDS, S3, KMS).

### 8.3 Egress

- Egress filtering: services have IAM policies restricting outbound AWS API access to needed services.
- Outbound HTTP: services with webhook delivery egress through NAT with logging.

## 9. Application security (OWASP)

### 9.1 Input validation

- All API inputs validated against JSON Schema.
- SQL injection: parameterized queries only; ORMs with parameterization.
- Command injection: never shell out with user input; if unavoidable, allowlist args.

### 9.2 Output encoding

- JSON responses: standard encoders.
- Dashboard rendering: React's default escaping; evidence JSON is rendered through a schema-aware safe renderer that never uses `dangerouslySetInnerHTML`.

### 9.3 CSRF

- Cookies + CSRF tokens on state-changing POST/PUT/DELETE from browser.
- Machine-token endpoints (bearer tokens) are CSRF-immune by design.

### 9.4 CORS

- Dashboard origin explicitly allowed.
- Candidate install page origin explicitly allowed.
- All others blocked.

### 9.5 Clickjacking

- `X-Frame-Options: DENY` on dashboard.
- `Content-Security-Policy: frame-ancestors 'none'`.

### 9.6 CSP

Strict Content-Security-Policy on dashboard:

```
default-src 'self';
script-src 'self' 'sha256-...' ;   # no 'unsafe-inline', no 'unsafe-eval'
style-src 'self' 'sha256-...' ;
connect-src 'self' https://api.sentinel.example wss://api.sentinel.example;
img-src 'self' data:;
font-src 'self';
object-src 'none';
base-uri 'self';
form-action 'self';
```

### 9.7 Subresource integrity

- Every external asset (if any; we prefer none) carries SRI hash.

### 9.8 HTTP headers

- `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(), geolocation=()`
- `X-Content-Type-Options: nosniff`

## 10. Supply chain security

### 10.1 Dependencies

- TypeScript: `pnpm` with strict lockfile; `npm audit` + Dependabot.
- Rust: `cargo-audit` + Dependabot; `cargo-deny` for license + advisory enforcement.
- Go: `govulncheck` in CI; Dependabot for module updates.
- Python: `pip-audit` + Dependabot.

### 10.2 Build

- CI: GitHub Actions with protected branches.
- Self-hosted runner on AWS Nitro for signing steps; ephemeral; no persistent storage.
- Build provenance via SLSA (level 3 target): attestation bundle per release.

### 10.3 Distribution

- Helper: signed + notarized + transparency-logged (Rekor).
- Extension: signed by the browser store; we pin the published `ext-id`.
- Backend containers: signed with cosign; Kubernetes admission controller verifies signatures.

### 10.4 Reproducible builds

- Rust helper: reproducible with `cargo-bootstrap` + pinned toolchain. CI publishes a SHA256 of the binary alongside source; third parties can verify.
- A candidate who distrusts the binary can rebuild from source and compare hashes.

### 10.5 SBOM

- SBOM (CycloneDX JSON) published per release.

## 11. Helper-specific security

The helper runs on candidate machines. Its security posture is audited independently.

### 11.1 Minimal capabilities

- No screen-content-reading APIs (enforced by CI symbol check).
- No keylogging APIs.
- No file-content-reading APIs beyond own manifest cache.
- No kernel driver.
- No privilege elevation after install.

### 11.2 Network

- Only talks to Sentinel API endpoints (pinned at build time).
- No callbacks to third parties.
- Certificate pinning to Sentinel's CA chain.

### 11.3 Disk

- Writes only to `<userdata>/Sentinel/` (encrypted queue, cached manifest, logs).
- Logs exclude PII.
- Logs rotate at 10 MB and retain only the most recent 10 MB total.

### 11.4 Lifecycle

- On-demand launch; exits on session end or extension disconnect.
- No background service that outlives sessions.

### 11.5 Updates

- Never silent. User is prompted via extension / tray.
- Old helper versions forcibly rejected at backend if they fall below the floor — but users are notified first.

## 12. Privacy controls

### 12.1 Data minimization

- Helper emits only enumerated evidence fields. Schema-enforced at upload.
- Candidate emails stored with hashing after 90 days; raw email retained only during the active window.
- No IP-address logging in business logs (only in audit log with clear purpose).

### 12.2 Candidate transparency

- Full plain-language disclosure at install time.
- Post-session report downloadable as JSON.
- Appeal mechanism for every signal.

### 12.3 Right to erasure (GDPR)

- Candidate can request deletion. Procedure:
  - Redact PII in `sessions` and related tables (tombstone with hash of email).
  - Signals retained in anonymized form (no ties to candidate identity).
  - Manifests unaffected (no PII).

### 12.4 Data residency

- EU customers on `eu.api.sentinel.example`; data never leaves EU.
- US customers default to US region.

### 12.5 Data subject access (DSAR)

- Candidate can request their data export; returned as signed JSON.
- Admin can request customer-level export; customer gets all their sessions + signals.

## 13. Audit logging

- Append-only `audit_log` table.
- Hourly snapshot signed by a dedicated audit-sign key; snapshots written to object storage with immutability enabled.
- Logged actions (non-exhaustive):
  - Dashboard user sign-in / sign-out.
  - SDK token creation, rotation, revocation.
  - Session state changes.
  - Reviewer decisions.
  - Manifest proposals, approvals, publishes.
  - Admin role changes.
  - Data export requests.
  - DSAR / deletion fulfillments.

## 14. Incident response

### 14.1 Classification

- **P0** — customer impact, active exploitation, data breach.
- **P1** — compromise without confirmed exploitation.
- **P2** — vulnerability report, no evidence of exploitation.

### 14.2 Response SLAs

| Severity | Acknowledge | Mitigate | Resolve |
| -------- | ----------- | -------- | ------- |
| P0       | 15 min      | 1 h      | 24 h    |
| P1       | 1 h         | 4 h      | 72 h    |
| P2       | 24 h        | 7 days   | 30 days |

### 14.3 Playbooks

Playbooks for: helper key compromise, manifest key compromise, JWT key compromise, customer calendar token compromise, SDK token leak, dashboard session hijack, DB exfiltration, NATS compromise.

Each playbook has: detection signals, containment steps, customer notification template, post-mortem template.

### 14.4 Disclosure policy

- Customer-impacting: notified within 72h (GDPR compliance).
- Public: blog post + security advisory at https://sentinel.example/security/advisories/.
- CVE assigned if vulnerability in a published component.

## 15. Compliance

### 15.1 Target certifications

| Framework     | Target            | Timeline |
| ------------- | ----------------- | -------- |
| SOC 2 Type I  | Year 1            | Month 9  |
| SOC 2 Type II | Year 2            | Month 21 |
| GDPR          | Launch            | At GA    |
| CCPA          | Launch            | At GA    |
| HIPAA         | No (out of scope) | —        |
| ISO 27001     | Year 3            | Month 30 |

### 15.2 DPIA

Data Protection Impact Assessment per [`workflows.md`](workflows.md) §5.x.

### 15.3 Subprocessor list

Maintained at `https://sentinel.example/legal/subprocessors`. Customers notified of changes 30 days in advance.

### 15.4 Audit log retention

- Security audit log: 2 years minimum.
- Financial audit: 7 years.

### 15.5 Bug bounty

- Scoped bug bounty program from month 12.
- HackerOne or Intigriti.
- Payout schedule aligned with severity.
- Helper and dashboard in scope; internal ops tools out of scope.
