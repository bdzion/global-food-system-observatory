from gfso import reports


def test_v2_titles_dates_and_no_full_text():
    f = {"title":"Harvest outlook", "url":"https://reliefweb.int/report/kenya/a",
         "date":{"original":"2020-01-05T12:00:00Z"}, "country":[{"name":"Kenya","iso3":"ken"}],
         "body":"Not licensed", "source":[{"name":"FAO"}]}
    item, = reports.api_pointers({"data":[{"fields":f},{"fields":{**f,"url":"https://invalid.example"}}]})
    assert item["iso3"]==["KEN"] and item["published"]=="2020-01-05"
    assert item["kind"]=="early_warning" and "body" not in item

FEED = """<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0"><channel>
  <title>ReliefWeb - Updates</title>
  <item>
    <title>Somalia: Food Security Outlook, October 2026 - May 2027</title>
    <link>https://reliefweb.int/report/somalia/example-one</link>
    <pubDate>Wed, 25 Nov 2026 09:10:00 +0000</pubDate>
    <author>Famine Early Warning System Network</author>
    <description>
      &lt;div class="tag country"&gt;Country: Somalia&lt;/div&gt;
      &lt;div class="tag source"&gt;Source: Famine Early Warning System Network&lt;/div&gt;
      &lt;p&gt;Body text that must never be stored.&lt;/p&gt;
    </description>
    <category>Somalia</category>
    <category>Agriculture</category>
    <category>Food and Nutrition</category>
    <category>Analysis</category>
  </item>
  <item>
    <title>Bolivia country brief</title>
    <link>https://reliefweb.int/report/bolivia/example-two</link>
    <pubDate>Tue, 24 Nov 2026 09:10:00 +0000</pubDate>
    <description>
      &lt;div class="tag country"&gt;Country: Bolivia (Plurinational State of)&lt;/div&gt;
      &lt;div class="tag source"&gt;Source: World Food Programme&lt;/div&gt;
    </description>
  </item>
  <item>
    <title>Missing a link, so it cannot be a pointer</title>
    <pubDate>Mon, 23 Nov 2026 09:10:00 +0000</pubDate>
  </item>
</channel></rss>
"""


def test_parse_extracts_pointer_fields_only():
    index = reports._iso_index()
    out = reports._parse(FEED.encode(), "early_warning", index)
    # The item without a link is dropped: there is nothing to point at.
    assert len(out) == 2

    first = out[0]
    assert first["title"].startswith("Somalia: Food Security Outlook")
    assert first["url"] == "https://reliefweb.int/report/somalia/example-one"
    assert first["published"] == "2026-11-25"
    assert first["publisher"] == "Famine Early Warning System Network"
    assert first["countries"] == ["Somalia"]
    assert first["iso3"] == ["SOM"]
    assert first["forward_looking"] is True
    # Themes come from the controlled vocabulary, not every category.
    assert set(first["themes"]) <= {"Agriculture", "Food and Nutrition"}


def test_report_text_is_never_carried_through():
    """The registry classes this source link_only, so a regression that starts
    storing report bodies has to fail here rather than at review time."""
    index = reports._iso_index()
    out = reports._parse(FEED.encode(), "general", index)
    blob = repr(out)
    assert "Body text" not in blob
    assert "<div" not in blob and "<p>" not in blob
    for report in out:
        assert set(report) == {
            "title", "url", "published", "publisher", "countries",
            "iso3", "themes", "kind", "forward_looking",
        }


def test_un_long_form_country_names_resolve():
    index = reports._iso_index()
    assert reports._resolve("Bolivia (Plurinational State of)", index) == "BOL"
    assert reports._resolve("Syrian Arab Republic", index) == "SYR"
    assert reports._resolve("occupied Palestinian territory", index) == "PSE"
    assert reports._resolve("Ethiopia", index) == "ETH"
    # "World" is a ReliefWeb grouping, not a country, and must not be filed
    # against one.
    assert reports._resolve("World", index) is None
    assert reports._resolve("Not A Real Place", index) is None


def test_malformed_feed_yields_nothing_rather_than_raising():
    index = reports._iso_index()
    assert reports._parse(b"not xml at all", "general", index) == []
    assert reports._parse(b"<rss><no-channel/></rss>", "general", index) == []



# A feed that answers 200 with nothing in it must not look like a quiet news
# week. These guard the diagnostics, not the parser.

def _collect(body, monkeypatch):
    monkeypatch.setattr(reports.core, "fetch", lambda *a, **k: body)
    return reports.gather()


def test_a_block_page_is_recorded_as_a_failure(monkeypatch):
    page = b"<html><body>Access denied</body></html>"
    out = _collect(page, monkeypatch)
    assert out["count"] == 0
    assert out["available"] is False
    # one diagnostic per query, each naming what actually came back
    assert len(out["queries_failed"]) == out["queries_run"]
    assert "parsed 0 items" in out["queries_failed"][0]
    assert f"{len(page)} bytes" in out["queries_failed"][0]


def test_a_feed_with_items_records_no_failure(monkeypatch):
    out = _collect(FEED.encode(), monkeypatch)
    assert out["count"] > 0
    assert out["available"] is True
    assert out["queries_failed"] == []


def test_a_changed_fetch_contract_is_named_not_swallowed(monkeypatch):
    from pathlib import Path
    out = _collect(Path("/tmp/not-bytes"), monkeypatch)
    assert out["count"] == 0
    assert "not bytes" in out["queries_failed"][0]


def test_preceding_links_cannot_count_as_current_or_renew_their_date(tmp_path,monkeypatch):
    from datetime import timedelta
    from gfso import core,SCHEMA_VERSION
    now=core.utc_now()
    original=core.iso(now-timedelta(days=1))
    row=dict(title="Market report",published=original[:10],publisher="FAO",iso3=["BGD"],
             url="https://reliefweb.int/report/bangladesh/example",body="not carried")
    old=dict(available=True,schema_version=SCHEMA_VERSION,fetched_at=original,
             reports=[row,{**row,"url":"https://example.org/other"}])
    path=tmp_path/"reports.json"
    core.write_json(path,old)
    core.write_json(tmp_path/"manifest.json",{"files":[dict(name=path.name,bytes=path.stat().st_size,sha256=core.checksum(path))]})
    monkeypatch.setattr(reports,"gather",lambda:dict(available=False,reports=[],count=0,queries_failed=["feed"]))
    result=reports.gather_with_archive(tmp_path)
    assert not result["available"] and not result["count"] and not result["reports"]
    assert result["archive"]["fetched_at"]==original and len(result["archive"]["reports"])==1
    assert "body" not in result["archive"]["reports"][0]
    assert reports.archived_pointers(result)==result["archive"]
    old["fetched_at"]=core.iso(now-timedelta(days=8))
    assert not reports.archived_pointers(old)
    path.write_text("{}",encoding="utf-8")
    assert not reports.gather_with_archive(tmp_path).get("archive")
    monkeypatch.setattr(reports,"gather",lambda:dict(available=True,reports=[row],count=1,queries_failed=[]))
    assert not reports.gather_with_archive(tmp_path).get("archive")
