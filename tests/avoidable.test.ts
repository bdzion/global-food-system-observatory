import { describe, it, expect } from "vitest";
import { avoidable, breakEvenDelay, type Inputs, type Tonnes } from "../src/lib/avoidable";
import { shipmentScenario } from "../src/lib/commodities";

/* Tonnes come from the same physical model the page uses, so these tests fail
 * if that model changes under the economics. */
const FLOW = 3_000_000, STOP = 60, MONTHS = 6, REPLACE = 50, CAP = 100;
const at = (delay: number): Tonnes => {
  const s = shipmentScenario(FLOW, STOP, MONTHS, REPLACE, delay, CAP);
  return { replacedT: s.offset, shortT: s.residual };
};

const base: Inputs = {
  early: at(0),
  late: at(2),
  benchmarkUsdPerT: 317,
  earlyPremiumPct: 5,
  latePremiumPct: 25,
  shortfallUsdPerT: 634,
  readinessUsdPerT: 20,
};

describe("avoidable", () => {
  it("prices both sides from the physical model", () => {
    const r = avoidable(base);
    expect(r.early.replacedT).toBeGreaterThan(r.late.replacedT);
    expect(r.early.shortT).toBeLessThan(r.late.shortT);
    expect(r.netUsd).toBeCloseTo(r.late.totalUsd - r.early.totalUsd, 6);
  });

  it("can find acting early NOT worth it", () => {
    /* The property that makes the tool credible. Independent reviews report
     * benefit-to-cost ratios near unity; a model that always favours early
     * action would contradict its own evidence base. */
    const r = avoidable({ ...base, readinessUsdPerT: 900, shortfallUsdPerT: 20 });
    expect(r.netUsd).toBeLessThan(0);
  });

  it("charges the public purse and credits households", () => {
    const r = avoidable(base);
    expect(r.byPayer.publicPurse).toBeLessThan(0);
    expect(r.byPayer.households).toBeGreaterThan(0);
    expect(r.byPayer.buyer).toBeLessThan(0);
    const sum = r.byPayer.buyer + r.byPayer.households + r.byPayer.publicPurse;
    expect(sum).toBeCloseTo(r.netUsd, 6);
  });

  it("widens the band with the cost of a missing tonne, centre inside", () => {
    const r = avoidable(base);
    expect(r.band.lowUsd).toBeLessThan(r.band.highUsd);
    expect(r.netUsd).toBeGreaterThanOrEqual(r.band.lowUsd);
    expect(r.netUsd).toBeLessThanOrEqual(r.band.highUsd);
  });

  it("still charges for waiting even when the same tonnes arrive", () => {
    /* Same tonnes, no readiness cost, but bought into a market that already
     * knows: the premium alone is what waiting costs. */
    const r = avoidable({ ...base, late: at(0), readinessUsdPerT: 0 });
    expect(r.netUsd).toBeGreaterThan(0);
    expect(r.early.shortT).toBe(r.late.shortT);
    expect(r.byPayer.households).toBe(0);
  });

  it("is worth nothing at all when nothing differs", () => {
    const r = avoidable({ ...base, late: at(0), readinessUsdPerT: 0, latePremiumPct: 5 });
    expect(r.netUsd).toBeCloseTo(0, 6);
  });
});

describe("breakEvenDelay", () => {
  it("finds the delay where the sign flips", () => {
    /* Being ready costs more than the premium saved on day one, so a short
     * wait is not worth preventing; a long one is. The sign has to turn
     * somewhere between, and that point is the window the framework asks to
     * be located. */
    const i = { ...base, readinessUsdPerT: 100, shortfallUsdPerT: 600 };
    const flip = breakEvenDelay(i, at, MONTHS);
    expect(flip).not.toBeNull();
    const before = avoidable({ ...i, late: at(Math.max(0, (flip as number) - 1)) }).netUsd;
    const after = avoidable({ ...i, late: at(Math.min(MONTHS, (flip as number) + 1)) }).netUsd;
    expect(Math.sign(before)).not.toBe(Math.sign(after));
  });

  it("returns null when the answer never changes", () => {
    // Readiness is free and a missing tonne is ruinous: early always wins.
    const i = { ...base, readinessUsdPerT: 0, shortfallUsdPerT: 9000 };
    expect(breakEvenDelay(i, at, MONTHS)).toBeNull();
  });
});
