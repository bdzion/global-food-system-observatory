import { href } from "../lib/router";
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
    outlook?: { status: string; synopsis: string; issued: string } | null;
    outlook_source?: { name: string; url: string } | null;
  };
}

const FILE = "api-evidence.json";


/**
 * The last two years of readings.
 *
 * One number says where the Pacific is; the shape says how fast it got there
 * and whether it is still moving, which is what decides how much warning a
 * buyer actually has. Drawn from the same readings as the figures beside it.
 */
function Trajectory({ series }: { series: Reading[] }) {
  const pts = series.slice(-24).filter(r => Number.isFinite(r.value));
  if (pts.length < 6) return null;
  const W = 520, H = 104, PAD = 6, GUT = 36;   // GUT fits a label like "+2.15"
  const lo = Math.min(-1, ...pts.map(p => p.value));
  const hi = Math.max(1, ...pts.map(p => p.value));
  const x = (i: number) => GUT + (i / (pts.length - 1)) * (W - GUT - PAD);
  const y = (v: number) => PAD + (1 - (v - lo) / (hi - lo)) * (H - 2 * PAD);
  const d = pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join("");
  const last = pts[pts.length - 1];
  return (
    <figure className="enso-traj">
      <svg viewBox={`0 0 ${W} ${H}`} role="img"
        aria-label={`Relative Oceanic Niño Index over the last ${pts.length} readings, from ${pts[0].value.toFixed(2)} to ${last.value.toFixed(2)} degrees.`}>
        {/* The thresholds NOAA uses, labelled: an unlabelled dashed line
            cannot tell the reader where the current value sits. */}
        {[hi, 0.5, 0, -0.5].filter((v, i, a) => a.indexOf(v) === i && v >= lo && v <= hi).map(v => (
          <g key={v}>
            <line x1={GUT} x2={W - PAD} y1={y(v)} y2={y(v)}
              className={v === 0 ? "enso-zero" : "enso-thr"} />
            <text x={GUT - 4} y={y(v) + 3.5} className="enso-axis" textAnchor="end">
              {v > 0 ? `+${v}` : v}
            </text>
          </g>
        ))}
        <path d={d} className="enso-line" />
        <circle cx={x(pts.length - 1)} cy={y(last.value)} r="4" className="enso-dot" />
      </svg>
      <figcaption className="figure-note">
        Index over the last {pts.length} overlapping three-month periods, to{" "}
        {last.season} {String(last.period).slice(0, 4)}. The lines mark the
        ±0.5 °C thresholds NOAA uses and the zero line between them.
      </figcaption>
    </figure>
  );
}

export function EnsoStatus({ release, compact = false, context }: { release: Release; compact?: boolean; context?: Record<string,string> }) {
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
  if (!enso || enso.status !== "available") return compact ? null : <p role="status">No verified Pacific index is currently displayed. This does not indicate neutral conditions.</p>;
  const s = ensoStatus(enso.series);
  if (!s) return <p>There are too few readings to assess Pacific conditions.</p>;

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
            : `${PHASE_WORDS[s.phase]}${s.episode ? ", meeting the duration threshold" : " conditions"}, ${s.run} three-month period${s.run === 1 ? "" : "s"} running. `}
          <a href={href("watch",undefined,{...context,section:"climate"})}>Read the weather evidence</a>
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

      {enso.outlook ? (
        <div className="enso-outlook">
          <p className="enso-outlook-head">
            <span className="enso-badge">{enso.outlook.status}</span>
            <span>NOAA's own outlook, issued {enso.outlook.issued}</span>
          </p>
          <blockquote><p>{enso.outlook.synopsis}</p></blockquote>
          <p className="figure-note">
            This is the lead time. The index says where the Pacific is now;
            the outlook says how long it is expected to stay there, which is
            the part a buyer or a ministry can act on.{" "}
            {enso.outlook_source ? (
              <a href={enso.outlook_source.url} target="_blank" rel="noopener noreferrer">
                {enso.outlook_source.name}
              </a>
            ) : null}
          </p>
        </div>
      ) : null}

      <Trajectory series={enso.series} />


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

      <div className="enso-food">
        <h3>What a strong El Niño does to food, and what it does not</h3>
        <p>
          <strong>The global effect is small and mixed. The regional effect
          is not.</strong> Across the four crops that supply most of the
          world's calories, a global assessment found El Niño raises mean
          soybean yields by 2.1 to 5.4 per cent while moving maize, rice and
          wheat between −4.3 and +0.8 per cent. Yields fall across roughly a
          quarter of harvested area and hold or rise across much of the rest.
          A strong event is not a world shortage, and reading it as one puts
          the concern in the wrong place.
        </p>
        <p>
          <strong>The last strong event is the clearest guide.</strong> In
          2015 and 2016 world cereal markets stayed calm and the largest
          exporters were barely touched, while southern Africa and Ethiopia
          had the worst drought in three decades. Maize production fell by
          about 30 per cent in Malawi and 35 per cent in Zimbabwe, and tens of
          millions of people needed food assistance. The damage landed where
          the buffers were thin, not where the shock was largest.
        </p>
        <p>
          <strong>So the question is not whether the Pacific is warm.</strong>{" "}
          It is which importers are leaning on a single supplier, how much is
          held in store, and whether a safety net can move before a harvest
          fails. Those are the figures on{" "}
          <a href={href("commodities",undefined,context)}>the indicators page</a>, and a Pacific
          warning is worth acting on through them.
        </p>
        <p className="figure-note">
          This site does not forecast any country's harvest. A warm Pacific
          shifts the odds of wetter and drier conditions in particular
          regions; which regions, and by how much, is not measured here, and
          no production loss is inferred from the index. For how crops
          currently look in each growing region, the Group on Earth
          Observations crop monitor is linked from{" "}
          <a href={href("watch",undefined,{...context,section:"reports"})}>reports and hazards</a>.
        </p>
        <p className="figure-note">
          Global yield effects: Iizumi and others, “Impacts of El Niño
          Southern Oscillation on the global yields of major crops”,{" "}
          <em>Nature Communications</em> 5, 3712 (2014),{" "}
          <a href="https://doi.org/10.1038/ncomms4712" target="_blank" rel="noopener noreferrer">
            doi:10.1038/ncomms4712
          </a>. The 2015–16 figures are from FAO's El Niño preparedness and
          response reporting for that season and from assessments by the
          Southern African Development Community.
        </p>
      </div>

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
