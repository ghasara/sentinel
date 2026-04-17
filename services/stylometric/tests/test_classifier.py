from app.classifier import score_text, should_flag


def test_score_is_in_unit_interval() -> None:
    s = score_text("Testing is useful.")
    assert 0.0 <= s.probability <= 1.0
    assert 0.0 <= s.confidence <= 1.0


def test_clean_text_is_not_flagged() -> None:
    clean = (
        "We shipped the migration at 03:17 UTC. Two queries rolled back at 04:02 "
        "because of a stale index on user_sessions. I added a backfill and "
        "watched p99 for 30 minutes before heading to bed."
    )
    s = score_text(clean)
    assert not should_flag(s)


def test_heavily_structured_hedgeless_is_more_suspect() -> None:
    structured = (
        "Firstly, I identified the root cause. Secondly, I ran the regression. "
        "Finally, I deployed the fix. The result was 100% success across all 10,000 users."
    )
    assert score_text(structured).probability > score_text("I fixed the bug, tested it, and pushed.").probability
