# Manifest Worker

Signs approved allowlist/denylist manifests with HSM-held keys and publishes them to Supabase Storage in TUF-style.

**Status:** Phase 0 scaffold. Implementation in Phase 6.

## Why outside Supabase?

Supabase Edge Functions cannot safely hold HSM credentials. This worker runs on Fly.io with PKCS#11 client access to AWS CloudHSM (or equivalent) and pushes signed artifacts back into Supabase Storage.

## Dev

```bash
cd services/manifest-worker
deno task dev
```

## Docs

- Architecture: [../../docs/architecture.md](../../docs/architecture.md) ADR-007
- Manifest format: [../../docs/technical.md](../../docs/technical.md) §12
- Workflow: [../../docs/workflows.md](../../docs/workflows.md) §2.5
- Security: [../../docs/security.md](../../docs/security.md) §6
