import { describe, it, expect } from "vitest";
import { ensoStatus, THRESHOLD, EPISODE_PERIODS } from "../src/lib/enso";

const r = (period: string, season: string, value: number) => ({ period, season, value });

/* The real series as NOAA published it through SON 2026. If the episode logic
 * ever stops agreeing with this, the page is making a claim NOAA does not. */
const observed = [
  r("2026M03", "FMA", -0.44),
  r("2026M04", "MAM", -0.04),
  r("2026M05", "AMJ", 0.49),
  r("2026M06", "MJJ", 0.97),
  r("2026M07", "JJA", 1.36),
  r("2026M08", "JAS", 1.69),
  r("2026M09", "ASO", 2.01),
  r("2026M10", "SON", 2.15),
];

describe("ensoStatus", () => {
  it("reads the current warm episode from the published series", () => {
    const s = ensoStatus(observed)!;
    expect(s.phase).toBe("el_nino");
    expect(s.latest.value).toBe(2.15);
    // AMJ at 0.49 is below threshold, so the run starts at MJJ: five periods.
    expect(s.run).toBe(5);
    expect(s.episode).toBe(true);
    expect(s.rising).toBe(true);
  });

  it("does not call an episode before five periods", () => {
    /* One reading short is the case most likely to be got wrong, and getting
     * it wrong means asserting an episode NOAA has not declared. */
    const s = ensoStatus(observed.slice(0, -1))!;
    expect(s.run).toBe(4);
    expect(s.episode).toBe(false);
    expect(s.phase).toBe("el_nino");
  });

  it("treats a value just under the threshold as neither phase", () => {
    const s = ensoStatus([r("2026M01", "DJF", 0.49)])!;
    expect(s.phase).toBe("neutral");
    expect(s.run).toBe(0);
    expect(s.strength).toBeNull();
  });

  it("reads a cold phase the same way", () => {
    const cold = [-0.6, -0.9, -1.2, -1.4, -1.5, -1.6].map((v, i) =>
      r(`2025M0${i + 1}`, "SSS", v));
    const s = ensoStatus(cold)!;
    expect(s.phase).toBe("la_nina");
    expect(s.run).toBe(6);
    expect(s.episode).toBe(true);
    expect(s.strength).toBe("strong");
  });

  it("does not run a count across a sign change", () => {
    /* A warm spell followed by a cold one is two runs. Counting through zero
     * would manufacture an episode out of two unrelated ones. */
    const s = ensoStatus([
      r("a", "x", 1.2), r("b", "x", 0.9), r("c", "x", 0.1),
      r("d", "x", -0.8), r("e", "x", -1.1),
    ])!;
    expect(s.phase).toBe("la_nina");
    expect(s.run).toBe(2);
    expect(s.episode).toBe(false);
  });

  it("bands magnitude on the conventional cut points", () => {
    const at = (v: number) => ensoStatus([r("p", "s", v)])!.strength;
    expect(at(0.7)).toBe("weak");
    expect(at(1.2)).toBe("moderate");
    expect(at(1.7)).toBe("strong");
    expect(at(2.15)).toBe("very strong");
    expect(at(0.4)).toBeNull();
    expect(at(-1.7)).toBe("strong");
  });

  it("survives an empty or broken series", () => {
    expect(ensoStatus([])).toBeNull();
    expect(ensoStatus([{ period: "p", season: "s", value: NaN }])).toBeNull();
  });

  it("keeps NOAA's constants where the page can cite them", () => {
    expect(THRESHOLD).toBe(0.5);
    expect(EPISODE_PERIODS).toBe(5);
  });
});
