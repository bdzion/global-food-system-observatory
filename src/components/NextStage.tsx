import { nextStage, prevStage, stageOf } from "../lib/journey";
import { href } from "../lib/router";

/**
 * Where you are in the path, and what follows.
 *
 * Without this a reader finishing a page has to go back to the navigation
 * and guess which item comes next. The sentence says why the next stage
 * follows, so moving on is a decision rather than a guess.
 */
export function NextStage({ page, query }: { page: string; query?: URLSearchParams }) {
  const here = stageOf(page);
  if (!here) return null;
  const q = query ? Object.fromEntries(query) : undefined;
  const next = nextStage(page), prev = prevStage(page);
  return (
    <nav className="nextstage" aria-label="Where this sits in the path">
      <p className="nextstage-where">
        Stage {here.n} of 6 · {here.label}
      </p>
      {next ? (
        <p className="nextstage-why">{here.leadsTo}</p>
      ) : (
        <p className="nextstage-why">
          That is the end of the path. Every figure traces back to a published
          source and a stated method.
        </p>
      )}
      <p className="nextstage-links">
        {prev ? (
          <a href={href(prev.page, undefined, q)}>← {prev.n}. {prev.label}</a>
        ) : <span />}
        {next ? (
          <a className="nextstage-next" href={href(next.page, undefined, q)}>
            {next.n}. {next.label}: {next.question} →
          </a>
        ) : (
          <a className="nextstage-next" href={href("how", undefined, q)}>
            Sources and methods →
          </a>
        )}
      </p>
    </nav>
  );
}
