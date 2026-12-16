export const METRICS = {
  imports_t: { label: "Imports", unit: "t", cuts: [10000, 100000, 1000000, 5000000] },
  exports_t: { label: "Exports", unit: "t", cuts: [10000, 100000, 1000000, 5000000] },
  production_t: { label: "Production", unit: "t", cuts: [100000, 1000000, 5000000, 20000000] },
  gross_import_share_pct: { label: "Import share", unit: "%", cuts: [20, 40, 60, 80] },
  supplier_hhi: { label: "Supplier concentration", unit: "HHI", cuts: [.2, .4, .6, .8] },
  estimated_cover_months: { label: "Estimated stock cover", unit: "months", cuts: [1, 3, 6, 12] },
};
export type Metric = keyof typeof METRICS;
export const metrics = Object.keys(METRICS) as Metric[];
export const observed = (n: number | undefined | null): n is number =>
  n != null && Number.isFinite(n) && n >= 0;

export function limitsFor(metric: Metric, scale: string, values: number[]) {
  const sorted = values.filter(observed).sort((a, b) => a - b);
  if (!sorted.length || scale === "fixed") return METRICS[metric].cuts;
  const max = sorted[sorted.length - 1];
  const cuts = [1,2,3,4].map(i => scale === "quantile"
    ? sorted[Math.ceil(i * sorted.length / 5) - 1]
    : i * max / 5);
  return [...new Set(cuts)].filter(n => n < max);
}

export function binIndex(n: number | null | undefined, cuts: number[]) {
  if (!observed(n)) return -1;
  const index = cuts.findIndex(limit => n <= limit);
  return index < 0 ? cuts.length : index;
}

export function measurement(value: number | null | undefined, metric: Metric) {
  if (!observed(value)) return "No figure";
  const { unit } = METRICS[metric];
  return value.toLocaleString("en-CA", { maximumFractionDigits: 3 }) +
    (unit === "HHI" ? "" : unit === "%" ? "%" : " " + unit);
}
