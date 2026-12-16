import { describe, it, expect } from "vitest";
import { buildMatrix, topFiveShare, leaningOnOne, medianCover, type Product } from "../src/lib/matrix";

const exp = (...n: number[]) => Object.fromEntries(n.map((exports_t, i) => ["E"+i, { exports_t }]));
const flow = (value: number) => ({ year: 2024, supplier_year: 2024,
  suppliers: [{share_pct: value}], supplier_coverage_pct: 100 });
const importers = (n: number, share: number, months: number): Product["countries"] =>
  Object.fromEntries(Array.from({ length: n }, (_, i) =>
    [`C${i}`, { imports_t: 100, ...flow(share), estimated_cover_months: months }]));

describe("topFiveShare", () => {
  it("is the five largest sellers over the whole", () => {
    // 50+30+10+5+4 = 99 of 100
    expect(topFiveShare({ name: "x", countries: exp(50, 30, 10, 5, 4, 1) }))
      .toBeCloseTo(99, 5);
  });

  it("is null when fewer than five sellers reported", () => {
    expect(topFiveShare({ name: "x", countries: exp(50, 30, 10, 5) })).toBeNull();
  });
});

describe("leaningOnOne", () => {
  it("counts importers whose largest partner supplies half or more", () => {
    const countries = { ...importers(3, 80, 2), ...Object.fromEntries(
      Array.from({ length: 7 }, (_, i) => [`D${i}`, { imports_t: 50, ...flow(10), estimated_cover_months: 2 }])) };
    expect(leaningOnOne({ name: "x", countries })).toBeCloseTo(30, 5);
  });

  it("ignores countries that import nothing", () => {
    const countries = { A: { imports_t: 0, ...flow(99) }, ...importers(5, 10, 1) };
    expect(leaningOnOne({ name: "x", countries })).toBe(0);
  });

  it("is null on too few importers to mean anything", () => {
    expect(leaningOnOne({ name: "x", countries: importers(4, 90, 1) })).toBeNull();
  });
});

describe("medianCover", () => {
  it("is the middle value among importers reporting stocks", () => {
    const c: Product["countries"] = {
      a: { imports_t: 1, estimated_cover_months: 1 },
      b: { imports_t: 1, estimated_cover_months: 2 },
      c: { imports_t: 1, estimated_cover_months: 3 },
      d: { imports_t: 1, estimated_cover_months: 4 },
      e: { imports_t: 1, estimated_cover_months: 9 },
    };
    expect(medianCover({ name: "x", countries: c })).toBe(3);
  });
});

it("uses every exporter, including those below the displayed twelve", () => {
  const countries = exp(...Array(20).fill(10));
  const product = { name: "food", countries, exporters: Object.values(countries).slice(0,12) };
  expect(topFiveShare(product)).toBe(25);
});

it("excludes missing and off-year flows and distinguishes coverage from partner share", () => {
  const countries = { ...importers(5, 40, 2), old: { imports_t: 5, ...flow(90), supplier_year: 2023 },
    missing: { imports_t: 5, supplier_coverage_pct: 100 },
    split: { imports_t: 5, ...flow(90), suppliers: [{share_pct: 49}, {share_pct: 51}] } };
  expect(leaningOnOne({name: "food", countries})).toBeCloseTo(100/6);
});

it("averages the two middle months for an even number of importers", () => {
  const countries = { ...importers(3, 20, 2), ...Object.fromEntries([1,2,3].map(i =>
    ["X"+i, { imports_t: 10, estimated_cover_months: 6 }])) };
  expect(medianCover({ name: "food", countries })).toBe(4);
});

describe("the matrix", () => {
  const products: Record<string, Product> = {
    tight: { name: "Tight", countries: { ...exp(60, 20, 10, 5, 4, 1), ...importers(10, 80, 0.5) } },
    middle: { name: "Middle", countries: { ...exp(30, 20, 15, 10, 5, 20), ...importers(10, 40, 3) } },
    wide: { name: "Wide", countries: { ...exp(12, 11, 10, 10, 9, 48), ...importers(10, 10, 9) } },
  };
  const foods = [{ id: "tight", name: "Tight" }, { id: "middle", name: "Middle" }, { id: "wide", name: "Wide" }];

  it("reports a figure for every food on every buffer", () => {
    const rows = buildMatrix(products, foods);
    expect(rows.map(r => r.id)).toEqual(["sellers", "buyers", "stocks"]);
    for (const r of rows) for (const f of foods) expect(r.cells[f.id].value).toBeTruthy();
  });

  it("gives no composite score and no risk verdict", () => {
    // The point of departure from the dashboards this borrows its shape from:
    // a hidden weighting that prints one word is what hides the exception.
    const rows = buildMatrix(products, foods);
    expect(rows.find(r => /overall|score|total/i.test(r.buffer))).toBeUndefined();
    const words = rows.flatMap(r => Object.values(r.cells).map(c => c.value ?? ""));
    expect(words.some(w => /low|moderate|high|risk/i.test(w))).toBe(false);
  });

  it("marks the thin end of each buffer, in the right direction", () => {
    const rows = buildMatrix(products, foods);
    const sellers = rows[0].cells, stocks = rows[2].cells;
    expect(sellers.tight.thin).toBe(true);   // most concentrated sellers
    expect(sellers.wide.thin).toBe(false);
    expect(stocks.tight.thin).toBe(true);    // least cover
    expect(stocks.wide.thin).toBe(false);
  });

  it("says nothing rather than guessing when a food reported too little", () => {
    const thin = { ...products, sparse: { name: "Sparse", countries: exp(1, 2) } };
    const rows = buildMatrix(thin, [...foods, { id: "sparse", name: "Sparse" }]);
    for (const r of rows) {
      expect(r.cells.sparse.value).toBeNull();
      expect(r.cells.sparse.thin).toBe(false);
    }
  });

  it("does not mark anything thin when too few foods reported", () => {
    const rows = buildMatrix(
      { a: products.tight, b: { name: "B", countries: exp(1) } },
      [{ id: "a", name: "A" }, { id: "b", name: "B" }]);
    expect(Object.values(rows[0].cells).some(c => c.thin)).toBe(false);
  });
});
