from app.features import extract


def test_empty_text_is_all_zero() -> None:
    v = extract("")
    assert v.as_list() == [0.0, 0.0, 0.0, 0.0, 0.0]


def test_hedges_raise_hedge_rate() -> None:
    heavy = "I think, honestly, I mean, kind of, you know, that's basically it"
    clean = "We shipped the migration at 03:17 UTC and rolled back two queries at 04:02."
    assert extract(heavy).hedge_rate > extract(clean).hedge_rate


def test_structure_marks_raise_density() -> None:
    structured = "First, we ran the tests. Second, we merged. Finally, we deployed."
    flat = "We ran tests, merged, and deployed."
    assert extract(structured).structure_density > extract(flat).structure_density


def test_opener_prob_detects_so_openers() -> None:
    assert extract("So basically the idea is...").opener_prob == 1.0
    assert extract("The idea is...").opener_prob == 0.0


def test_round_number_bumps_metric_specificity() -> None:
    suspect = "Our users grew 100% and we saved them 10,000 hours"
    normal = "Our users grew 37% and we saved them 8,432 hours"
    assert extract(suspect).metric_specificity > extract(normal).metric_specificity
