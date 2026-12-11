"""The CPC outlook is scraped from a page, not read from a feed.

That layout will change without notice, so the parser has to fail loudly
rather than return a fragment: a stale or half-read synopsis printed beside
a current index would read as a current forecast.
"""
import pytest

from gfso import api_evidence as ae

PAGE = """
<html><body>
<p>ENSO Diagnostic Discussion</p>
<p>issued by<br>CLIMATE PREDICTION CENTER/NCEP/NWS<br>10 December 2026</p>
<b>ENSO Alert System Status:</b> El Ni&ntilde;o Advisory
<p><b>Synopsis:</b> A strong-to-very strong El Ni&ntilde;o is likely through
January-March 2027 (remaining greater than an 81% chance), before weakening
through the Northern Hemisphere spring. During November, El Ni&ntilde;o
continued to strengthen in the eastern equatorial Pacific Ocean.</p>
</body></html>
"""


def test_reads_the_three_fields_it_needs():
    out = ae.parse_discussion(PAGE)
    assert out["status"] == "El Niño Advisory"
    assert out["issued"] == "10 December 2026"
    assert out["synopsis"].startswith("A strong-to-very strong")
    assert out["synopsis"].endswith("spring.")


def test_the_synopsis_stops_at_its_own_sentence():
    """The body follows with no break; a greedy read swallowed it."""
    out = ae.parse_discussion(PAGE)
    assert "During November" not in out["synopsis"]
    assert len(out["synopsis"]) < 400


@pytest.mark.parametrize("missing", ["ENSO Alert System Status:", "Synopsis:",
                                     "CLIMATE PREDICTION CENTER/NCEP/NWS"])
def test_a_missing_field_drops_the_whole_outlook(missing):
    with pytest.raises(ValueError):
        ae.parse_discussion(PAGE.replace(missing, "Something else:"))


def test_an_empty_or_unrelated_page_is_refused():
    for junk in ["", "<html><body>Access denied</body></html>", "not html at all"]:
        with pytest.raises(ValueError):
            ae.parse_discussion(junk)


def test_a_synopsis_cut_short_by_an_abbreviation_is_refused():
    page = PAGE.replace(
        "A strong-to-very strong El Ni&ntilde;o is likely through\nJanuary-March 2027 "
        "(remaining greater than an 81% chance), before weakening\nthrough the Northern "
        "Hemisphere spring.",
        "Conditions are described in the report from the U.S. The rest follows here.")
    with pytest.raises(ValueError):
        ae.parse_discussion(page)


def test_the_index_still_publishes_when_the_outlook_cannot_be_read(monkeypatch):
    """A page that stops answering must not take the index down with it."""
    real = ae.core.fetch

    def flaky(url, **kw):
        if url == ae.DISCUSSION:
            raise ae.core.SourceError("blocked")
        return real(url, **kw)

    monkeypatch.setattr(ae.core, "fetch", flaky)
    out = ae.enso()
    assert out["status"] == "available"
    assert out["series"], "the index should still be there"
    assert out["outlook"] is None
