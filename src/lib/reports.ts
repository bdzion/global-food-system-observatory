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
