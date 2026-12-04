/* Where El Niño and La Niña stand, read from NOAA's own definition.
 *
 * The site already carried this series and drew it as an unlabelled line, so a
 * reader could see a number rising without being told what it meant. That is a
 * waste of the one signal in food-system monitoring that arrives with months
 * of warning rather than weeks.
 *
 * The rules below are NOAA's, not ours. The Climate Prediction Center adopted
 * the Relative Oceanic Niño Index in February 2026 in place of the older ONI,
 * and was explicit that the thresholds and definitions did not change with it:
 * a three-month running mean at or beyond ±0.5 °C marks conditions, and an
 * episode requires five consecutive overlapping three-month periods.
 *
 * The strength words are a separate matter and are handled more carefully.
 * They are the bands long used alongside the ONI and are conventional rather
 * than part of the formal definition, so the interface says so rather than
 * presenting "very strong" as an official designation. */

export interface Reading {
  period: string;
  season: string;
  value: number;
}

export type Phase = "el_nino" | "la_nina" | "neutral";

export interface Status {
  latest: Reading;
  phase: Phase;
  /** Consecutive three-month periods, ending at the latest, beyond ±0.5. */
  run: number;
  /** NOAA requires five overlapping periods before calling an episode. */
  episode: boolean;
  /** Conventional magnitude band. Not part of NOAA's formal definition. */
  strength: "weak" | "moderate" | "strong" | "very strong" | null;
  /** Change over the three most recent readings, in °C. */
  trend: number | null;
  rising: boolean;
}

export const THRESHOLD = 0.5;
export const EPISODE_PERIODS = 5;

/** Bands conventionally used alongside the Niño 3.4 indices. Presented as a
 *  convention, never as an official classification. */
function band(v: number): Status["strength"] {
  const a = Math.abs(v);
  if (a < THRESHOLD) return null;
  if (a < 1.0) return "weak";
  if (a < 1.5) return "moderate";
  if (a < 2.0) return "strong";
  return "very strong";
}

export function ensoStatus(series: Reading[]): Status | null {
  const clean = series.filter(r => r && Number.isFinite(r.value));
  if (clean.length === 0) return null;
  const latest = clean[clean.length - 1];

  const phase: Phase =
    latest.value >= THRESHOLD ? "el_nino" : latest.value <= -THRESHOLD ? "la_nina" : "neutral";

  // Count back while the sign and the threshold both hold. A run that crosses
  // zero is two runs, not one, so the direction has to match as well.
  let run = 0;
  if (phase !== "neutral") {
    const warm = phase === "el_nino";
    for (let i = clean.length - 1; i >= 0; i--) {
      const v = clean[i].value;
      if (warm ? v >= THRESHOLD : v <= -THRESHOLD) run++;
      else break;
    }
  }

  const recent = clean.slice(-3);
  const trend = recent.length === 3 ? recent[2].value - recent[0].value : null;

  return {
    latest,
    phase,
    run,
    episode: run >= EPISODE_PERIODS,
    strength: band(latest.value),
    trend,
    rising: trend != null && Math.abs(recent[2].value) > Math.abs(recent[0].value),
  };
}

export const PHASE_WORDS: Record<Phase, string> = {
  el_nino: "El Niño",
  la_nina: "La Niña",
  neutral: "Neither El Niño nor La Niña",
};
