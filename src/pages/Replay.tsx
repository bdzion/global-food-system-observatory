import { useEffect, useMemo, useState } from "react";
import type { Route } from "../lib/router";
import { href } from "../lib/router";
import {
  visibleOn, hiddenOn, nextRelease, clampDate, publicationDates, defaultDate,
  outcomeCounts, OUTCOME_LABEL, WHY_NO_RATE,
  TRACKS, TRACK_LABEL, type Case, type Record as Rec,
} from "../lib/replay";

const EVIDENCE_LABEL: globalThis.Record<string, string> = {
  observed: "Observed", estimated: "Estimated",
  assumed: "Assumed", unknown: "Unknown",
};

function words(iso: string): string {
  const d = new Date(iso + "T00:00:00Z");
  return d.toLocaleDateString("en-CA", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/**
 * One record. The publication date leads, because in a replay the date a
 * thing became public is the fact that decides whether it is here at all.
 */
function Card({ r }: { r: Rec }) {
  const late = r.published !== r.occurred;
  return (
    <li className={"replay-card replay-" + r.track}>
      <p className="replay-when">
        <strong>{words(r.published)}</strong>
        {r.published_verified === "by" ? (
          <span className="replay-flag" title="Confirmed public by this date; the release may have been earlier. The replay uses the later date so it never credits a reader with knowledge they may not have had.">
            {" "}· public by
          </span>
        ) : null}
        <span className="replay-tag"> · {EVIDENCE_LABEL[r.evidence]}</span>
      </p>
      <h3>{r.headline}</h3>
      {late ? (
        <p className="replay-lag">
          Describes {words(r.occurred)} — published{" "}
          {Math.round((Date.parse(r.published) - Date.parse(r.occurred)) / 864e5)} days later.
        </p>
      ) : null}
      <p>{r.detail}</p>
      <p className="figure-note">
        <a href={r.source.url} target="_blank" rel="noopener noreferrer">{r.source.title}</a>
        {" — "}{r.source.publisher}
      </p>
    </li>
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

export function Replay({ route }: { route: Route }) {
  const [cases, setCases] = useState<Case[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetch(import.meta.env.BASE_URL + "data/replay.json")
      .then(r => r.ok ? r.json() : Promise.reject(new Error(String(r.status))))
      .then(d => setCases(d.cases as Case[]))
      .catch(() => setFailed(true));
  }, []);

  const picked = route.query.get("case");
  const c = useMemo(
    () => cases?.find(x => x.case === picked) ?? cases?.[0] ?? null,
    [cases, picked],
  );

  const urlDate = route.query.get("on");
  const [on, setOn] = useState<string>("");
  useEffect(() => { if (c) setOn(clampDate(c, urlDate ?? defaultDate(c))); }, [c?.case, urlDate]);

  // The date belongs in the link: a replay you cannot send to someone else,
  // open at the same day, is an anecdote rather than evidence.
  useEffect(() => {
    if (!c || !on) return;
    const q = new URLSearchParams(route.query);
    q.set("case", c.case);
    if (on === defaultDate(c)) q.delete("on"); else q.set("on", on);
    const url = href("replay", undefined, Object.fromEntries(q));
    if (url !== window.location.hash && "#" + url !== window.location.hash) {
      window.history.replaceState(null, "", url);
    }
  }, [c?.case, on]);

  if (failed) return (
    <section className="commodity-panel">
      <h1>The replay could not be loaded</h1>
      <p role="alert">This release does not carry a replay file. Nothing is missing from the rest of the site.</p>
    </section>
  );
  if (!c || !on) return <p role="status">Loading the replay…</p>;

  const shown = visibleOn(c, on);
  const toCome = hiddenOn(c, on);
  const next = nextRelease(c, on);
  const dates = publicationDates(c);
  const byTrack = (t: string) => shown.filter(r => r.track === t);

  return (
    <section className="replay">
      <p className="commodity-kicker">Historical replay</p>
      <h1>{c.title}</h1>
      <p className="lede">{c.question}</p>

      <Across cases={cases!} current={c.case} onPick={id => {
        const q = new URLSearchParams(route.query);
        q.set("case", id); q.delete("on");
        window.history.replaceState(null, "", href("replay", undefined, Object.fromEntries(q)));
        window.dispatchEvent(new HashChangeEvent("hashchange"));
      }} />

      <div className="picker-dock">
        <div className="commodity-filter">
          <label>
            Case
            <select value={c.case} onChange={e => {
              const q = new URLSearchParams(route.query);
              q.set("case", e.target.value); q.delete("on");
              window.history.replaceState(null, "", href("replay", undefined, Object.fromEntries(q)));
              window.dispatchEvent(new HashChangeEvent("hashchange"));
            }}>
              {cases!.map(x => <option key={x.case} value={x.case}>{x.title}</option>)}
            </select>
          </label>
          <label>
            Standing on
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

      <div className="replay-controls">
        <button type="button" disabled={!next} onClick={() => next && setOn(next)}>
          {next ? `Step to the next release — ${words(next)}` : "No later release in this case"}
        </button>
        <button type="button" onClick={() => setOn(defaultDate(c))} disabled={on === defaultDate(c)}>
          Back to the start
        </button>
      </div>

      <p className="commodity-warning">
        <strong>Nothing below was published after {words(on)}.</strong>{" "}
        {toCome.length > 0
          ? `${toCome.length} later record${toCome.length === 1 ? " is" : "s are"} held back; they are listed at the foot of the page.`
          : "This is the end of the case."}
      </p>

      <div className="replay-tracks">
        {TRACKS.map(t => (
          <section key={t} className="replay-track">
            <h2>{TRACK_LABEL[t]}</h2>
            {byTrack(t).length === 0
              ? <p className="figure-note">Nothing public on this track yet.</p>
              : <ul className="replay-list">{byTrack(t).map(r => <Card key={r.id} r={r} />)}</ul>}
          </section>
        ))}
      </div>

      {c.interval_days !== null ? (
        <section className="commodity-panel">
          <h2>The distance between two publications</h2>
          <p>
            <strong>{c.interval_days} days</strong> separate the first buffer
            warning from the published price outcome.
          </p>
          <p>{c.caveat}</p>
        </section>
      ) : null}

      {toCome.length > 0 ? (
        <details className="replay-ahead">
          <summary>What happened next ({toCome.length} later {toCome.length === 1 ? "record" : "records"})</summary>
          <p className="figure-note">
            Opening this shows information that was not public on {words(on)}.
          </p>
          <ul className="replay-list">{toCome.map(r => <Card key={r.id} r={r} />)}</ul>
        </details>
      ) : null}

      <section className="commodity-panel">
        <h2>How to read this</h2>
        <p>
          Each record appears on the day it became public, not the day it
          describes. Several describe a month that had already passed: the
          June stock estimate was released in late September, so a reader
          standing on 20 July, the day of the Indian export ban, could not
          have seen it.
        </p>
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
      </section>
    </section>
  );
}
