import {PriceCheck} from "../components/PriceCheck";
import type { Manifest } from "../lib/types";
import { readVerified } from "../lib/data";
import { useEffect, useMemo, useState } from "react";
import type { Route } from "../lib/router";
import { href } from "../lib/router";
import {
  visibleOn, hiddenOn, nextRelease, clampDate, publicationDates, defaultDate,
  outcomeCounts, OUTCOME_LABEL, WHY_NO_RATE, chronological, positionOf,
  daysBetween, TRACK_LABEL, type Case, type Record as Rec,
} from "../lib/replay";

const EVIDENCE_LABEL: globalThis.Record<string, string> = {
  observed: "Observed", estimated: "Estimated",
  assumed: "Assumed", unknown: "Unknown",
};

/** "1 day", "90 days" — a count that reads as English. */
function days(n: number): string {
  return `${n} day${n === 1 ? "" : "s"}`;
}

function words(iso: string): string {
  const d = new Date(iso + "T00:00:00Z");
  return d.toLocaleDateString("en-CA", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/**
 * One entry on the spine.
 *
 * The date leads, because in a replay the day a thing became public is what
 * decides whether it is on the page at all. The track is a small label rather
 * than a column, so the sequence stays unbroken: grouping by track scattered
 * one episode across four lists of unequal length and lost the chronology,
 * which is the only thing a replay has to offer.
 */
function Entry({ r, gap, ahead, n }: { r: Rec; gap: number | null; ahead?: boolean; n: number }) {
  const late = r.published !== r.occurred;
  return (
    <li className={"tl-entry tl-" + r.track + (ahead ? " tl-ahead" : "")}>
      {gap !== null && gap > 0 ? (
        <p className="tl-gap" aria-hidden="true">{days(gap)} later</p>
      ) : null}
      <span className="tl-n" aria-hidden="true">{n}</span>
      <div className="tl-body">
        <p className="tl-when">
          <strong>{words(r.published)}</strong>
          <span className="tl-track">{TRACK_LABEL[r.track]}</span>
          {r.published_verified === "by" ? (
            <span className="replay-flag" title="Confirmed public by this date; the release may have been earlier. The replay uses the later date so it never credits a reader with knowledge they may not have had.">
              public by
            </span>
          ) : null}
          <span className="replay-tag">{EVIDENCE_LABEL[r.evidence]}</span>
        </p>
        <h3>{r.headline}</h3>
        {late ? (
          <p className="replay-lag">
            Describes {words(r.occurred)}, published{" "}
            {days(daysBetween(r.occurred, r.published))} later.
          </p>
        ) : null}
        <p>{r.detail}</p>
        <p className="figure-note">
          <a href={r.source.url} target="_blank" rel="noopener noreferrer">{r.source.title}</a>
          {" — "}{r.source.publisher}
        </p>
      </div>
    </li>
  );
}

/**
 * The whole case at a glance: one tick per publication, coloured by track,
 * with a marker for where the reader is standing. It answers "how far in am
 * I, and what is left" without scrolling, which the stacked columns could not.
 */
function Strip({ c, on, onPick }: { c: Case; on: string; onPick: (d: string) => void }) {
  const seen = new Set(visibleOn(c, on).map(r => r.id));
  return (
    <div className="tl-strip">
      <div className="tl-strip-line" role="group" aria-label={`Jump to a publication date between ${words(c.opens)} and ${words(c.closes)}`}>
        <span className="tl-strip-now" aria-hidden="true" style={{ left: `${positionOf(c, on) * 100}%` }} />
        {chronological(c.records).map(r => (
          <button
            key={r.id}
            type="button"
            className={"tl-tick tl-" + r.track + (seen.has(r.id) ? " tl-tick-seen" : "")}
            style={{ left: `${positionOf(c, r.published) * 100}%` }}
            title={seen.has(r.id) ? words(r.published) + " — " + r.headline : "Jump to " + words(r.published)}
            onClick={() => onPick(r.published)}
          >
            <span className="sr-only">{words(r.published)} · {seen.has(r.id) ? r.headline : "Later publication"}</span>
          </button>
        ))}
      </div>
      <p className="tl-strip-ends" aria-hidden="true">
        <span>{words(c.opens)}</span><span>{words(c.closes)}</span>
      </p>
    </div>
  );
}


/**
 * What the set as a whole shows. This is the part that has to resist being
 * read as validation, so the limits are stated in it rather than under it.
 */
function Across({ cases, current, onPick }: {
  cases: Case[]; current: string; onPick: (id: string) => void;
}) {
  const counts = outcomeCounts(cases);
  return (
    <section className="commodity-panel">
      <h2>What these {cases.length} cases show together</h2>
      <p>
        Three of them became crises, one was a scare that buffers absorbed,
        and one was warned of and acted on early. The comparison that carries
        the most weight is between cases of the same kind: the same trigger
        under different buffers, or the same country under different
        responses.
      </p>
      <div className="table-wrap" tabIndex={0}>
        <table className="commodity-table">
          <caption className="sr-only">Each case, its buffers before the shock, and what followed</caption>
          <thead>
            <tr>
              <th scope="col">Case</th>
              <th scope="col">What happened</th>
              <th scope="col">How we know</th>
              <th scope="col">Interval</th>
            </tr>
          </thead>
          <tbody>
            {cases.map(c => (
              <tr key={c.case}>
                <th scope="row">
                  <button type="button" className="linklike"
                    aria-current={c.case === current ? "true" : undefined}
                    onClick={() => onPick(c.case)}>{c.title}</button>
                </th>
                <td>{OUTCOME_LABEL[c.outcome]}</td>
                <td>{c.attribution === "inferred" ? "Argued, not observed" : "Observed"}</td>
                <td>
                  {c.interval_days === null
                    ? <span className="figure-note">No outcome to measure to</span>
                    : <>{c.interval_days} days <span className="figure-note">({c.interval_measures})</span></>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3>The two comparisons worth making</h3>
      <p>
        <strong>Same trigger, different buffers.</strong> In October 2007 and
        again in March 2020, large exporters restricted staple exports. In
        2007 world cereal stocks were about 472 million tonnes and the rice
        price tripled within six months. In 2020 they were about 850 million
        tonnes, the restrictions were lifted within two months, and no price
        crisis followed. The stock figure was public while the 2020
        restrictions were still being announced.
      </p>
      <p>
        <strong>Same country, different response.</strong> Somalia was warned
        of famine in both 2010 and 2017. In 2011 the response came after the
        declaration and a famine followed. In 2017, against a drought that was
        worse and longer, agencies scaled up without waiting for one and no
        famine was declared. Warning was not what differed.
      </p>

      <h3>What this does not establish</h3>
      <p>{WHY_NO_RATE}</p>
      <p>
        Two of these intervals measure the gap between a warning and an
        outcome; one measures the gap between a warning and a response. They
        are not the same quantity and are not averaged here. Somalia 2011
        shows why a long interval is not in itself a good sign: the warning
        ran for {cases.find(c => c.case === "somalia-2011")?.interval_days ?? 0}{" "}
        days and was correct throughout, and the outcome happened anyway.
      </p>
      <p className="figure-note">
        Counts: {counts.crisis} became crises, {counts.averted} averted,
        {" "}{counts.held} absorbed. One case of each of the latter two is too
        few to generalise from and is here to make the comparison possible at
        all.
      </p>
    </section>
  );
}

export function Replay({ route, manifest }: { route: Route; manifest: Manifest }) {
  const [cases, setCases] = useState<Case[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let closed = false;
    readVerified<{ cases: Case[] }>(manifest, "replay.json")
      .then(d => {
        if (!d.cases?.length) throw new Error("Missing cases");
        if (!closed) setCases(d.cases);
      })
      .catch(() => { if (!closed) setFailed(true); });
    return () => { closed = true; };
  }, [manifest]);
  const picked = route.query.get("case");
  const c = useMemo(
    () => cases?.find(x => x.case === picked) ?? cases?.[0] ?? null,
    [cases, picked],
  );
  const on = c ? clampDate(c, route.query.get("on") ?? defaultDate(c)) : "";
  const setOn = (date: string) => {
    if (!c) return;
    const q = new URLSearchParams(route.query);
    q.set("case", c.case);
    if (date === defaultDate(c)) q.delete("on"); else q.set("on", date);
    window.history.replaceState(null, "", href("replay", undefined, Object.fromEntries(q)));
    window.dispatchEvent(new Event("gfso-context"));
  };
  const pick = (id: string) => {
    const q = new URLSearchParams(route.query);
    q.set("case", id);
    q.delete("on");
    window.location.hash = href("replay", undefined, Object.fromEntries(q));
  };
  if (failed) return (
    <section className="commodity-panel">
      <h1>The replay could not be loaded</h1>
      <p role="alert">The cases are unavailable or could not be verified against this release.</p>
    </section>
  );
  if (!c || !on) return <p role="status">Loading the replay…</p>;

  const shown = visibleOn(c, on);
  const toCome = hiddenOn(c, on);
  const next = nextRelease(c, on);
  const dates = publicationDates(c);

  return (
    <section className="replay">
      <p className="overline">05 · Historical replay</p>
      <h1>{c.title}</h1>
      <p className="lede">What could a decision-maker have known on this date? Step through the record in the order it became public.</p>
      <div className="picker-dock">
        <div className="commodity-filter">
          <label>
            Case
            <select value={c.case} onChange={e => pick(e.target.value)}>
              {cases!.map(x => <option key={x.case} value={x.case}>{x.title}</option>)}
            </select>
          </label>
          <label>
            Publication date
            <input
              type="date" value={on} min={c.opens} max={c.closes}
              onChange={e => setOn(clampDate(c, e.target.value))}
            />
          </label>
        </div>
        <div className="view-status">
          <p className="view-status-line">
            <span className="view-status-label">Showing what was public on</span>{" "}
            <strong>{words(on)}</strong>
            <span className="view-status-note">
              {" "}· {shown.length} of {c.records.length} records
            </span>
          </p>
          <p className="sr-only" role="status">
            {`Standing on ${words(on)}. ${shown.length} of ${c.records.length} records were public.`}
          </p>
        </div>
      </div>

      <Strip c={c} on={on} onPick={d => setOn(clampDate(c, d))} />
      <div className="replay-controls">
        <button type="button" className="primary" disabled={!next} onClick={() => next && setOn(next)}>
          {next ? `Next release · ${words(next)}` : "No later release in this case"}
        </button>
        <button type="button" disabled={!dates.some(d => d < on)}
          onClick={() => setOn(dates.filter(d => d < on).at(-1) ?? defaultDate(c))}>Previous release</button>
        <button type="button" onClick={() => setOn(defaultDate(c))} disabled={on === defaultDate(c)}>
          Back to the start
        </button>
      </div>
      <div className="tl-board">
        <h2>What a reader could know by {words(on)}</h2>
        {shown.length === 0 && <p>No records were public by this date. Step forward to the first release.</p>}
      <ol className="tl-spine">
        {chronological(shown).map((r, i, arr) => (
          <Entry key={r.id} r={r} n={i + 1}
            gap={i === 0 ? null : daysBetween(arr[i - 1].published, r.published)} />
        ))}
      </ol>
      </div>
      {toCome.length === 0 && <div className="ending">
        <h2>{OUTCOME_LABEL[c.outcome]}</h2>
        <p>{c.question}</p>
        {c.interval_days != null && <p><strong>{c.interval_days} days</strong> · {c.interval_measures}</p>}
        <p className="figure-note">{c.caveat}</p>
      </div>}
      {toCome.length > 0 ? (
        <details className="replay-ahead" key={c.case + on}>
          <summary>What happened next ({toCome.length} later {toCome.length === 1 ? "record" : "records"})</summary>
          <p className="figure-note">
            Opening this shows information that was not public on {words(on)}.
          </p>
          <ol className="tl-spine tl-spine-ahead">
            {chronological(toCome).map((r, i, arr) => (
              <Entry key={r.id} r={r} ahead n={shown.length + i + 1}
                gap={i === 0 ? daysBetween(on, r.published)
                             : daysBetween(arr[i - 1].published, r.published)} />
            ))}
          </ol>
        </details>
      ) : null}
      <details className="fold" key={"across" + c.case + on}>
        <summary>Compare the outcomes of all {cases!.length} cases</summary>
        <Across cases={cases!} current={c.case} onPick={pick}/>
      </details>
      {manifest.files.some(f=>f.name==="scientific-validation.json") && <PriceCheck manifest={manifest}/>}
      <details className="fold" key={"reading" + c.case}>
        <summary>Publication dates and further reading</summary>
        <p>
          A date marked <em>public by</em> is one we have confirmed from
          later reporting but not from the issuing body. The replay uses that
          later date, so it never credits a reader with knowledge they may
          not have had.
        </p>
        {c.reading?.length ? (
          <>
            <h3>Further reading</h3>
            <ul>
              {c.reading.map(x => (
                <li key={x.url}>
                  <a href={x.url} target="_blank" rel="noopener noreferrer">{x.title}</a>
                  {" — "}{x.publisher}
                  {x.note ? <> · <span className="figure-note">{x.note}</span></> : null}
                </li>
              ))}
            </ul>
          </>
        ) : null}
        <p className="figure-note">
          Publication dates in this case: {dates.map(words).join("; ")}.
        </p>
      </details>
    </section>
  );
}
