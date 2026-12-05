"""Historical replay cases.

A replay shows what was knowable on a chosen day. That only works if every
record carries the date it became public, and if the build refuses cases
where it does not. The validation here is the feature: without it a replay
silently becomes a chart drawn with hindsight, which would say nothing about
whether buffers warn earlier than prices.
"""
from __future__ import annotations

from pathlib import Path
import datetime as dt

import yaml

TRACKS = ("shock", "buffer", "response", "price")
KINDS = ("projection", "observation", "constraint", "policy", "outcome")
EVIDENCE = ("observed", "estimated", "assumed", "unknown")
VERIFIED = ("exact", "by")
STATUSES = ("evaluable", "explanatory")

# What became of the episode. A library of crises alone cannot calibrate
# anything: selecting famous disasters and then finding thin buffers before
# them selects on the outcome, and every crisis has thin buffers because that
# is what a crisis is. The two other kinds are what make the set informative —
# "averted" where a warning was acted on early, "held" where buffers absorbed
# a real scare — and a case without one of these labels cannot be compared.
OUTCOMES = ("crisis", "averted", "held")

# How confident the outcome attribution is. An averted famine is a
# counterfactual: nobody observes the crisis that did not happen, so the
# attribution is always inferred and must say so.
ATTRIBUTION = ("observed", "inferred")

# What an interval measures. Warning-to-outcome and warning-to-response are
# both useful and are not the same quantity: one is how long the evidence sat
# there, the other is how fast someone moved. Comparing them in a single
# column would be meaningless, so each case must say which it reports.
MEASURES = ("warning to outcome", "warning to response")

CONFIG = Path(__file__).resolve().parent.parent / "config" / "replay"


class CaseError(ValueError):
    """A case that cannot be replayed honestly."""


def _date(value: object, where: str) -> dt.date:
    if isinstance(value, dt.date):
        return value
    raise CaseError(f"{where}: expected a date, got {value!r}")


def validate(case: dict) -> dict:
    """Raise unless the case can support a point-in-time reading."""
    for key in ("case", "title", "geo", "commodity", "status", "records",
                "outcome", "attribution"):
        if not case.get(key):
            raise CaseError(f"case is missing {key}")
    if case["status"] not in STATUSES:
        raise CaseError(f"{case['case']}: status must be one of {STATUSES}")
    if case["outcome"] not in OUTCOMES:
        raise CaseError(f"{case['case']}: outcome must be one of {OUTCOMES}")
    if case["attribution"] not in ATTRIBUTION:
        raise CaseError(f"{case['case']}: attribution must be one of {ATTRIBUTION}")
    # Nobody observes a crisis that did not happen. An averted case claiming
    # an observed outcome is claiming to have seen the counterfactual.
    if case["outcome"] == "averted" and case["attribution"] != "inferred":
        raise CaseError(f"{case['case']}: an averted outcome can only be inferred")

    seen: set[str] = set()
    for rec in case["records"]:
        rid = rec.get("id")
        if not rid:
            raise CaseError(f"{case['case']}: a record has no id")
        if rid in seen:
            raise CaseError(f"{case['case']}: duplicate record id {rid}")
        seen.add(rid)
        for field, allowed in (("track", TRACKS), ("kind", KINDS),
                               ("evidence", EVIDENCE),
                               ("published_verified", VERIFIED)):
            if rec.get(field) not in allowed:
                raise CaseError(f"{rid}: {field} must be one of {allowed}")
        occurred = _date(rec.get("occurred"), rid)
        published = _date(rec.get("published"), rid)
        # Nothing is public before it happens. A case claiming otherwise has
        # its dates confused, and every reading taken from it would be wrong.
        if published < occurred:
            raise CaseError(f"{rid}: published {published} precedes occurred {occurred}")
        src = rec.get("source") or {}
        if not src.get("url") or not src.get("publisher"):
            raise CaseError(f"{rid}: every record needs a source with a publisher and url")

    # An evaluable case is one whose timing can be trusted enough to measure
    # an interval from. Anything less is still worth replaying, but it is
    # labelled explanatory and no interval is computed from it.
    if case["status"] == "evaluable":
        for rec in case["records"]:
            if rec["evidence"] == "unknown":
                raise CaseError(f"{rec['id']}: an evaluable case cannot rest on unknown evidence")

    interval = case.get("interval")
    if interval:
        for end in ("from", "to"):
            if interval.get(end) not in seen:
                raise CaseError(f"interval.{end} names no record in this case")
        if interval.get("measures") not in MEASURES:
            raise CaseError(
                f"{case['case']}: interval.measures must be one of {MEASURES}")
    return case


def visible(case: dict, on: dt.date) -> list[dict]:
    """The records a reader could have seen on `on`, oldest first.

    The comparison is on the publication date alone. A record describing an
    earlier period stays hidden until the day it was released, which is the
    whole point: it is what stops the replay from knowing the future.
    """
    out = [r for r in case["records"] if _date(r["published"], r["id"]) <= on]
    return sorted(out, key=lambda r: (r["published"], r["id"]))


def interval_measures(case: dict) -> str | None:
    spec = case.get("interval")
    return spec.get("measures") if spec and case.get("status") == "evaluable" else None


def interval_days(case: dict) -> int | None:
    """Days between the publication of two named records.

    Deliberately not called lead time. It is the distance between two
    releases in one episode, which is an observation about this case and not
    a measurement of forecast skill.
    """
    spec = case.get("interval")
    if not spec or case.get("status") != "evaluable":
        return None
    by_id = {r["id"]: r for r in case["records"]}
    a = _date(by_id[spec["from"]]["published"], spec["from"])
    b = _date(by_id[spec["to"]]["published"], spec["to"])
    return (b - a).days


def load(directory: Path | None = None) -> list[dict]:
    """Cases in the order the argument wants them, not the order the
    filesystem happens to give. The reader lands on the first."""
    base = directory or CONFIG
    cases = []
    for path in sorted(base.glob("*.yml")):
        with path.open(encoding="utf-8") as fh:
            cases.append(validate(yaml.safe_load(fh)))
    return sorted(cases, key=lambda c: (c.get("order", 99), c["case"]))


def _iso(value: object) -> object:
    return value.isoformat() if isinstance(value, dt.date) else value


def build(directory: Path | None = None) -> dict:
    from . import SCHEMA_VERSION

    cases = load(directory)
    out = []
    for c in cases:
        records = [{k: _iso(v) for k, v in r.items()} for r in c["records"]]
        out.append({
            **{k: _iso(v) for k, v in c.items() if k not in ("records",)},
            "records": records,
            "interval_days": interval_days(c),
            "interval_measures": interval_measures(c),
        })
    return {"schema_version": SCHEMA_VERSION, "cases": out, "count": len(out)}
