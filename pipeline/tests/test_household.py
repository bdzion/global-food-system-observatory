"""The household budget buffer.

A national average of what share of spending goes on food. The checks here
guard the two things that would quietly corrupt it: regional aggregates read
as countries, and a parse that half-succeeds.
"""
import pytest

from gfso import core, household

CSV = """Entity,Code,Year,Food as share of total consumer expenditure
Nigeria,NGA,2022,58.1
Nigeria,NGA,2023,59.3
United States,USA,2023,6.8
Africa,,2023,41.0
World,OWID_WRL,2023,30.0
Broken,BRK,2023,not-a-number
Impossible,IMP,2023,250.0
"""


def test_keeps_the_latest_year_per_country():
    out = household.parse(CSV)
    assert out["NGA"]["share"] == 59.3
    assert out["NGA"]["year"] == 2023


def test_drops_aggregates_that_are_not_countries():
    """A region's average is not any household's budget."""
    out = household.parse(CSV)
    assert "OWID_WRL" not in out          # longer than three characters
    assert all(len(k) == 3 for k in out)  # and the blank-code row is gone
    assert "Africa" not in {v["country"] for v in out.values()}


def test_drops_unreadable_and_impossible_values():
    out = household.parse(CSV)
    assert "BRK" not in out
    assert "IMP" not in out, "a share over 95 per cent is a parsing fault"


def test_a_csv_without_the_value_column_is_refused():
    with pytest.raises(core.SourceError, match="value column"):
        household.parse("Entity,Code,Year\nNigeria,NGA,2023\n")


def test_a_csv_with_no_usable_row_is_refused():
    """Better to publish nothing than an empty table that looks like a finding."""
    with pytest.raises(core.SourceError, match="parsed to nothing"):
        household.parse("Entity,Code,Year,Food as share of total consumer expenditure\n"
                        "World,OWID_WRL,2023,30.0\n")


@pytest.mark.parametrize("share,rise,cost", [
    (59.3, 10, 5.93),   # most of the budget is food; the rise bites
    (6.8, 10, 0.68),    # the same rise, a tenth of the bite
    (50.0, 0, 0.0),
])
def test_exposure_translates_a_price_rise_into_budget_terms(share, rise, cost):
    assert household.exposure(share, rise) == cost


def test_the_payload_carries_the_schema_version():
    from gfso import SCHEMA_VERSION
    assert household.build()["schema_version"] == SCHEMA_VERSION


def test_an_unreachable_source_does_not_raise(monkeypatch):
    """One source failing must not stop the release."""
    def dead(*a, **k): raise core.SourceError("blocked")
    monkeypatch.setattr(household.core, "fetch", dead)
    out = household.collect()
    assert out["status"] == "unavailable"
    assert out["countries"] == {}
