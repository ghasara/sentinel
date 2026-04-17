"""Stylometric scoring service.

Phase 10 target. See docs/development-plan.md Phase 10.

Responsibilities (when implemented):
    - Accept audio blobs via POST.
    - ASR (Whisper).
    - Feature extraction (structure density, hedge rate, opener prob).
    - Classifier (logistic regression on features).
    - Emit stylometric_score_high signals back to Supabase via the
      stylometric-score-callback Edge Function.

Runs on Fly.io GPU machines. Kept out of Supabase because Supabase Edge
Functions don't run Python.
"""

from fastapi import FastAPI

app = FastAPI(title="Sentinel Stylometric", version="0.0.1")


@app.get("/healthz")
def healthz() -> dict[str, str]:
    return {"status": "scaffold"}


@app.post("/v1/score")
def score_stub() -> dict[str, str]:
    """Phase 10 will implement. See docs/detection-signals.md §5.2."""
    return {"status": "not_implemented"}
