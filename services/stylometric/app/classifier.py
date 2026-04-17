"""Stylometric classifier.

Phase 10 target per docs/detection-signals.md §5.2: a calibrated logistic
regression on the hand-crafted features from features.py.

We ship the feature extractor open-source and keep the trained weights
proprietary. The weights file lives at `app/models/features-v1.pkl`;
the trainer that produced it is out of tree.

For Phase 10 (no trained weights yet), this module exposes a deterministic
"rule-based" scorer that mimics the shape of the real classifier so the
end-to-end pipeline (audio in → ASR → features → score → signal row) can
be exercised without the proprietary artifact.
"""

from __future__ import annotations

from dataclasses import dataclass

from .features import FeatureVector, extract


@dataclass(frozen=True)
class Score:
    probability: float  # P(assisted | features). Range [0, 1].
    confidence: float  # How certain are we in the decision, [0, 1].


def _sigmoid(x: float) -> float:
    if x >= 0:
        z = pow(2.718281828, -x)
        return 1.0 / (1.0 + z)
    z = pow(2.718281828, x)
    return z / (1.0 + z)


# Hand-tuned weights matching the FeatureVector order. These are intentionally
# modest — a real trained classifier replaces them.
_WEIGHTS = [1.2, -2.0, 0.6, 1.0, 0.3]
_BIAS = -1.5


def score_text(text: str) -> Score:
    v: FeatureVector = extract(text)
    feats = v.as_list()
    assert len(_WEIGHTS) == len(feats), "feature vector length mismatch"
    logit = _BIAS + sum(w * f for w, f in zip(_WEIGHTS, feats))
    prob = _sigmoid(logit)
    # Confidence = how far from 0.5 (decision boundary).
    confidence = abs(prob - 0.5) * 2
    return Score(probability=prob, confidence=confidence)


THRESHOLD = 0.65
"""Probability above which we emit a stylometric_score_high signal."""


def should_flag(score: Score) -> bool:
    return score.probability >= THRESHOLD
