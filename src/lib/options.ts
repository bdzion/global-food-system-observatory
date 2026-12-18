import type { CommodityRelease } from "./commodities";

/* Which foods and countries to offer in the pickers.
 *
 * A reader who picks a food the selected country has no figures for gets an
 * empty panel and no explanation. Sorting each menu by whether figures exist,
 * and saying how many do, answers that before the click rather than after it.
 *
 * Nothing is removed from a menu. Filtering both menus against each other can
 * strand a reader: pick a food carried by few countries and every other
 * country disappears, with no way back except guessing which control to reset.
 * The entries without figures are kept in a second, labelled group instead, so
 * every option stays reachable and the grouping still carries the warning.
 */

export interface Choice { id: string; name: string }
export interface Menu {
  /** Options with figures for the other control's current value. */
  withData: Choice[];
  /** The rest, still selectable, shown under their own label. */
  withoutData: Choice[];
  /** "24 of 25 foods have figures for Haiti", or null when nothing is filtered. */
  note: string | null;
}

const byName = (a: Choice, b: Choice) => a.name.localeCompare(b.name);

function split(all: Choice[], has: (id: string) => boolean, note: (n: number, total: number) => string): Menu {
  const withData = all.filter(c => has(c.id)).sort(byName);
  const withoutData = all.filter(c => !has(c.id)).sort(byName);
  // With nothing missing the note would say "25 of 25", which tells the reader
  // nothing they cannot see and adds a line to every view.
  return { withData, withoutData, note: withoutData.length ? note(withData.length, all.length) : null };
}

/** Foods, marked by whether the selected country has figures for them. */
export function foodMenu(data: CommodityRelease | null, geo: string, countryName: string): Menu {
  const all: Choice[] = Object.entries(data?.products ?? {}).map(([id, p]) => ({ id, name: p.name }));
  if (geo === "global") return { withData: all.sort(byName), withoutData: [], note: null };
  return split(all, id => Boolean(data?.products[id]?.countries[geo]),
    (n, total) => `${n} of ${total} foods have country figures for ${countryName}.`);
}

/** Countries, marked by whether the selected food has figures for them. */
export function countryMenu(data: CommodityRelease | null, commodity: string, foodName: string): Menu {
  const names = data?.country_names ?? {};
  const all: Choice[] = Object.entries(names).map(([id, name]) => ({ id, name }));
  const product = commodity === "all" ? null : data?.products[commodity];
  if (!product) return { withData: all.sort(byName), withoutData: [], note: null };
  return split(all, id => Boolean(product.countries[id]),
    (n, total) => `${n} of ${total} countries have figures for ${foodName.toLowerCase()}.`);
}
