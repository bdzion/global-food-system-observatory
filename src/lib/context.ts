import { href, type Route } from "./router";

const STORAGE = "gfso.commodity-context.v1";
export type Selection = { commodity: string; geo: string };

export function selection(query: URLSearchParams): Selection {
  let saved: Partial<Selection> = {};
  try { saved = JSON.parse(localStorage.getItem(STORAGE) || "{}") || {}; }
  catch { /* URLs also work with browser storage disabled. */ }
  const food = query.get("commodity") || saved.commodity;
  const country = query.get("geo") || saved.geo;
  return {
    commodity: food && /^[a-z_]+$/.test(food) ? food : "wheat",
    geo: country && /^[A-Z]{3}$/.test(country) ? country : "global",
  };
}

export function choose(route: Route, value: Selection, extras: Record<string, string> = {}) {
  try { localStorage.setItem(STORAGE, JSON.stringify(value)); } catch { /* optional */ }
  const q = { ...Object.fromEntries(route.query), ...value, ...extras };
  window.history.replaceState(null, "", href(route.page, route.id, q));
  window.dispatchEvent(new Event("gfso-context"));
}
