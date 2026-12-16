import { useEffect, useState } from "react";
import type { Release } from "../lib/types";
import { hasFile, readVerified } from "../lib/data";
import { giewsLink, reportStatus } from "../lib/reports";
import { dateWords } from "../lib/format";

/* What other organizations are reporting now.
 *
 * Everything else on this site measures structure, and the trade figures
 * behind it are a year or more old. This panel answers the different question
 * a reader actually arrives with — is something happening at the moment — by
 * pointing at the organizations whose job that is.
 *
 * It shows titles and links, never the reports themselves. That is partly a
 * licence matter and partly an honest one: these are other people's
 * assessments, and a reader weighing them should read them where they were
 * published, with whatever caveats the publisher attached. */

interface Report {
  title: string;
  url: string;
  published: string | null;
  publisher: string | null;
  countries: string[];
  iso3: string[];
  themes: string[];
  kind: "early_warning" | "agency" | "general" | "hazard";
  forward_looking: boolean;
}

interface Payload {
  available: boolean;
  access?: string;
  archive?: {fetched_at:string; reports:Pick<Report,"url"|"published"|"publisher"|"title"|"iso3">[]};
  fetched_at: string;
  newest_published: string | null;
  age_days: number | null;
  stale_after_days: number;
  source: { provider: string; dataset: string; documentation_url: string; note: string };
  queries_run: number;
  queries_failed: string[];
  count: number;
  countries_covered: number;
  country_index: Record<string, string[]>;
  reports: Report[];
}

const FILE = "reports.json";

/** Named early-warning products a decision-maker is likely to be asked about. */
const PROMINENT: Report["kind"][] = ["early_warning", "agency"];

export function ReportStream({
  release,
  geo,
  countryName,
  limit = 8,
}: {
  release: Release;
  geo?: string;
  countryName?: string;
  limit?: number;
}) {
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    if (!hasFile(release.manifest, FILE)) return;
    let stop = false;
    readVerified<Payload>(release.manifest, FILE)
      .then((v) => { if (!stop) setData(v); })
      .catch((e) => { if (!stop) setError(String(e)); });
    return () => { stop = true; };
  }, [release.manifest]);

  const forCountry = Boolean(geo && geo !== "global");
  const heading = forCountry
    ? `What others are reporting about ${countryName || "this country"}`
    : "Food and agriculture reports";
  const link = giewsLink(geo);
  const direct = <nav className="source-options" aria-label="External assessments">
    <a href={link.url}>{link.country ? "FAO country brief for "+(countryName||geo) : "FAO country briefs"} ↗</a>
    <a href={"https://reliefweb.int/updates?search="+encodeURIComponent((forCountry?"country.iso3:"+geo+" AND ":"")+'theme.name:("Food and Nutrition" OR "Agriculture")')}>ReliefWeb food reports{forCountry?" for "+countryName:""} ↗</a>
    <a href="https://fews.net/">FEWS NET outlooks ↗</a>
    <a href="https://www.ipcinfo.org/ipc-country-analysis/en/">IPC country analyses ↗</a>
  </nav>;

  if (!data) {
    return (
      <section className="visual-panel">
        <h2>{heading}</h2>
        <p>
          {error
            ? "These reports could not be loaded: " + error
            : hasFile(release.manifest, FILE)
              ? "Loading reports…"
              : "This release does not include reports."}
        </p>
        {(error || !hasFile(release.manifest,FILE)) && direct}
      </section>
    );
  }

  const stale = data.age_days !== null && data.age_days > data.stale_after_days;
  const all = forCountry
    ? data.reports.filter((r) => r.iso3.includes(geo as string))
    : data.reports;

  const archived=(data.archive?.reports??[]).filter(r=>!forCountry||r.iso3?.includes(geo as string));
  const state = reportStatus(data.available, data.queries_run, data.queries_failed.length, all.length);
  if (state === "outage" || state === "no-match") return (
    <section className="visual-panel">
      <h2>{heading}</h2>
      {state==="outage" ? <p role="status"><strong>Report feed unavailable.</strong> The {dateWords(data.fetched_at)} release could not retrieve the ReliefWeb reports.
        We cannot tell from this search whether any reports were published{forCountry ? " for "+countryName : ""}.</p>
        : <p role="status">No matching reports in this selection of {data.reports.length} items retrieved on {dateWords(data.fetched_at)}.
          {data.queries_failed.length>0 && " Some searches failed."} Other reports may exist.</p>}
      <p className="figure-note">{data.access==="rss" && state==="outage" && "The scheduled search used RSS. The approved API connection is not configured. "}Check the original sources for current assessments.</p>
      {state==="outage"&&data.archive&&archived.length>0&&
        <details className="fold">
          <summary>Earlier verified links ({archived.length}) · retrieved {data.archive.fetched_at.slice(0,16).replace("T"," ")} UTC</summary>
          <p>These links come from an earlier release. The latest search failed. Check the original reports for revisions.</p>
          <ol className="report-stream">{archived.map(r=>
            <li key={r.url}><p className="report-meta">{dateWords(r.published)}{r.publisher&&" · "+r.publisher}</p>
            <a href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a></li>)}</ol>
        </details>}
      {direct}
    </section>
  );

  // Put the named early-warning products first when nothing is filtered, since
  // those are the ones a reader is most likely to be asked about by name.
  const ordered = forCountry
    ? all
    : [...all].sort((a, b) => {
        const rank = (r: Report) => (PROMINENT.includes(r.kind) ? 0 : 1);
        return rank(a) - rank(b);
      });
  const shown = showAll ? ordered : ordered.slice(0, limit);

  return (
    <section className="visual-panel">
      <h2>{heading}</h2>
      <p>These links lead to assessments from the publishing organizations. The list covers only a sample of food and agriculture reports.</p>
      {state === "partial" && <p role="status">{data.queries_failed.length} of {data.queries_run} searches failed. Additional reports may exist.</p>}
      {stale && <p className="missing-note">The newest report was already more than {data.stale_after_days} days old at the time of collection.</p>}
          <ol className="report-stream">
            {shown.map((r) => (
              <li key={r.url}>
                <p className="report-meta">
                  <time dateTime={r.published || undefined}>
                    {dateWords(r.published)}
                  </time>
                  {r.publisher ? <span> · {r.publisher}</span> : null}
                  {r.forward_looking ? (
                    <span className="report-flag">Looks ahead</span>
                  ) : null}
                </p>
                <a href={r.url} target="_blank" rel="noopener noreferrer">
                  {r.title}
                  <span className="sr-only"> (opens on ReliefWeb)</span>
                </a>
                {r.countries.length > 0 && (
                  <p className="report-tags">{r.countries.join(" · ")}</p>
                )}
              </li>
            ))}
          </ol>
          {ordered.length > shown.length && (
            <p>
              <button type="button" className="reader-next" onClick={() => setShowAll(true)}>
                Show the other {ordered.length - shown.length} →
              </button>
            </p>
          )}
      <p className="figure-note">Collected through ReliefWeb on {dateWords(data.fetched_at)}.
        {ordered[0]?.published && <> Latest matching publication on {dateWords([...ordered].sort((a,b)=>(b.published||"").localeCompare(a.published||""))[0].published)}.</>}</p>
      {direct}
    </section>
  );
}
