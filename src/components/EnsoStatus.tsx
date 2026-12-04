import { useEffect, useState } from "react";
import type { Release } from "../lib/types";
import { hasFile, readVerified } from "../lib/data";
import { monthWords } from "../lib/format";
import { ensoStatus, PHASE_WORDS, THRESHOLD, EPISODE_PERIODS, type Reading } from "../lib/enso";

/* El Niño and La Niña, told rather than plotted.
 *
 * Almost everything else this site watches gives days or weeks of notice. The
 * Pacific gives months, which makes it the one signal where acting early is
 * straightforwardly possible rather than a matter of cutting a decision fine.
 * That is the reason it is worth a panel of its own rather than a line on a
 * chart halfway down a page.
 *
 * The restraint matters as much as the prominence. A warm Pacific is not a
 * harvest failure anywhere in particular, and the historical pattern of which
 * regions get wetter or drier is not something this site measures. The panel
 * therefore reports the phase, its size and how long it has run, and then
 * stops and points at the organisations whose job the regional picture is. */

interface Payload {
  enso?: {
    status: string;
    name: string;
    url: string;
    unit: string;
    cadence: string;
    limitation: string;
    series: Reading[];
  };
}

const FILE = "api-evidence.json";

export function EnsoStatus({ release, compact = false }: { release: Release; compact?: boolean }) {
  const [data, setData] = useState<Payload | null>(null);

  useEffect(() => {
    if (!hasFile(release.manifest, FILE)) return;
    let stop = false;
    readVerified<Payload>(release.manifest, FILE)
      .then(v => { if (!stop) setData(v); })
      .catch(() => { /* The page works without it. */ });
    return () => { stop = true; };
  }, [release.manifest]);

  const enso = data?.enso;
  if (!enso || enso.status !== "available") return null;
  const s = ensoStatus(enso.series);
  if (!s) return null;

  const sign = s.latest.value > 0 ? "+" : "";
  const headline = s.episode
    ? `${PHASE_WORDS[s.phase]} conditions have lasted long enough to count as an episode`
    : s.phase === "neutral"
      ? "The Pacific is in neither phase"
      : `${PHASE_WORDS[s.phase]} conditions are present, but not yet a declared episode`;

  if (compact) {
    return (
      <article className="enso-chip">
        <strong>{sign}{s.latest.value.toFixed(2)} °C</strong>
        <span>
          {s.phase === "neutral"
            ? "The Pacific is in neither El Niño nor La Niña."
            : `${PHASE_WORDS[s.phase]}${s.episode ? ", now a declared episode" : " conditions"}, ${s.run} three-month period${s.run === 1 ? "" : "s"} running. `}
          <a href="#/watch">What this does and does not tell you</a>
        </span>
      </article>
    );
  }

  return (
    <section className="visual-panel">
      <h2>The Pacific: {PHASE_WORDS[s.phase]}</h2>
      <p className="reader-headline-small">{headline}.</p>

      <div className="reader-counts">
        <article>
          <strong>{sign}{s.latest.value.toFixed(2)} °C</strong>
          <span>
            latest reading, for the three months centred on{" "}
            {monthWords(s.latest.period)}
            {s.strength ? `. On the bands conventionally used with this index, that is ${s.strength}` : ""}.
          </span>
        </article>
        <article>
          <strong>{s.run}</strong>
          <span>
            consecutive three-month periods past {s.phase === "la_nina" ? "−" : "+"}
            {THRESHOLD} °C. NOAA counts {EPISODE_PERIODS} or more as an episode
            {s.episode ? ", so this one qualifies" : ", so this one does not yet"}.
          </span>
        </article>
        <article>
          <strong>{s.trend != null ? `${s.trend > 0 ? "+" : ""}${s.trend.toFixed(2)} °C` : "—"}</strong>
          <span>
            change over the last three readings. The index is{" "}
            {s.rising ? "still strengthening" : "no longer strengthening"}.
          </span>
        </article>
      </div>

      <p>
        {s.phase === "neutral" ? (
          <>
            With the Pacific in neither phase, this particular source of
            advance warning is quiet. That is not the same as calm: the other
            pressures on this page are unaffected by it.
          </>
        ) : (
          <>
            What matters here is lead time, not magnitude. Almost everything
            else on this site gives days or weeks of warning. The Pacific gives
            months, which is long enough to rebuild a buffer rather than spend
            one: to contract a second supplier, position a reserve, or get a
            contingency budget approved before anything is short. It is the
            clearest case the food system has of a warning that arrives while
            anticipatory action is still cheap.
          </>
        )}
      </p>

      <p className="figure-note">
        What it is not: a forecast of any country's harvest. A warm or cool
        Pacific shifts the odds of wetter and drier conditions in particular
        regions, but which regions and by how much is not something this site
        measures, and no production loss is inferred here from a single
        observation. For the regional picture, the Group on Earth Observations
        crop monitor reports how crops currently look in each growing region;
        it is linked from{" "}
        <a href="#/watch">the threats page</a>.
      </p>

      <p className="figure-note">
        {enso.name}. {enso.cadence}. {enso.limitation} NOAA adopted this index
        in February 2026 in place of the older Oceanic Niño Index, keeping the
        same thresholds and definitions.{" "}
        <a href={enso.url} target="_blank" rel="noopener noreferrer">
          NOAA Climate Prediction Center
        </a>
        . US government public data.
      </p>
    </section>
  );
}
