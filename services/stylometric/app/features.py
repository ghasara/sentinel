"""Hand-crafted features for the stylometric classifier.

Signals targeted by docs/detection-signals.md §5:
- Structure density — a speaker laying out points with clear structure marks
  ("First, ... Second, ... Finally, ...") is more common for prepared or
  AI-assisted answers.
- Hedge rate — hedges ("I think", "kind of", "honestly") trend higher in
  natural speech than in AI-polished answers.
- Opener-word probability — "So," / "Basically," / "Let me" openers occur
  with distinctive frequency distributions.
- Metric specificity — suspiciously round numbers (100%, 10x, 50 million)
  and unverifiable claims.
- Word length distribution — LLM-generated text has a narrower distribution.

All features are conservative. The output feeds a classifier whose weight in
the overall score is modest (30, docs/detection-signals.md §6) — these signals
corroborate, they do not decide.
"""

from __future__ import annotations

import re
from dataclasses import dataclass


HEDGES = {
    "actually",
    "basically",
    "honestly",
    "i guess",
    "i mean",
    "i think",
    "kind of",
    "like",
    "maybe",
    "probably",
    "sort of",
    "sorta",
    "um",
    "uh",
    "you know",
}

STRUCTURE_MARKS = {
    "first",
    "second",
    "third",
    "finally",
    "firstly",
    "secondly",
    "lastly",
    "next",
    "in conclusion",
    "to summarise",
    "to summarize",
    "in summary",
    "on the one hand",
    "on the other hand",
}

OPENERS = {"so", "basically", "essentially", "let me", "to be clear"}

# Round numbers / unverifiable claims.
_ROUND_NUMBER = re.compile(r"\b(?:100|1,?000|10,?000|1,?000,?000)\b")
_PERCENT_100 = re.compile(r"\b100\s?%\b|\beverything\b")


@dataclass(frozen=True)
class FeatureVector:
    structure_density: float
    hedge_rate: float
    opener_prob: float
    metric_specificity: float
    mean_word_len: float

    def as_list(self) -> list[float]:
        return [
            self.structure_density,
            self.hedge_rate,
            self.opener_prob,
            self.metric_specificity,
            self.mean_word_len,
        ]


def extract(text: str) -> FeatureVector:
    """Run the full feature extractor on a single answer transcript.

    Returns a FeatureVector; the classifier in `classifier.py` consumes
    `vec.as_list()` directly.
    """
    lower = text.lower()
    tokens = re.findall(r"[a-z']+", lower)

    if not tokens:
        return FeatureVector(0.0, 0.0, 0.0, 0.0, 0.0)

    # Structure density: count of structure-mark phrases / 100 tokens.
    structure_hits = sum(1 for m in STRUCTURE_MARKS if m in lower)
    structure_density = structure_hits / max(1, len(tokens) / 100)

    hedge_hits = sum(lower.count(h) for h in HEDGES)
    hedge_rate = hedge_hits / len(tokens)

    # Opener probability: does the text start with an opener?
    stripped = lower.lstrip()
    opener_prob = 1.0 if any(stripped.startswith(o) for o in OPENERS) else 0.0

    round_hits = len(_ROUND_NUMBER.findall(lower)) + len(_PERCENT_100.findall(lower))
    metric_specificity = round_hits / max(1, len(tokens) / 100)

    mean_word_len = sum(len(t) for t in tokens) / len(tokens)

    return FeatureVector(
        structure_density=structure_density,
        hedge_rate=hedge_rate,
        opener_prob=opener_prob,
        metric_specificity=metric_specificity,
        mean_word_len=mean_word_len,
    )
