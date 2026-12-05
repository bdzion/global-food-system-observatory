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
