/**
 * Scenario settings carried in the URL.
 *
 * Without this a reader can spend a minute building a scenario and have no
 * way to send it to a colleague, return to it, or get back to the one they
 * had a moment ago. The country and food were already in the query string;
 * the assumptions that do the actual work were not.
 *
 * Names are kept short because they sit in a shared link.
 */
export interface Scenario {
  stop: number;        // share of shipments lost, %
  months: number;      // how long the interruption lasts
  replacement: number; // share of the loss to replace, %
  capacity: number;    // ceiling on alternative supply, %
  delay: number;       // months before replacement begins
  compound: boolean;   // a poor harvest at the same time
  supplier: string;    // iso3 of the interrupted supplier
}

export const DEFAULTS: Scenario = {
  stop: 30, months: 6, replacement: 40, capacity: 20,
  delay: 2, compound: false, supplier: "",
};

const KEYS: Record<keyof Omit<Scenario, "compound" | "supplier">, [string, number, number]> = {
  stop: ["stop", 0, 100],
  months: ["months", 1, 12],
  replacement: ["repl", 0, 100],
  capacity: ["cap", 0, 100],
  delay: ["delay", 0, 12],
};

/** Clamp rather than reject: a hand-edited link should still open. */
function num(q: URLSearchParams, key: string, lo: number, hi: number, fallback: number): number {
  const raw = q.get(key);
  if (raw === null || raw.trim() === "") return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(hi, Math.max(lo, Math.round(n)));
}

export function readScenario(q: URLSearchParams): Scenario {
  const out = { ...DEFAULTS };
  for (const [field, [key, lo, hi]] of Object.entries(KEYS) as [keyof Scenario, [string, number, number]][]) {
    (out as Record<string, unknown>)[field] = num(q, key, lo, hi, DEFAULTS[field] as number);
  }
  out.compound = q.get("compound") === "1";
  out.supplier = (q.get("from") ?? "").toUpperCase().slice(0, 3);
  // A delay longer than the interruption describes nothing, so fold it back.
  out.delay = Math.min(out.delay, Math.max(0, out.months - 1));
  return out;
}

/**
 * Only non-default values are written, so an untouched page keeps the short
 * link it started with and a shared link shows what was actually changed.
 */
export function writeScenario(q: URLSearchParams, s: Scenario): URLSearchParams {
  const out = new URLSearchParams(q);
  for (const [field, [key]] of Object.entries(KEYS) as [keyof Scenario, [string, number, number]][]) {
    const v = s[field] as number;
    if (v === DEFAULTS[field]) out.delete(key); else out.set(key, String(v));
  }
  if (s.compound) out.set("compound", "1"); else out.delete("compound");
  if (s.supplier) out.set("from", s.supplier); else out.delete("from");
  return out;
}
