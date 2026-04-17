"""Stylometric scoring service.

POST /v1/score
  body: {
    "session_id": "sess_...",
    "organization_id": "org_...",
    "transcript": "optional — skips ASR if present",
    "audio_url": "optional — if we're to download + ASR"
  }

Returns the per-answer score and, if flagged and configured, pushes a
stylometric_score_high signal back into Supabase via the
stylometric-score-callback Edge Function (to be added in tandem).

Runs on Fly.io GPU machines. Kept out of Supabase because Supabase Edge
Functions don't run Python.
"""

from __future__ import annotations

import logging
import os
from datetime import UTC, datetime
from typing import Literal
from uuid import uuid4

import httpx
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

from .classifier import THRESHOLD, score_text, should_flag

log = logging.getLogger("sentinel.stylometric")
logging.basicConfig(level=logging.INFO)

app = FastAPI(title="Sentinel Stylometric", version="0.0.1")


class ScoreRequest(BaseModel):
    session_id: str
    organization_id: str
    transcript: str | None = None
    audio_url: str | None = None


class ScoreResponse(BaseModel):
    probability: float
    confidence: float
    flagged: bool
    threshold: float
    signal_id: str | None = None


@app.get("/healthz")
def healthz() -> dict[str, Literal["ok"]]:
    return {"status": "ok"}


@app.post("/v1/score", response_model=ScoreResponse)
async def score(req: ScoreRequest) -> ScoreResponse:
    text = req.transcript
    if text is None and req.audio_url:
        # Heavy path: download audio, run ASR. Deferred until we have a real
        # audio URL flow; Phase 10's happy path expects the caller (an Edge
        # Function or a Whisper-bearing Fly machine) to supply transcript.
        raise HTTPException(status_code=501, detail="audio_url path not yet wired")
    if not text:
        raise HTTPException(status_code=400, detail="transcript or audio_url required")

    s = score_text(text)
    flagged = should_flag(s)

    signal_id: str | None = None
    if flagged:
        signal_id = await _emit_signal(req.session_id, req.organization_id, s.probability)

    return ScoreResponse(
        probability=s.probability,
        confidence=s.confidence,
        flagged=flagged,
        threshold=THRESHOLD,
        signal_id=signal_id,
    )


async def _emit_signal(session_id: str, organization_id: str, probability: float) -> str | None:
    """POST a stylometric_score_high signal back to the Edge Function.

    The callback path runs with the service role so it can insert directly
    into public.signals without a helper JWT. Auth is a shared secret
    (STYLOMETRIC_CALLBACK_TOKEN) — the Edge Function verifies it.
    """
    base = os.environ.get("SUPABASE_FUNCTIONS_URL")
    token = os.environ.get("STYLOMETRIC_CALLBACK_TOKEN")
    if not base or not token:
        log.warning("SUPABASE_FUNCTIONS_URL / STYLOMETRIC_CALLBACK_TOKEN unset — skipping emit")
        return None

    signal_id = f"sig_{uuid4().hex[:24]}"
    now = datetime.now(UTC).isoformat()
    payload = {
        "session_id": session_id,
        "organization_id": organization_id,
        "signal": {
            "id": signal_id,
            "kind": "stylometric_score_high",
            "severity": "medium",
            "first_seen": now,
            "last_seen": now,
            "evidence": {"probability": round(probability, 4), "threshold": THRESHOLD},
            "dedup_key": f"stylometric:{session_id}",
        },
    }

    async with httpx.AsyncClient(timeout=10.0) as client:
        res = await client.post(
            f"{base}/stylometric-score-callback",
            json=payload,
            headers={"Authorization": f"Bearer {token}"},
        )
        if res.is_success:
            return signal_id
        log.warning("callback failed: %s %s", res.status_code, res.text)
        return None
