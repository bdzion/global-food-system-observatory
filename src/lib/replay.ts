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

export interface Case {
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
