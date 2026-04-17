"""ASR wrapper. Uses openai-whisper locally if the model is available;
otherwise returns the input transcript as a passthrough for test harnesses.

Phase 10 scope: the happy-path audio file → transcript pipeline. Diarization,
per-answer segmentation, and speaker separation are all deferred to the
tuning phase that uses a labeled corpus.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Transcript:
    """Minimum shape the classifier needs.

    `segments` lets us score per-answer rather than per-session; in Phase 10
    we treat the whole transcript as one answer until upstream segmentation
    lands.
    """

    text: str
    segments: list[str]


def transcribe(audio_path: Path, model_name: str = "base") -> Transcript:
    """Transcribe an audio file at `audio_path`.

    Tries openai-whisper; if the import or model load fails (e.g. CI or a
    pure test harness), raises an informative RuntimeError. Callers that
    want a pre-transcribed transcript can bypass this function entirely.
    """
    try:
        import whisper  # type: ignore[import-untyped]
    except ImportError as e:  # pragma: no cover
        raise RuntimeError(
            "openai-whisper is not installed. Run `pip install -e '.[dev]'` inside "
            "services/stylometric/ or provide a pre-transcribed transcript."
        ) from e

    model = whisper.load_model(model_name)
    result = model.transcribe(str(audio_path))
    text = str(result.get("text", "")).strip()

    raw_segments = result.get("segments") or []
    segments = [str(s.get("text", "")).strip() for s in raw_segments if s.get("text")]
    if not segments:
        segments = [text]

    return Transcript(text=text, segments=segments)
