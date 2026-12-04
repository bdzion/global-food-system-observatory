import { describe, it, expect } from "vitest";
import { viewLabel, changeLabel, announcement } from "../src/lib/viewLabel";

const v = (commodity: string, geo: string, product: string, country: string) =>
  ({ commodity, geo, product, country });

const wheatGlobal = v("wheat", "global", "Wheat grain", "Global");
const wheatEgypt = v("wheat", "EGY", "Wheat grain", "Egypt");
const maizeEgypt = v("maize", "EGY", "Maize grain", "Egypt");

describe("viewLabel", () => {
  it("names the food and the place", () => {
    expect(viewLabel(wheatEgypt)).toBe("Wheat grain for Egypt");
  });
});

describe("changeLabel", () => {
  it("is silent on first render, with nothing to compare against", () => {
    expect(changeLabel(null, wheatEgypt)).toBeNull();
  });

  it("is silent when nothing actually changed", () => {
    // Re-renders are frequent; the live region must not repeat itself.
    expect(changeLabel(wheatEgypt, { ...wheatEgypt })).toBeNull();
  });

  it("names a country change by its old and new value", () => {
    expect(changeLabel(wheatGlobal, wheatEgypt))
      .toBe("Country changed from Global to Egypt.");
  });

  it("names a food change by its old and new value", () => {
    expect(changeLabel(wheatEgypt, maizeEgypt))
      .toBe("Food changed from Wheat grain to Maize grain.");
  });

  it("reports a simultaneous change as one sentence, not two", () => {
    expect(changeLabel(wheatGlobal, maizeEgypt))
      .toBe("Now showing Maize grain for Egypt, changed from Wheat grain for Global.");
  });
});

describe("announcement", () => {
  it("states the view when there is no prior view", () => {
    expect(announcement(null, wheatEgypt)).toBe("Showing Wheat grain for Egypt.");
  });

  it("states the change when there is one", () => {
    expect(announcement(wheatGlobal, wheatEgypt))
      .toBe("Country changed from Global to Egypt.");
  });
});
