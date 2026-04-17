# Supabase

Everything Supabase-related for Sentinel. Schema, RLS, Edge Functions, seed.

## Local development

```bash
# From repo root:
supabase start            # Boots local Postgres, Auth, Storage, Edge runtime.
supabase db reset         # Applies all migrations + seeds.
supabase functions serve  # Serves Edge Functions locally (for Deno `Deno.serve`).
supabase stop
```

After `supabase start`:

| Service          | URL                                                   |
| ---------------- | ----------------------------------------------------- |
| API              | http://127.0.0.1:54321                                |
| Studio           | http://127.0.0.1:54323                                |
| Inbucket (email) | http://127.0.0.1:54324                                |
| DB               | postgres://postgres:postgres@127.0.0.1:54322/postgres |

## Structure

```
supabase/
├── config.toml            # Supabase CLI config
├── migrations/            # SQL migrations (timestamp-prefixed)
├── functions/             # Edge Functions (Deno)
│   ├── _shared/           # Shared utilities
│   ├── session-create/
│   ├── session-attach/
│   ├── signals-ingest/
│   ├── heartbeat/
│   ├── manifest-serve/
│   └── calendar-sync/
└── seed.sql               # Dev seed data
```

## Migration workflow

```bash
supabase migration new <name>
# writes to migrations/<timestamp>_<name>.sql
# edit, then:
supabase db reset         # applies all migrations from scratch
```

Forward-compatible only: never a destructive change without a two-step release. See `docs/deployment.md` §9.

## Environments

| Env     | Project                                         |
| ------- | ----------------------------------------------- |
| dev     | local via `supabase start`                      |
| staging | `sentinel-staging` (hosted Supabase)            |
| prod-us | `sentinel-prod-us` (hosted Supabase)            |
| prod-eu | `sentinel-prod-eu` (hosted Supabase, EU region) |

## Docs

- Schema: [../docs/technical.md §13](../docs/technical.md)
- RLS: [../docs/technical.md §14](../docs/technical.md)
- Triggers: [../docs/technical.md §15](../docs/technical.md)
- Security: [../docs/security.md](../docs/security.md)
