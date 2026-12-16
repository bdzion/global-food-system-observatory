/**
 * The buffers for several foods, side by side.
 *
 * Borrowed in shape from the risk matrices decision-makers already read, and
 * deliberately not in substance. Those collapse a column of indicators into
 * one score and print a word — low, moderate, high — against it. The weights
 * that produce the word are not on the page, and an overall "low" can sit
 * above a cell that says high, which is the aggregation hiding the exception
 * that matters.
 *
 * So this grid reports what each buffer measures and leaves the judgement to
 * the reader. There is no composite row, no risk word, and a buffer with no
 * figure says so rather than being filled in or scored around.
 */

export interface Cell {
  /** The figure, formatted for reading. Null when nothing was reported. */
  value: string | null;
  /** The number behind it, for sorting and for the bar. Null when absent. */
  n: number | null;
  /** True where this buffer is thinner than the others on the same row. */
  thin: boolean;
  /** Why the cell reads as it does, for the title attribute. */
  note: string;
}

export interface Row {
  id: string;
  buffer: string;
  asks: string;
  /** Which direction counts as thin, for the reader and for the test. */
  thinWhen: string;
  cells: Record<string, Cell>;
}

export interface Food { id: string; name: string }

interface CountryRow {
  imports_t?: number | null;
  exports_t?: number | null;
  estimated_cover_months?: number | null;
  year?: number;
  supplier_year?: number | null;
  suppliers?: { share_pct: number }[];
}
export interface Product {
  name: string;
  year?: number | null;
  countries: Record<string, CountryRow>;
}

const pct = (n: number) => `${Math.round(n)}%`;

/** Share of recorded exports held by the largest five sellers. */
export function topFiveShare(p: Product): number | null {
  // The separate exporters list is truncated to the leading twelve countries.
  const rows = Object.values(p.countries).map(e => e.exports_t)
    .filter((n): n is number => n != null && Number.isFinite(n) && n > 0);
  if (rows.length < 5) return null;
  const sorted = [...rows].sort((a, b) => b - a);
  const total = sorted.reduce((a, b) => a + b, 0);
  if (total <= 0) return null;
  return (sorted.slice(0, 5).reduce((a, b) => a + b, 0) / total) * 100;
}

/** Share of importing countries taking at least half their supply from one partner. */
export function leaningOnOne(p: Product): number | null {
  const shares = Object.values(p.countries).filter(c =>
    (c.imports_t ?? 0) > 0 && c.supplier_year != null && c.supplier_year === c.year)
    .map(c => Math.max(...(c.suppliers ?? []).map(s => s.share_pct)))
    .filter(n => Number.isFinite(n) && n >= 0 && n <= 100);
  if (shares.length < 5) return null;
  return 100 * shares.filter(n => n >= 50).length / shares.length;
}

/** Median months of cover among importers that report stocks. */
export function medianCover(p: Product): number | null {
  const months = Object.values(p.countries)
    .filter(c => (c.imports_t ?? 0) > 0)
    .map(c => c.estimated_cover_months)
    .filter((n): n is number => n != null && Number.isFinite(n))
    .sort((a, b) => a - b);
  if (months.length < 5) return null;
  const mid = Math.floor(months.length / 2);
  return months.length % 2 ? months[mid] : (months[mid-1] + months[mid]) / 2;
}

/**
 * Mark the thinnest third of the foods on a row, and only where enough of
 * them reported a figure to make "thinnest" mean anything.
 */
function markThin(cells: Record<string, Cell>, worseIsHigher: boolean): void {
  const have = Object.values(cells).filter(c => c.n != null);
  if (have.length < 3) return;
  const ns = have.map(c => c.n as number).sort((a, b) => a - b);
  const count = Math.ceil(ns.length / 3);
  const cut = worseIsHigher ? ns[ns.length-count] : ns[count-1];
  if (ns[0] === ns[ns.length-1]) return;
  for (const c of have) {
    const n = c.n as number;
    c.thin = worseIsHigher ? n >= cut : n <= cut;
  }
}

export function buildMatrix(products: Record<string, Product>, foods: Food[]): Row[] {
  const pick = <T,>(f: (p: Product) => T | null) =>
    Object.fromEntries(foods.map(x => [x.id, f(products[x.id])] as const));

  const rows: Row[] = [];

  const five = pick(topFiveShare);
  rows.push({
    id: "sellers", buffer: "Who sells it",
    asks: "Share of recorded exports from the five largest sellers",
    thinWhen: "A higher share means fewer places to turn if one stops.",
    cells: Object.fromEntries(foods.map(f => [f.id, {
      value: five[f.id] == null ? null : pct(five[f.id] as number),
      n: five[f.id] as number | null, thin: false,
      note: "Share of recorded exports held by the five largest sellers.",
    }])),
  });

  const one = pick(leaningOnOne);
  rows.push({
    id: "buyers", buffer: "Buyers' alternatives",
    asks: "Share of importers getting at least half of observed flows from one partner",
    thinWhen: "A higher share means more buyers rely heavily on one partner.",
    cells: Object.fromEntries(foods.map(f => [f.id, {
      value: one[f.id] == null ? null : pct(one[f.id] as number),
      n: one[f.id] as number | null, thin: false,
      note: "Importing countries whose largest partner supplies half or more.",
    }])),
  });

  const cover = pick(medianCover);
  rows.push({
    id: "stocks", buffer: "What is held in store",
    asks: "Median months of cover among importers that report stocks",
    thinWhen: "Fewer months means less time before a gap is felt.",
    cells: Object.fromEntries(foods.map(f => [f.id, {
      value: cover[f.id] == null ? null : `${(cover[f.id] as number).toFixed(1)} mo`,
      n: cover[f.id] as number | null, thin: false,
      note: "Median estimated months of cover among importers reporting stocks.",
    }])),
  });

  markThin(rows[0].cells, true);
  markThin(rows[1].cells, true);
  markThin(rows[2].cells, false);
  return rows;
}
