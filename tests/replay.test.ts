import { describe, it, expect } from "vitest";
import { visibleOn, hiddenOn, nextRelease, clampDate, publicationDates, type Case } from "../src/lib/replay";
import { readFileSync } from "node:fs";

// Built from the real case config, not invented here: a test against a
// made-up case would pass while the shipped one leaked. public/data is
// gitignored and filled from the data branch at deploy time, so the
// fixture is committed and a pipeline test fails if it drifts from the
// config it was generated from.
const built = JSON.parse(readFileSync("tests/fixtures/replay.json", "utf8")) as { cases: Case[] };
const ph = built.cases.find(c => c.case === "ph-rice-2023")!;

describe("the shipped Philippine case", () => {
  it("is present and evaluable", () => {
    expect(ph).toBeTruthy();
    expect(ph.status).toBe("evaluable");
    expect(ph.records.length).toBeGreaterThanOrEqual(10);
  });

  it("hides the June stocks from the day of the Indian ban", () => {
    const ids = visibleOn(ph, "2023-07-20").map(r => r.id);
    expect(ids).toContain("india-ban");
    expect(ids).not.toContain("june-stocks");
    expect(ids).not.toContain("sept-rice-inflation");
  });

  it("reveals the June stocks once they were published", () => {
    expect(visibleOn(ph, "2023-09-25").map(r => r.id)).toContain("june-stocks");
  });

  it("never shows a record before its publication date, on any day", () => {
    for (const d of eachDay(ph.opens, ph.closes)) {
      for (const r of visibleOn(ph, d)) expect(r.published <= d).toBe(true);
    }
  });

  it("only ever adds records as the date moves forward", () => {
    let seen = new Set<string>();
    for (const d of eachDay(ph.opens, ph.closes)) {
      const ids = new Set(visibleOn(ph, d).map(r => r.id));
      for (const id of seen) expect(ids.has(id)).toBe(true);
      seen = ids;
    }
  });

  it("splits every record into either visible or hidden, never both", () => {
    const d = "2023-08-15";
    const v = visibleOn(ph, d).map(r => r.id);
    const h = hiddenOn(ph, d).map(r => r.id);
    expect(v.length + h.length).toBe(ph.records.length);
    expect(v.filter(id => h.includes(id))).toEqual([]);
  });

  it("gives every record a source with a link", () => {
    for (const r of ph.records) {
      expect(r.source.url).toMatch(/^https?:\/\//);
      expect(r.source.publisher.length).toBeGreaterThan(0);
    }
  });
});

describe("stepping and clamping", () => {
  it("steps to the next date on which something was published", () => {
    expect(nextRelease(ph, "2023-04-13")).toBe("2023-04-20");
    expect(nextRelease(ph, ph.closes)).toBeNull();
  });

  it("holds a hand-edited date inside the case window", () => {
    expect(clampDate(ph, "1999-01-01")).toBe(ph.opens);
    expect(clampDate(ph, "2099-01-01")).toBe(ph.closes);
    expect(clampDate(ph, "banana")).toBe(ph.opens);
    expect(clampDate(ph, "2023-07-20")).toBe("2023-07-20");
  });

  it("lists each publication date once, in order", () => {
    const d = publicationDates(ph);
    expect([...d].sort()).toEqual(d);
    expect(new Set(d).size).toBe(d.length);
  });
});

function eachDay(from: string, to: string): string[] {
  const out: string[] = [];
  for (let t = Date.parse(from); t <= Date.parse(to); t += 864e5) {
    out.push(new Date(t).toISOString().slice(0, 10));
  }
  return out;
}

// --- the set as a whole ----------------------------------------------------

import { outcomeCounts, intervalsByMeaning, WHY_NO_RATE } from "../src/lib/replay";

const all = built.cases;

describe("the case set", () => {
  it("is not a library of crises", () => {
    // The point of the set. Thin buffers precede every crisis by
    // construction, so crises alone would confirm the method whatever it was.
    const counts = outcomeCounts(all);
    expect(counts.held).toBeGreaterThan(0);
    expect(counts.averted).toBeGreaterThan(0);
  });

  it("never reports an averted outcome as observed", () => {
    for (const c of all) {
      if (c.outcome === "averted") expect(c.attribution).toBe("inferred");
    }
  });

  it("keeps the two kinds of interval apart", () => {
    const groups = intervalsByMeaning(all);
    expect(groups.size).toBeGreaterThan(1);
    for (const [meaning, cases] of groups) {
      for (const c of cases) expect(c.interval_measures).toBe(meaning);
    }
  });

  it("gives the held case no interval to fill a column with", () => {
    const held = all.filter(c => c.outcome === "held");
    expect(held.length).toBeGreaterThan(0);
    for (const c of held) expect(c.interval_days).toBeNull();
  });

  it("carries the paired comparisons the argument rests on", () => {
    const ids = all.map(c => c.case);
    expect(ids).toContain("rice-2007");    // same trigger, thin buffers
    expect(ids).toContain("covid-2020");   // same trigger, thick buffers
    expect(ids).toContain("somalia-2011"); // same country, late response
    expect(ids).toContain("somalia-2017"); // same country, early response
  });

  it("lands the reader on a deliberately chosen case", () => {
    expect(all[0].case).toBe("rice-2007");
  });

  it("says why no false-alert rate is given", () => {
    expect(WHY_NO_RATE).toMatch(/chosen, not sampled/);
  });

  it("sources every record in every case", () => {
    for (const c of all) {
      expect(c.records.length).toBeGreaterThan(0);
      for (const r of c.records) expect(r.source.url).toMatch(/^https?:\/\//);
    }
  });

  it("applies the point-in-time rule to every case, not just the first", () => {
    for (const c of all) {
      for (const d of [c.opens, c.closes]) {
        for (const r of visibleOn(c, d)) expect(r.published <= d).toBe(true);
      }
    }
  });
});

// --- the timeline layout ---------------------------------------------------

import { chronological, positionOf, daysBetween } from "../src/lib/replay";

describe("timeline ordering", () => {
  it("orders by publication, not by track", () => {
    const seq = chronological(ph.records).map(r => r.published);
    expect([...seq].sort()).toEqual(seq);
  });

  it("keeps every record when reordering", () => {
    expect(chronological(ph.records).length).toBe(ph.records.length);
  });

  it("places the opening and closing dates at the ends of the strip", () => {
    expect(positionOf(ph, ph.opens)).toBe(0);
    expect(positionOf(ph, ph.closes)).toBe(1);
  });

  it("holds a date outside the window inside the strip", () => {
    expect(positionOf(ph, "1999-01-01")).toBe(0);
    expect(positionOf(ph, "2099-01-01")).toBe(1);
  });

  it("measures the gap between entries", () => {
    expect(daysBetween("2023-07-20", "2023-07-27")).toBe(7);
    expect(daysBetween("2023-07-20", "2023-07-20")).toBe(0);
  });
});
