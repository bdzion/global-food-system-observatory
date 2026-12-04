/* What acting early is worth, and who it is worth it to.
 *
 * The rest of this site measures the physical side of an interruption: how
 * many tonnes go missing and how many a buyer could source elsewhere. That is
 * where most stress-testing work stops. It does not answer the question a
 * finance ministry actually asks, which is what acting earlier would save and
 * who would capture the saving.
 *
 * This module adds the economic half. Every term in it is an assumption, not
 * an observation, with one exception: the benchmark price comes from the
 * published series this site already carries. The assumptions are the user's
 * to set and the interface shows them as such. Nothing here is a forecast.
 *
 * Two properties matter more than the arithmetic:
 *
 *   * `net` can be negative. Acting early is not always worth it, and a tool
 *     that cannot say so is not worth believing. Independent reviews of
 *     anticipatory action report benefit-cost ratios that are sometimes near
 *     unity, and a model that always returns a favourable number would be
 *     contradicting its own evidence base.
 *
 *   * The saving is split by who bears it, and the split is usually
 *     uncomfortable. The public purse carries the cost of acting early while
 *     households capture most of the benefit. That mismatch is a standing
 *     explanation for why anticipatory action stays under one per cent of
 *     humanitarian assistance, and it should be visible rather than buried in
 *     a single net figure.
 */

/** Tonnes from the physical model: what was sourced, and what was not. */
export interface Tonnes {
  replacedT: number;
  shortT: number;
}

export interface Inputs {
  /** Outcome of acting as soon as the interruption starts. */
  early: Tonnes;
  /** Outcome of waiting before acting. */
  late: Tonnes;
  /** Published benchmark price for this food, US$ per tonne. The one observed input. */
  benchmarkUsdPerT: number;
  /** Markup over the benchmark when buying ahead of the disruption, per cent. */
  earlyPremiumPct: number;
  /** Markup when buying into a market that already knows about the disruption, per cent. */
  latePremiumPct: number;
  /** Cost of a tonne that never arrives: higher prices, substitution, reduced intake. */
  shortfallUsdPerT: number;
  /** Cost of being ready to act early, per tonne secured: storage, holding, administration. */
  readinessUsdPerT: number;
}

export interface Side {
  replacedT: number;
  shortT: number;
  procurementUsd: number;
  shortfallUsd: number;
  readinessUsd: number;
  totalUsd: number;
}

export interface Result {
  early: Side;
  late: Side;
  /** Positive means acting early costs less than waiting. Negative means it does not. */
  netUsd: number;
  /** Who gains (positive) or pays (negative) by acting early rather than waiting. */
  byPayer: { buyer: number; households: number; publicPurse: number };
  /** Net saving when the shortfall cost is at the low and high end of its range. */
  band: { lowUsd: number; highUsd: number };
}

/** How far either side of the stated shortfall cost the band is drawn.
 *  Halving and doubling is a declared convention, not an estimated interval. */
export const BAND_FACTOR = 2;

function side(t: Tonnes, price: number, premiumPct: number, shortfall: number, readiness: number): Side {
  const procurementUsd = t.replacedT * price * (1 + premiumPct / 100);
  const shortfallUsd = t.shortT * shortfall;
  return {
    replacedT: t.replacedT,
    shortT: t.shortT,
    procurementUsd,
    shortfallUsd,
    readinessUsd: readiness,
    totalUsd: procurementUsd + shortfallUsd + readiness,
  };
}

function net(i: Inputs): { early: Side; late: Side; netUsd: number } {
  // Acting early carries the readiness cost; waiting does not, which is
  // precisely why waiting is attractive until the shortfall arrives.
  const readiness = i.early.replacedT * i.readinessUsdPerT;
  const early = side(i.early, i.benchmarkUsdPerT, i.earlyPremiumPct, i.shortfallUsdPerT, readiness);
  const late = side(i.late, i.benchmarkUsdPerT, i.latePremiumPct, i.shortfallUsdPerT, 0);
  return { early, late, netUsd: late.totalUsd - early.totalUsd };
}

export function avoidable(i: Inputs): Result {
  const { early, late, netUsd } = net(i);

  const low = net({ ...i, shortfallUsdPerT: i.shortfallUsdPerT / BAND_FACTOR }).netUsd;
  const high = net({ ...i, shortfallUsdPerT: i.shortfallUsdPerT * BAND_FACTOR }).netUsd;

  return {
    early,
    late,
    netUsd,
    byPayer: {
      // The buyer often pays MORE by acting early: it procures tonnes that,
      // by waiting, it would simply have gone without.
      buyer: late.procurementUsd - early.procurementUsd,
      households: late.shortfallUsd - early.shortfallUsd,
      publicPurse: -early.readinessUsd,
    },
    band: { lowUsd: Math.min(low, high), highUsd: Math.max(low, high) },
  };
}

/** The delay at which acting early stops paying, or null if the answer never
 *  changes across the interruption. The framework asks for the thresholds and
 *  windows in which timing changes the outcome; this locates one.
 *
 *  `tonnesAfter` comes from the physical model, so the sweep uses the same
 *  arithmetic the rest of the page does rather than a second copy of it. */
export function breakEvenDelay(
  i: Omit<Inputs, "late">,
  tonnesAfter: (delayMonths: number) => Tonnes,
  months: number,
  steps = 48,
): number | null {
  const at = (d: number) => avoidable({ ...i, late: tonnesAfter(d) }).netUsd;
  // Waiting for no time at all can be worth exactly nothing, so a zero is not
  // a side to cross from. The baseline is the first held share that has a
  // sign at all; the answer is the first one that disagrees with it.
  let baseline = 0;
  for (let s = 0; s <= steps; s++) {
    const d = (s / steps) * months;
    const sign = Math.sign(at(d));
    if (sign === 0) continue;
    if (baseline === 0) {
      baseline = sign;
      continue;
    }
    if (sign !== baseline) return d;
  }
  return null;
}
