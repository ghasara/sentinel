# Stylometric Service

Post-session per-answer stylometric scoring. Python + FastAPI + PyTorch.

**Status:** Phase 0 scaffold. Implementation in Phase 10.

## Why outside Supabase?

Python + PyTorch ecosystem. Supabase Edge Functions don't run Python.

## Dev

```bash
cd services/stylometric
python -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
uvicorn app.main:app --reload
```

## Deploy

Fly.io with GPU machines for inference.

## Docs

- Signals: [../../docs/detection-signals.md](../../docs/detection-signals.md) §5.2
- Development plan: [../../docs/development-plan.md](../../docs/development-plan.md) Phase 10
