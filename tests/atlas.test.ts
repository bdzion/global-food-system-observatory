import { describe, expect, it } from "vitest";
import { binIndex, limitsFor, measurement, METRICS } from "../src/lib/atlas";

describe("trade atlas", () => {
  it("distinguishes missing figures, observed zeros and re-exports", () => {
    const cuts = METRICS.gross_import_share_pct.cuts;
    expect(binIndex(null, cuts)).toBe(-1);
    expect(binIndex(undefined, cuts)).toBe(-1);
    expect(binIndex(NaN, cuts)).toBe(-1);
    expect(binIndex(0, cuts)).toBe(0);
    expect(binIndex(20, cuts)).toBe(0);
    expect(binIndex(20.1, cuts)).toBe(1);
    expect(binIndex(151, cuts)).toBe(4);
    expect(measurement(0, "imports_t")).toBe("0 t");
    expect(measurement(null, "imports_t")).toBe("No figure");
    expect(measurement(123.4, "gross_import_share_pct")).toBe("123.4%");
  });

  it("keeps fixed breaks comparable across foods and removes duplicate quantiles", () => {
    expect(limitsFor("imports_t","fixed",[0,2])).toEqual(limitsFor("imports_t","fixed",[10,20]));
    expect(limitsFor("exports_t","relative",[0,100])).toEqual([20,40,60,80]);
    expect(limitsFor("exports_t","quantile",[1,1,1,2,2])).toEqual([1]);
    expect(limitsFor("production_t","quantile",[0,0,0])).toEqual([]);
    expect(binIndex(0, [])).toBe(0);
  });
});
