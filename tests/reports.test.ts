import { describe, it, expect } from "vitest";
import { reportWindow, giewsLink, reportStatus } from "../src/lib/reports";

const r = (published: string, publisher = "FEWS NET") => ({ published, publisher });

describe("reportWindow", () => {
  it("counts back from the newest report, not from today", () => {
    // A release built long ago. Anchored to the clock this would be 0.
    const w = reportWindow([r("2020-01-10"), r("2020-01-08"), r("2020-01-02")])!;
    expect(w.newest).toBe("2020-01-10");
    expect(w.from).toBe("2020-01-03");
    expect(w.count).toBe(2); // the 02 falls outside the seven days
  });

  it("includes the opening day of the window", () => {
    const rows = [r("2026-11-26"), r("2026-11-24"), r("2026-11-19")];
    const w = reportWindow(rows)!;
    expect(w.from).toBe("2026-11-19");
    expect(w.count).toBe(3); // the boundary day counts
  });

  it("gives the same count whatever today is", () => {
    // The real regression: a release that has aged past the window must not
    // collapse to zero. Freeze the clock far in the future and re-run.
    const rows = [r("2026-11-26"), r("2026-11-24")];
    const before = reportWindow(rows)!.count;
    const realNow = Date.now;
    try {
      Date.now = () => Date.parse("2030-01-01T00:00:00Z");
      expect(reportWindow(rows)!.count).toBe(before);
      expect(reportWindow(rows)!.count).toBe(2);
    } finally {
      Date.now = realNow;
    }
  });

  it("counts distinct publishers across the whole release", () => {
    const w = reportWindow([r("2026-11-26", "IPC"), r("2026-11-25", "FAO"), r("2026-11-25", "FAO")])!;
    expect(w.publishers).toBe(2);
  });

  it("returns null when there is nothing to count", () => {
    expect(reportWindow([])).toBeNull();
    expect(reportWindow(null)).toBeNull();
    expect(reportWindow([{ published: null }])).toBeNull();
    expect(reportWindow([{ published: "not-a-date" }])).toBeNull();
  });
});

describe("report coverage", () => {
  it("does not present a failed search as a quiet period", () => {
    expect(reportStatus(false,5,5,0)).toBe("outage");
    expect(reportStatus(true,5,0,0)).toBe("no-match");
    expect(reportStatus(true,5,1,6)).toBe("partial");
    expect(reportStatus(true,5,0,4)).toBe("available");
  });
  it("links unmonitored countries to the directory", () => {
    expect(giewsLink("BGD").url).toContain("code=BGD");
    expect(giewsLink("CAN").country).toBe(false);
    expect(giewsLink("global").url).toContain("index.jsp");
  });
});
