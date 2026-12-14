"""The buffer inside the household budget.

This site argues that buffers fail in order: the harvest, then stocks, then
the household budget, then the safety net. It measured the first two and had
nothing for the third, which is the one that decides whether a price rise on
a world market becomes a household going without.

The share of spending that goes on food is that buffer, read directly. A
household spending 7 per cent of everything it spends on food can absorb a
tenth more on the food bill by giving up something else. One spending 59 per
cent cannot: there is not enough of anything else to give up.
"""
from __future__ import annotations

import csv
import io

from . import core

SOURCE = "https://ourworldindata.org/grapher/share-of-consumer-expenditure-spent-on-food.csv"
COLUMN = "Food as share of total consumer expenditure"

# A share outside this range is a parsing fault, not a country.
FLOOR, CEILING = 0.5, 95.0


def parse(text: str) -> dict[str, dict]:
    """Latest reading per country, keyed by ISO3."""
    rows = list(csv.DictReader(io.StringIO(text)))
    if not rows or COLUMN not in rows[0]:
        raise core.SourceError("food-share CSV is missing its value column")
    out: dict[str, dict] = {}
    for r in rows:
        iso = (r.get("Code") or "").strip()
        # Aggregates such as "World" and "Africa" carry no ISO3 code, and a
        # regional average is not a country's household budget.
        if len(iso) != 3:
            continue
        try:
            share = float(r[COLUMN])
            year = int(r["Year"])
        except (TypeError, ValueError):
            continue
        if not (FLOOR <= share <= CEILING):
            continue
        prior = out.get(iso)
        if prior is None or year > prior["year"]:
            out[iso] = {"share": round(share, 1), "year": year,
                        "country": (r.get("Entity") or "").strip()}
    if not out:
        raise core.SourceError("food-share CSV parsed to nothing")
    return out


def exposure(share: float, price_rise_pct: float) -> float:
    """What a given rise in food prices costs, as a share of all spending.

    A 10 per cent rise where food is 59 per cent of spending takes 5.9 per
    cent of everything the household spends; at 7 per cent it takes 0.7. The
    arithmetic is deliberately plain: it assumes the household buys the same
    food after the rise as before, which overstates the cost for anyone who
    can substitute and understates it for anyone already at the minimum.
    """
    return round(share * price_rise_pct / 100.0, 2)


def collect() -> dict:
    base = {"source": SOURCE, "status": "unavailable", "countries": {}}
    try:
        raw = core.fetch(SOURCE, timeout=40, attempts=2)
    except core.SourceError as exc:
        return {**base, "error": str(exc)[:200]}
    try:
        countries = parse(raw.decode("utf-8", "replace"))
    except core.SourceError as exc:
        return {**base, "error": str(exc)[:200]}
    years = sorted({c["year"] for c in countries.values()})
    return {
        "source": SOURCE,
        "status": "available",
        "retrieved_at": core.iso(core.utc_now()),
        "countries": countries,
        "count": len(countries),
        "latest_year": years[-1] if years else None,
        "attribution": (
            "USDA Economic Research Service, compiled by Our World in Data"
        ),
    }


def build() -> dict:
    from . import SCHEMA_VERSION
    return {"schema_version": SCHEMA_VERSION, **collect()}
