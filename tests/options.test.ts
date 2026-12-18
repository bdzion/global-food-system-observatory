import { describe, expect, it } from "vitest";
import type { CommodityRelease } from "../src/lib/commodities";
import { countryMenu, foodMenu } from "../src/lib/options";

const data = {
  country_names: { CAN: "Canada", BGD: "Bangladesh", TUV: "Tuvalu" },
  products: {
    wheat:   { name: "Wheat",   countries: { CAN: {}, BGD: {} } },
    rice:    { name: "Rice",    countries: { BGD: {}, TUV: {} } },
    cassava: { name: "Cassava", countries: { BGD: {} } }
  }
} as unknown as CommodityRelease;

describe("what the pickers offer", () => {
  it("separates the foods a country has figures for from the rest", () => {
    const m = foodMenu(data, "CAN", "Canada");
    expect(m.withData.map(c => c.id)).toEqual(["wheat"]);
    expect(m.withoutData.map(c => c.id)).toEqual(["cassava", "rice"]);
    expect(m.note).toBe("1 of 3 foods have country figures for Canada.");
  });

  it("offers every food when the view is global", () => {
    const m = foodMenu(data, "global", "Global");
    expect(m.withData).toHaveLength(3);
    expect(m.withoutData).toHaveLength(0);
    expect(m.note).toBeNull();
  });

  it("says nothing when a country has figures for every food", () => {
    // Bangladesh carries all three. A "3 of 3" line would be noise.
    const m = foodMenu(data, "BGD", "Bangladesh");
    expect(m.withoutData).toHaveLength(0);
    expect(m.note).toBeNull();
  });

  it("separates the countries a food has figures for from the rest", () => {
    const m = countryMenu(data, "rice", "Rice");
    expect(m.withData.map(c => c.id)).toEqual(["BGD", "TUV"]);
    expect(m.withoutData.map(c => c.id)).toEqual(["CAN"]);
    expect(m.note).toBe("2 of 3 countries have figures for rice.");
  });

  it("offers every country when no single food is selected", () => {
    const m = countryMenu(data, "all", "All products");
    expect(m.withData).toHaveLength(3);
    expect(m.note).toBeNull();
  });

  // The reason the entries without figures are kept rather than dropped.
  it("never hides an option, so no selection can strand the reader", () => {
    const foods = foodMenu(data, "CAN", "Canada");
    const countries = countryMenu(data, "cassava", "Cassava");
    expect([...foods.withData, ...foods.withoutData]).toHaveLength(3);
    expect([...countries.withData, ...countries.withoutData]).toHaveLength(3);
  });

  it("keeps the current selection reachable when it has no figures", () => {
    // Cassava is absent from Canada; it must still appear somewhere in the menu
    // or the control would show a value its own options do not contain.
    const m = foodMenu(data, "CAN", "Canada");
    expect([...m.withData, ...m.withoutData].map(c => c.id)).toContain("cassava");
  });

  it("sorts both groups by name", () => {
    const m = countryMenu(data, "wheat", "Wheat");
    expect(m.withData.map(c => c.name)).toEqual(["Bangladesh", "Canada"]);
  });

  it("survives a release that has not loaded", () => {
    expect(foodMenu(null, "CAN", "Canada").withData).toEqual([]);
    expect(countryMenu(null, "wheat", "Wheat").withData).toEqual([]);
  });
});
