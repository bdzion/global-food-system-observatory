"""The replay's honesty is a build gate, not a review step.

The guide this implements lists its acceptance checks as things to confirm
by hand. A hand check passes once and then rots. These run on every build.
"""
import datetime as dt
from pathlib import Path

import pytest
import yaml

from gfso import replay

CASE = replay.CONFIG / "ph-rice-2023.yml"


def load_one(case_id: str = "ph-rice-2023"):
    """By id, never by position: adding a case must not silently repoint
    every assertion at a different one."""
    return next(c for c in replay.load() if c["case"] == case_id)


def test_the_shipped_case_validates():
    assert load_one()["case"] == "ph-rice-2023"


# --- the rule the whole method rests on ------------------------------------

def test_a_record_is_invisible_before_it_was_published():
    case = load_one()
    for rec in case["records"]:
        pub = rec["published"]
        day_before = pub - dt.timedelta(days=1)
        ids = {r["id"] for r in replay.visible(case, day_before)}
        assert rec["id"] not in ids, f"{rec['id']} visible before {pub}"
        ids_on = {r["id"] for r in replay.visible(case, pub)}
        assert rec["id"] in ids_on, f"{rec['id']} missing on {pub}"


def test_the_june_stocks_are_absent_from_the_july_view():
    """The guide's acceptance check, as a test.

    The June estimate describes 1 June and was not public until late
    September. A reader standing on 20 July, the day of the Indian ban,
    must not see it.
    """
    case = load_one()
    ids = {r["id"] for r in replay.visible(case, dt.date(2023, 7, 20))}
    assert "june-stocks" not in ids
    assert "india-ban" in ids          # the shock itself is visible that day
    assert "sept-rice-inflation" not in ids   # so is nothing that follows it


def test_nothing_from_the_future_leaks_into_any_view():
    case = load_one()
    day = case["opens"]
    while day <= case["closes"]:
        for rec in replay.visible(case, day):
            assert rec["published"] <= day, f"{rec['id']} leaked into {day}"
        day += dt.timedelta(days=1)


def test_the_view_only_grows():
    """Stepping forward may add records; it must never remove one."""
    case = load_one()
    day, seen = case["opens"], set()
    while day <= case["closes"]:
        ids = {r["id"] for r in replay.visible(case, day)}
        assert seen <= ids, f"records disappeared on {day}"
        seen = ids
        day += dt.timedelta(days=1)


# --- what the build refuses ------------------------------------------------

def mutate(**changes):
    case = yaml.safe_load(CASE.read_text(encoding="utf-8"))
    rec = case["records"][0]
    rec.update(changes)
    return case


def test_a_record_published_before_it_happened_is_refused():
    with pytest.raises(replay.CaseError, match="precedes occurred"):
        replay.validate(mutate(published=dt.date(2023, 1, 1)))


def test_a_record_without_a_source_is_refused():
    with pytest.raises(replay.CaseError, match="source"):
        replay.validate(mutate(source={"publisher": "someone"}))


def test_an_unknown_track_or_evidence_status_is_refused():
    with pytest.raises(replay.CaseError, match="track"):
        replay.validate(mutate(track="vibes"))
    with pytest.raises(replay.CaseError, match="evidence"):
        replay.validate(mutate(evidence="probably"))


def test_an_evaluable_case_cannot_rest_on_unknown_evidence():
    with pytest.raises(replay.CaseError, match="unknown evidence"):
        replay.validate(mutate(evidence="unknown"))


def test_a_duplicate_record_id_is_refused():
    case = yaml.safe_load(CASE.read_text(encoding="utf-8"))
    case["records"].append(dict(case["records"][0]))
    with pytest.raises(replay.CaseError, match="duplicate"):
        replay.validate(case)


# --- the interval ----------------------------------------------------------

def test_the_interval_is_measured_between_publication_dates():
    case = load_one()
    # 13 April 2023 to 5 October 2023.
    assert replay.interval_days(case) == 175


def test_an_explanatory_case_reports_no_interval():
    """Only a case whose timing is trusted gets a number attached to it."""
    case = yaml.safe_load(CASE.read_text(encoding="utf-8"))
    case["status"] = "explanatory"
    assert replay.interval_days(replay.validate(case)) is None


def test_every_record_carries_a_publication_verification_status():
    for rec in load_one()["records"]:
        assert rec["published_verified"] in replay.VERIFIED


def test_the_committed_fixture_matches_the_case_config():
    """The frontend tests run against a committed fixture because the real
    release is not in the repo. If the config changes and the fixture does
    not, those tests would be checking a case the site no longer ships."""
    import json
    fixture = Path(__file__).resolve().parents[2] / "tests" / "fixtures" / "replay.json"
    assert fixture.exists(), "regenerate with: python3 -c 'from gfso import replay; ...'"
    on_disk = json.loads(fixture.read_text(encoding="utf-8"))
    assert on_disk == json.loads(json.dumps(replay.build())), (
        "tests/fixtures/replay.json is stale — regenerate it from pipeline/config/replay"
    )


def test_the_payload_carries_the_schema_version():
    """Every file in a release must, and the build refuses one that does
    not. Caught in CI the first time rather than here, so it is a test now."""
    from gfso import SCHEMA_VERSION
    assert replay.build()["schema_version"] == SCHEMA_VERSION


# --- what makes the set a calibration set rather than a scrapbook ----------

def test_the_set_contains_more_than_crises():
    """A library of crises cannot calibrate anything.

    Thin buffers precede every crisis by construction, so a set containing
    only crises would confirm the method no matter how bad the method was.
    The set has to carry episodes that did not become crises, or the page
    built on it is selecting on the outcome.
    """
    outcomes = {c["outcome"] for c in replay.load()}
    assert "held" in outcomes, "no episode where buffers absorbed a shock"
    assert "averted" in outcomes, "no episode where early action changed the outcome"


def test_an_averted_outcome_is_never_claimed_as_observed():
    """Nobody observes the famine that did not happen."""
    for c in replay.load():
        if c["outcome"] == "averted":
            assert c["attribution"] == "inferred"


def test_every_case_says_what_its_interval_measures():
    """Warning-to-outcome and warning-to-response are different quantities.
    An unlabelled column of days would invite averaging them."""
    for c in replay.load():
        if c.get("interval"):
            assert c["interval"]["measures"] in replay.MEASURES


def test_intervals_are_only_compared_within_one_meaning():
    """The grouping the cross-case view depends on."""
    cases = replay.load()
    by_meaning: dict[str, list[int]] = {}
    for c in cases:
        m = replay.interval_measures(c)
        if m:
            by_meaning.setdefault(m, []).append(replay.interval_days(c))
    assert set(by_meaning) <= set(replay.MEASURES)
    # Every reported interval belongs to exactly one meaning.
    assert sum(len(v) for v in by_meaning.values()) == sum(
        1 for c in cases if replay.interval_days(c) is not None)


def test_a_case_with_no_outcome_to_measure_reports_no_interval():
    """The held case has no crisis to measure a distance to, and must not
    be given one to fill the column."""
    held = [c for c in replay.load() if c["outcome"] == "held"]
    assert held
    for c in held:
        assert replay.interval_days(c) is None


def test_an_unlabelled_interval_is_refused():
    case = yaml.safe_load(CASE.read_text(encoding="utf-8"))
    case["interval"].pop("measures")
    with pytest.raises(replay.CaseError, match="interval.measures"):
        replay.validate(case)


def test_every_shipped_case_validates_and_is_sourced():
    for c in replay.load():
        assert c["records"], f"{c['case']} has no records"
        for r in c["records"]:
            assert r["source"]["url"].startswith("http"), f"{r['id']} has no link"
