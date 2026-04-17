# Deployment Guide

How Sentinel is built, released, deployed, and operated. Pairs with [`security.md`](security.md) (controls) and [`architecture.md`](architecture.md) (what runs where).

---

## Table of contents

1. Environments
2. Infrastructure (AWS)
3. Kubernetes topology
4. CI/CD pipelines
5. Helper release pipeline
6. Extension release pipeline
7. Backend service release pipeline
8. Configuration and secrets
9. Database operations
10. Observability and monitoring
11. Backups and disaster recovery
12. Runbooks
13. On-call

---

## 1. Environments

| Environment | Purpose                    | URL                        | Data      |
| ----------- | -------------------------- | -------------------------- | --------- |
| `dev`       | Local development          | `localhost`                | Ephemeral |
| `ci`        | Continuous integration     | `-`                        | Ephemeral |
| `staging`   | Pre-production integration | `staging.sentinel.example` | Synthetic |
| `prod-us`   | Production US              | `api.sentinel.example`     | Real      |
| `prod-eu`   | Production EU              | `eu.api.sentinel.example`  | Real      |

`prod-eu` is region-isolated: data never crosses region boundary.

## 2. Infrastructure

**The stack is Supabase-first.** Custom services run on Vercel (web) and Fly.io (Deno + Python).

- **Supabase (hosted)**: Postgres, Auth, Realtime, Storage, Edge Functions (Deno). One project per environment: `sentinel-dev` (local), `sentinel-staging`, `sentinel-prod-us`, `sentinel-prod-eu`.
- **Vercel**: marketing + dashboard (Next.js). Preview deploys per PR. Edge Network for CDN.
- **Fly.io**: manifest worker (Deno), stylometric service (Python + GPU). Multi-region for prod.
- **AWS CloudHSM**: signing keys for helper code-signing and TUF manifest signatures. Accessed only by the manifest worker and the release pipeline.
- **Sigstore / Rekor**: transparency log for helper releases.
- **Apple Developer / Authenticode CA**: code-signing certs, in the HSM.

IaC footprint is minimal:

- Supabase — managed via the Supabase CLI + `supabase/config.toml`; per-environment settings via Supabase dashboard + env vars.
- Vercel — `vercel.json` per app; deploys via GitHub integration.
- Fly.io — `fly.toml` per service; deploys via `flyctl`.
- CloudHSM + sigstore — Terraform under `infra/terraform/`, mostly IAM and network policy.

### 2.1 Per-environment plan sizing (starting points)

| Resource               | staging                    | prod-us                                              | prod-eu                                    |
| ---------------------- | -------------------------- | ---------------------------------------------------- | ------------------------------------------ |
| Supabase tier          | Free                       | Pro ($25/mo) → Team as we scale                      | Team                                       |
| Supabase DB compute    | Small                      | Medium → Large                                       | Medium                                     |
| Vercel plan            | Hobby                      | Pro                                                  | Pro                                        |
| Fly.io manifest worker | shared-cpu-1x, 256 MB      | shared-cpu-1x ×2 regions, 512 MB                     | shared-cpu-1x, 512 MB                      |
| Fly.io stylometric     | 0                          | shared-cpu-4x ×2 GPU, 16 GB (scale-to-zero off-peak) | shared-cpu-2x ×1 GPU                       |
| CloudHSM               | 1 HSM (shared across envs) | 3 HSMs HA                                            | Shared with prod-us (cross-region signing) |

Scale up per [`architecture.md`](architecture.md) §8 as sessions/month grows.

### 2.2 Traffic topology

```
            ┌─ Candidate machine ─┐      ┌─ Interviewer browser ─┐
            │                     │      │                       │
            │   Helper (Rust)     │      │   Dashboard / SPA     │
            └──────────┬──────────┘      └───────────┬───────────┘
                       │                              │
                       │  HTTPS (JWT +                │ HTTPS + Supabase
                       │   ed25519-signed body)       │ client (RLS)
                       ▼                              ▼
             ┌─────────────────────────────────────────────────┐
             │                   Supabase                      │
             │                                                 │
             │  Edge Functions │ Auth │ Postgres │ Realtime │  │
             │                   │ Storage │                   │
             └─────────┬────────────────────┬──────────────────┘
                       │                    │
                       │ reads              │ scheduled pulls
                       ▼                    │
           ┌─────────────────────┐          │
           │ Manifest worker     │          │
           │ (Fly.io + HSM)      │──────────┘
           └─────────────────────┘
                       ▲
                       │ HSM PKCS#11
                       │
           ┌─────────────────────┐
           │ AWS CloudHSM        │
           └─────────────────────┘

           ┌─────────────────────┐
           │ Stylometric service │
           │ (Fly.io GPU)        │
           └─────────────────────┘
```

## 3. Deploy targets

### 3.1 Supabase

Managed. Environments as separate projects. Schema/Edge-Function deploys via `supabase db push` and `supabase functions deploy`. No Kubernetes involved.

### 3.2 Vercel (marketing + dashboard)

- Production: `sentinel.example` (marketing), `app.sentinel.example` (dashboard).
- Preview: auto-generated on every PR.
- Deploys: GitHub integration auto-builds on push to `main`. Manual approval gate on production.

### 3.3 Fly.io (manifest worker + stylometric)

- One Fly app per service.
- `fly.toml` in each service dir.
- Multi-region for prod: `iad` + `fra` (US + EU).
- Deploy: `flyctl deploy` from CI.

### 3.4 Scaling

- Supabase auto-scales within plan limits. Above plan: switch tier via dashboard or call Support.
- Vercel auto-scales. No config.
- Fly.io: `fly scale count` on manifest worker; `fly autoscale` on stylometric (scale-to-zero off-peak).

## 4. CI/CD pipelines

GitHub Actions. Pipeline per component:

### 4.1 Standard stages

Every pipeline:

1. Lint + format check.
2. Type check.
3. Unit tests.
4. Integration tests (containerized deps).
5. SBOM generation.
6. Security scan (SAST, dependency audit).
7. Build artifact.
8. (optional) Smoke test against staging.
9. Publish signed artifact.

### 4.2 Branch protection

- `main`: protected; required reviews from CODEOWNERS; required CI green; no force push.
- Release branches: `release/YYYY-MM-*` cut from `main`; same protection.

### 4.3 Deploy on merge

- Backend services: auto-deploy to staging on merge.
- Prod deploy requires manual approval from on-call.
- Helper releases never auto-deploy to prod; they go through the helper release pipeline (§5).

## 5. Helper release pipeline

The helper is candidate-installed; tampering has severe consequences. The release process is deliberate and multi-step.

### 5.1 Release cadence

- Regular: monthly.
- Security: as-needed.

### 5.2 Pipeline

```
1. Tag release candidate on main.
2. Self-hosted CI runner (Nitro Enclave) pulls tag.
3. Reproducible build with pinned toolchain.
4. Output: signed .pkg (macOS), .msi (Windows), .AppImage (Linux), .deb (Linux).
5. Runner requests HSM signing via break-glass approval (2 people).
6. HSM-signed artifacts uploaded to S3 at:
     s3://sentinel-releases/helper/<version>/<os>/<file>
7. SBOM + build provenance attestation (SLSA Level 3) uploaded.
8. Transparency log entry written (Rekor).
9. Release notes published at sentinel.example/helper/changelog.
10. Backend helper_version floor updated to require this version (optional,
    only if security fix).
11. Extension / install page updated to point to new version.
```

### 5.3 Reproducible build verification

Any third party can verify by:

1. Checking out the repo at the release tag.
2. Running `make helper-reproducible`.
3. Comparing the SHA256 of their binary to the one in the Rekor transparency log.

If they differ, that's a security incident.

## 6. Extension release pipeline

### 6.1 Cadence

- Monthly, or as-needed for critical fixes.

### 6.2 Pipeline

```
1. CI builds extension bundle.
2. Upload to Chrome Web Store dev dashboard.
3. Request review (Chrome Web Store review: ~1-5 days).
4. Once approved, Chrome Web Store auto-updates users.
5. Firefox Add-ons: separate submission, same pattern.
6. Edge Add-ons: separate submission.
```

### 6.3 Store listing requirements

- Narrow permissions.
- Clear privacy policy link.
- Plain-language description.
- Screenshots of disclosure modal.

## 7. Backend release pipelines

### 7.1 Edge Functions

```
1. PR merged to main.
2. CI runs supabase-migrations dry-run + Deno lint/test.
3. On main push, auto-deploy to staging:
     supabase functions deploy --project-ref sentinel-staging
     supabase db push --project-ref sentinel-staging
4. Smoke tests against staging.
5. Manual approval required for prod.
6. Deploy to prod-us, then prod-eu after soak.
```

### 7.2 Dashboard + marketing

Vercel GitHub integration handles this automatically:

- PR → preview URL.
- Merge to main → staging.
- Manual promote to production from the Vercel dashboard (or via `vercel promote` CLI).

### 7.3 Custom services (manifest worker, stylometric)

```
flyctl deploy --config services/manifest-worker/fly.toml
flyctl deploy --config services/stylometric/fly.toml
```

Automated in CI on main push for staging; manual approval for prod.

### 7.4 Rollback

- Supabase Edge Functions: redeploy previous Git tag.
- DB migrations: forward-compatible only; rollbacks never revert schema.
- Vercel: one-click rollback to previous deployment.
- Fly.io: `flyctl releases list` → `flyctl rollback <id>`.

## 8. Configuration and secrets

### 8.1 Sources

- Non-secret config: ConfigMaps in Kubernetes, committed as Helm values.
- Secrets: AWS Secrets Manager, pulled at pod startup via External Secrets operator.
- Scoring weights, manifest (signed): pulled from object storage by services at runtime; hot-reloadable.

### 8.2 Per-service secrets

- `signal-svc`: DB connection string, NATS credentials, JWT verification public key.
- `session-svc`: DB, NATS, JWT signing private key (via KMS; never in-memory raw), OAuth client credentials for calendar providers.
- `scoring-svc`: DB, NATS.
- `manifest-svc`: HSM credentials (PKCS#11 pin), S3 write.
- `stylometric-svc`: model weights location (S3), HuggingFace token for base models (if needed).

### 8.3 Rotation

Rotation automated per key type — see [`security.md`](security.md) §6.3.

## 9. Database operations

### 9.1 Migrations

- Tool: `golang-migrate` for Go services.
- One migration per PR; reviewed carefully.
- Forward-compatible: every migration must be deployable while the previous service version is still running (zero-downtime).
- Destructive changes: two-step (add new, migrate data, ship code using new, drop old in later release).

### 9.2 Indexes

All index additions go through review. `CREATE INDEX CONCURRENTLY` in prod.

### 9.3 Partitioning

- `signals` table partitioned by hash of `session_id` into 16 partitions.
- Partition maintenance: monthly job to drop partitions older than retention.

### 9.4 Connection pooling

- pgBouncer in front of Aurora.
- Per-service connection limits.
- Max pool size sized to stay under Aurora's max connections budget.

### 9.5 Read replicas

- Dashboard reads → read replicas.
- Writes + strong-read operations → writer.
- Replica lag monitored; alerts at > 5s.

## 10. Observability and monitoring

### 10.1 Metrics

Prometheus with long-term storage in Amazon Managed Prometheus (or Thanos).

Key dashboards:

- **API health** — latency, error rates per endpoint.
- **Signal pipeline** — ingest rate, processing lag.
- **Sessions** — active count, tier distribution.
- **Manifest** — fetch rate, version distribution across fleet.
- **Helpers** — version distribution, heartbeat miss rate.
- **Business** — usage per org, score distributions.

### 10.2 Logging

Loki. Retention: 14 days hot, 90 days cold.

### 10.3 Tracing

OpenTelemetry Collector → Jaeger / Tempo.

### 10.4 Alerting

PagerDuty. Key alerts:

- Signal ingest p99 > 400ms for 5m
- Signal ingest error rate > 1% for 2m
- Aurora writer down
- NATS unreachable
- Helper heartbeat-timeout rate > 5% fleet-wide for 10m
- Manifest publish failure
- Cert expiry < 14 days

Alerts have clear runbook links.

## 11. Backups and disaster recovery

### 11.1 Backup

- Aurora: automated backups, 35-day retention, point-in-time recovery.
- NATS: JetStream persistent streams with replication factor 3.
- S3: versioning enabled; replication to secondary region for critical buckets (releases, manifests, audit snapshots).
- Manifests: every published version retained forever (regulatory-style, signed).

### 11.2 RPO / RTO targets

| Scope              | RPO   | RTO   |
| ------------------ | ----- | ----- |
| Sessions / signals | 5 min | 1 h   |
| Manifests          | 0     | 5 min |
| Audit log          | 5 min | 1 h   |

### 11.3 DR plan

Multi-region (prod-us ↔ prod-eu) is **not** automatic failover for data; each region is a jurisdictional boundary.

Within a region, AZ failure is handled automatically by:

- Aurora multi-AZ failover.
- EKS node groups across 3 AZs.
- NATS across 3 AZs.
- CloudFront (global by default).

Region failure is a business-continuity event; handled manually with a communication plan to customers.

## 12. Runbooks

Stored under `docs/runbooks/`. Examples of playbooks:

- `helper-key-rotation.md` — TUF targets key quarterly rotation.
- `helper-key-compromise.md` — response to suspected code-signing key compromise.
- `aurora-failover.md` — manual failover procedure.
- `manifest-emergency-rollback.md` — revert a published manifest.
- `signal-ingest-saturation.md` — scaling response to ingest overload.
- `customer-data-deletion.md` — GDPR deletion request fulfillment.
- `subprocess-incident.md` — response to downstream SaaS provider incident.

Every alert in §10.4 has a corresponding runbook.

## 13. On-call

- Two rotations: "product" (application, integrations) and "security" (incident response, key management).
- 24/7 × 365.
- Weekly shift rotation.
- Incident commander training for senior on-call staff.
- Post-incident review required for every P0 and P1; blameless format.

### 13.1 Escalation

```
First responder (on-call)
  │
  │ if not ack in 15 min → secondary on-call
  │ if P0 and not mitigated in 1h → engineering lead + CTO
  │ if customer impact → customer success lead
  │ if data breach → security lead + legal + CEO
  ▼
```

### 13.2 Communication

- Internal: dedicated Slack channel per incident.
- Customer: email template per severity, status page update.
- Public: blog post for major incidents within 7 days.
