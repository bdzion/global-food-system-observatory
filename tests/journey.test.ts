import { describe, it, expect } from "vitest";
import { STAGES, ASIDES, stageOf, nextStage, prevStage } from "../src/lib/journey";

describe("the journey", () => {
  it("is numbered from one with no gaps", () => {
    expect(STAGES.map(s => s.n)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("names every page once", () => {
    const pages = STAGES.map(s => s.page);
    expect(new Set(pages).size).toBe(pages.length);
  });

  it("does not number the front door or the reference pages", () => {
    for (const p of ASIDES) expect(stageOf(p)).toBeNull();
  });

  it("links each stage to the next, and stops at the end", () => {
    expect(nextStage("system")?.page).toBe("commodities");
    expect(nextStage("briefs")).toBeNull();
    expect(prevStage("system")).toBeNull();
    expect(prevStage("commodities")?.page).toBe("system");
  });

  it("gives every stage a question and a reason the next one follows", () => {
    for (const s of STAGES) {
      expect(s.question.endsWith("?")).toBe(true);
      expect(s.gives.length).toBeGreaterThan(20);
      expect(s.leadsTo.length).toBeGreaterThan(20);
    }
  });

  it("covers every navigable page exactly once, between the path and the asides", () => {
    // If a page is added to the site and to neither list, the reader meets an
    // item with no place in the order.
    const all = [...STAGES.map(s => s.page), ...ASIDES];
    expect(new Set(all).size).toBe(all.length);
    expect(all.length).toBe(8);
  });
});
