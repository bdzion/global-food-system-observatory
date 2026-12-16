/**
 * The "this week" count on the overview.
 *
 * The window runs back from the newest report in the release, not from the
 * reader's clock. Anchored to the clock, any release older than the window
 * counts zero reports and reads as "nothing is happening in the world" when
 * what it means is "this snapshot is old". Anchored to the data, the count
 * stays true and the returned date carries the staleness instead.
 */
export interface Published { published?: string | null; publisher?: string | null; }
export interface Window { newest: string; from: string; count: number; publishers: number; }

export const WINDOW_DAYS = 7;

export function reportWindow(
  reports: readonly Published[] | null | undefined,
  days = WINDOW_DAYS,
): Window | null {
  if (!reports || reports.length === 0) return null;
  let newest = "";
  for (const r of reports) {
    const d = r.published ?? "";
    if (d && d > newest) newest = d;
  }
  if (!newest) return null;
  const t = Date.parse(newest);
  if (!Number.isFinite(t)) return null;
  const from = new Date(t - days * 864e5).toISOString().slice(0, 10);
  const inWindow = reports.filter(r => (r.published ?? "") >= from);
  return {
    newest,
    from,
    count: inWindow.length,
    publishers: new Set(reports.map(r => r.publisher).filter(Boolean)).size,
  };
}

// The directory covers a subset of countries. Link only to monitored areas.
// FAO GIEWS directory checked on 16 December 2026.
const giewsCountries = new Set((
  "DZA EGY LBY MAR TUN BEN BFA CPV TCD CIV GMB GHA GIN GNB LBR MLI MRT NER NGA SEN SLE TGO "+
  "CMR CAF COG COD GNQ GAB BDI DJI ERI ETH KEN RWA SOM SSD SDN UGA TZA AGO BWA SWZ LSO MDG MWI MUS MOZ NAM ZAF ZMB ZWE "+
  "AFG BGD BTN KHM CHN PRK IND IDN LAO MYS MNG MMR NPL PAK PHL KOR LKA THA TLS VNM IRN IRQ JOR LBN SAU SYR TUR YEM "+
  "ARM AZE GEO KAZ KGZ TJK TKM UZB CUB DOM HTI CRI SLV GTM HND MEX NIC PAN ARG BOL BRA CHL COL ECU GUY PRY PER URY VEN BLR MDA RUS UKR"
).split(" "));

export function giewsLink(geo?: string) {
  const base = "https://www.fao.org/giews/countrybrief/";
  return geo && giewsCountries.has(geo)
    ? { country: true, url: base+"country.jsp?code="+geo }
    : { country: false, url: base+"index.jsp" };
}

export function reportStatus(available: boolean, run: number, failed: number, matches: number) {
  if (!available || run <= 0 || failed >= run) return "outage";
  if (!matches) return "no-match";
  return failed ? "partial" : "available";
}
