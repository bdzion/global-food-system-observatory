/**
 * Reading a historical case as it stood on a chosen day.
 *
 * The rule is enforced twice on purpose. The pipeline refuses to ship a case
 * whose dates cannot support a point-in-time reading; this module decides
 * what the reader sees as they move the date. Both compare publication
 * dates and nothing else, so a record describing May stays hidden until the
 * day it was released.
 */

export type Track = "shock" | "buffer" | "response" | "price";
export type Kind = "projection" | "observation" | "constraint" | "policy" | "outcome";
export type Evidence = "observed" | "estimated" | "assumed" | "unknown";

export interface Source { publisher: string; title: string; url: string }

export interface Record {
  id: string;
  track: Track;
  kind: Kind;
  evidence: Evidence;
  occurred: string;
  published: string;
  published_verified: "exact" | "by";
  headline: string;
  detail: string;
  source: Source;
}

export type Outcome = "crisis" | "averted" | "held";

export interface Case {
  outcome: Outcome;
  attribution: "observed" | "inferred";
  interval_measures: string | null;
  case: string;
  title: string;
  geo: string;
  commodity: string;
  status: "evaluable" | "explanatory";
  opens: string;
  closes: string;
  question: string;
  caveat: string;
  records: Record[];
  interval_days: number | null;
  reading?: { publisher: string; title: string; url: string; note?: string }[];
}

export const TRACKS: Track[] = ["shock", "buffer", "response", "price"];

export const TRACK_LABEL:globalThis.Record<Track, string> = {
  shock: "The shock",
  buffer: "Buffers",
  response: "Response",
  price: "Prices",
};

/** Records a reader could have seen on `on`, oldest publication first. */
export function visibleOn(c: Case, on: string): Record[] {
  return c.records
    .filter(r => r.published <= on)
    .sort((a, b) => a.published.localeCompare(b.published) || a.id.localeCompare(b.id));
}

/** What is still to come, for the clearly-labelled reveal. */
export function hiddenOn(c: Case, on: string): Record[] {
  return c.records
    .filter(r => r.published > on)
    .sort((a, b) => a.published.localeCompare(b.published));
}

/** Every date on which the view changes: the only dates worth stepping to. */
export function publicationDates(c: Case): string[] {
  return [...new Set(c.records.map(r => r.published))].sort();
}

/** The next date on which something new becomes public, or null at the end. */
export function nextRelease(c: Case, on: string): string | null {
  return publicationDates(c).find(d => d > on) ?? null;
}

/** Clamp a date, however it arrived, into the case's own window. */
export function clampDate(c: Case, on: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(on)) return c.opens;
  if (on < c.opens) return c.opens;
  if (on > c.closes) return c.closes;
  return on;
}

/**
 * Where a reader should land: the first day anything was public. Opening on
 * the case's first calendar day shows an empty page, which looks broken
 * rather than instructive.
 */
export function defaultDate(c: Case): string {
  return publicationDates(c)[0] ?? c.opens;
}


export const OUTCOME_LABEL: globalThis.Record<Outcome, string> = {
  crisis: "Became a crisis",
  averted: "Warned and acted on early",
  held: "Buffers absorbed it",
};

/**
 * Intervals grouped by what they measure.
 *
 * Warning-to-outcome and warning-to-response are different quantities: one
 * is how long the evidence sat unused, the other how fast someone moved.
 * Putting them in one column would invite averaging them, so they are only
 * ever grouped.
 */
export function intervalsByMeaning(cases: Case[]): Map<string, Case[]> {
  const out = new Map<string, Case[]>();
  for (const c of cases) {
    if (c.interval_days === null || !c.interval_measures) continue;
    const list = out.get(c.interval_measures) ?? [];
    list.push(c);
    out.set(c.interval_measures, list);
  }
  return out;
}

/** Counts by outcome, for stating plainly what the set does and does not hold. */
export function outcomeCounts(cases: Case[]): globalThis.Record<Outcome, number> {
  const out = { crisis: 0, averted: 0, held: 0 };
  for (const c of cases) out[c.outcome] += 1;
  return out;
}

/**
 * Why no false-alert rate is reported, in the terms a reader can check.
 *
 * A rate needs a denominator: every occasion on which buffers looked thin,
 * gathered by a rule applied in advance, not a handful of episodes chosen
 * because they are instructive. These cases were chosen. Selecting them and
 * then reporting how often they turned into crises would measure the
 * selection, not the method.
 */
export const WHY_NO_RATE =
  "These cases were chosen, not sampled. A false-alert rate would need every " +
  "occasion on which buffers looked thin, gathered by a rule set in advance, " +
  "including the many that passed without incident and left no record worth " +
  "writing up. Counting how often a hand-picked set became a crisis would " +
  "measure the choosing.";


/** Where a date sits in the case window, 0 to 1, for the overview strip. */
export function positionOf(c: Case, iso: string): number {
  const a = Date.parse(c.opens), b = Date.parse(c.closes), t = Date.parse(iso);
  if (!(b > a)) return 0;
  return Math.min(1, Math.max(0, (t - a) / (b - a)));
}

/**
 * Records in the order they became public, which is the order a reader lived
 * through them. Grouping by track instead scatters the sequence across four
 * columns of unequal length and loses the one thing a replay is for.
 */
export function chronological(records: Record[]): Record[] {
  return [...records].sort(
    (a, b) => a.published.localeCompare(b.published) || a.id.localeCompare(b.id));
}

/** Days from one ISO date to the next, for the gaps between entries. */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
}
