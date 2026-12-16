import type { CommodityRelease } from "./commodities";

export const measures = {
  gross_import_share_pct: { label: "Share bought abroad", unit: "%", note: "Imports divided by production plus imports minus exports. Re-exports can push the share above 100%." },
  supplier_hhi: { label: "Supplier concentration", unit: "", note: "The index runs from 0 to 1. A value close to 1 means most recorded imports came from a single supplier. The year shown is the year of the supplier records." },
  estimated_cover_months: { label: "Estimated stock cover", unit: " mo", note: "Estimated opening stocks in months of average supply. Some foods have no usable stock estimate." },
  imports_t: { label: "Imports in tonnes", unit: " t", note: "Recorded imports by weight. A large volume alone tells us little about dependence on foreign suppliers." },
} as const;
export type Measure = keyof typeof measures;

export function countryMeasures(products: CommodityRelease["products"], geo: string, metric: Measure) {
  return Object.entries(products).map(([id,p]) => {
    const row = p.countries[geo];
    const year = metric === "supplier_hhi" ? row?.supplier_year : row?.year;
    const n = row?.[metric];
    const value = year != null && typeof n === "number" && Number.isFinite(n) && n >= 0 ? n : null;
    return {id, name:p.name, value, year};
  }).sort((a,b) => (b.value ?? -1) - (a.value ?? -1) || a.name.localeCompare(b.name));
}

export function countryOptions(data: CommodityRelease) {
  const countries = new Map(Object.entries(data.country_names || {}));
  if (!countries.size) for (const p of Object.values(data.products)) {
    for (const row of Object.values(p.countries)) countries.set(row.iso3, row.name);
  }
  return [...countries].sort((a,b) => a[1].localeCompare(b[1]));
}
