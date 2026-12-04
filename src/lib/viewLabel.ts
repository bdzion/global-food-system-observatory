/**
 * What the reader is looking at, and what just changed.
 *
 * Changing a country or a food re-renders the page in well under a second,
 * which is fast enough that the change can pass unnoticed: nothing moves in
 * the corner of the eye, and assistive technology is told nothing at all.
 * These helpers build one sentence that names the current view and one that
 * names the change, so the page can state both instead of leaving the reader
 * to infer them from figures that quietly differ.
 */

export interface View { commodity: string; geo: string; }
export interface Names { product: string; country: string; }

/** "Maize for Egypt" — what is on screen now. */
export function viewLabel(n: Names): string {
  return `${n.product} for ${n.country}`;
}

/**
 * "Country changed from Nigeria to Egypt." Null when nothing changed, so the
 * live region stays silent rather than repeating itself on every render.
 * Both changing at once is reported as one sentence, not two.
 */
export function changeLabel(
  before: (View & Names) | null,
  after: View & Names,
): string | null {
  if (!before) return null;
  const food = before.commodity !== after.commodity;
  const place = before.geo !== after.geo;
  if (!food && !place) return null;
  if (food && place) {
    return `Now showing ${after.product} for ${after.country}, changed from ${before.product} for ${before.country}.`;
  }
  if (food) return `Food changed from ${before.product} to ${after.product}.`;
  return `Country changed from ${before.country} to ${after.country}.`;
}

/** The whole announcement: what changed, then what is now on screen. */
export function announcement(
  before: (View & Names) | null,
  after: View & Names,
): string {
  const change = changeLabel(before, after);
  return change ?? `Showing ${viewLabel(after)}.`;
}
