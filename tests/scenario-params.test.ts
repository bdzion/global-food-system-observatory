import { describe, it, expect } from "vitest";
import { readScenario, writeScenario, DEFAULTS } from "../src/lib/scenarioParams";

const q = (s: string) => new URLSearchParams(s);

describe("readScenario", () => {
  it("falls back to the defaults for an empty query", () => {
    expect(readScenario(q(""))).toEqual(DEFAULTS);
  });

  it("reads the values a shared link carries", () => {
    const s = readScenario(q("stop=80&months=9&repl=70&cap=50&delay=3&compound=1&from=rus"));
    expect(s).toEqual({ stop:80, months:9, replacement:70, capacity:50, delay:3, compound:true, supplier:"RUS" });
  });

  it("clamps out-of-range values instead of rejecting the link", () => {
    const s = readScenario(q("stop=999&months=-4&cap=abc"));
    expect(s.stop).toBe(100);
    expect(s.months).toBe(1);
    expect(s.capacity).toBe(DEFAULTS.capacity);
  });

  it("will not let the delay outlast the interruption", () => {
    // Four months of delay in a three-month interruption describes nothing.
    expect(readScenario(q("months=3&delay=9")).delay).toBe(2);
    expect(readScenario(q("months=1&delay=5")).delay).toBe(0);
  });
});

describe("writeScenario", () => {
  it("writes nothing for an untouched scenario", () => {
    const out = writeScenario(q("commodity=wheat&geo=EGY"), DEFAULTS);
    expect(out.toString()).toBe("commodity=wheat&geo=EGY");
  });

  it("keeps the surrounding query intact", () => {
    const out = writeScenario(q("commodity=wheat&geo=EGY"), { ...DEFAULTS, stop: 80 });
    expect(out.get("commodity")).toBe("wheat");
    expect(out.get("geo")).toBe("EGY");
    expect(out.get("stop")).toBe("80");
  });

  it("drops a value that returns to its default", () => {
    const out = writeScenario(q("commodity=wheat&stop=80"), DEFAULTS);
    expect(out.has("stop")).toBe(false);
  });

  it("round-trips whatever it writes", () => {
    const s = { stop:65, months:11, replacement:15, capacity:90, delay:4, compound:true, supplier:"UKR" };
    expect(readScenario(writeScenario(q(""), s))).toEqual(s);
  });
});
