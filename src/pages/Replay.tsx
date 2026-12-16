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
            title={`${words(r.published)} — ${r.headline}`}
            onClick={() => onPick(r.published)}
          >
            <span className="sr-only">{words(r.published)}: {r.headline}</span>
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

  return (
    <section className="replay">
      <p className="commodity-kicker">Historical replay</p>
      <h1>{c.title}</h1>
      <p className="lede">{c.question}</p>

      <div className="howto">
        <p className="howto-h">How to read this page</p>
        <ol className="howto-steps">
          <li><strong>Pick a day.</strong> The date box sets where you are standing in the episode.</li>
          <li><strong>Read down.</strong> Entries appear on the day they became public, not the day they describe, so you see only what was known then.</li>
          <li><strong>Step forward.</strong> The button moves to the next day something was published. The gaps between entries are the finding.</li>
        </ol>
      </div>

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

      <Strip c={c} on={on} onPick={d => setOn(clampDate(c, d))} />

      <div className="tl-board">
      <p className="board-bookend board-shock">
        <strong>The shock:</strong> {c.records.find(r => r.track === "shock")?.headline ?? "the event this episode turns on"}
      </p>

      <ol className="tl-spine">
        {chronological(shown).map((r, i, arr) => (
          <Entry key={r.id} r={r} n={i + 1}
            gap={i === 0 ? null : daysBetween(arr[i - 1].published, r.published)} />
        ))}
      </ol>

      <p className="board-bookend board-outcome">
        <strong>What followed:</strong>{" "}
        {c.outcome === "crisis" ? "it became a crisis"
          : c.outcome === "averted" ? "it was warned of and acted on early, and no famine was declared"
          : "buffers absorbed it and no crisis followed"}
        {toCome.length > 0 ? " — still ahead of the day you are standing on" : ""}
      </p>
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
          <ol className="tl-spine tl-spine-ahead">
            {chronological(toCome).map((r, i, arr) => (
              <Entry key={r.id} r={r} ahead n={shown.length + i + 1}
                gap={i === 0 ? daysBetween(on, r.published)
                             : daysBetween(arr[i - 1].published, r.published)} />
            ))}
          </ol>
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
