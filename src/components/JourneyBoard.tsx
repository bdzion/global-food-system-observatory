import { STAGES } from "../lib/journey";
import { href } from "../lib/router";

/**
 * The whole site on one board.
 *
 * The overview carried a thousand words of prose and no figure, so a reader
 * arriving had to read it all to find out what the site contained and in
 * what order. The board states the order instead: what each stage answers,
 * what it gives you, and why the next one follows. It is the site's table of
 * contents and its argument at the same time.
 *
 * Built from the same definition as the numbers in the navigation and the
 * next step at the foot of each page, so the three cannot disagree.
 */
export function JourneyBoard({ query, foods, countries }: {
  query?: URLSearchParams; foods?: number | null; countries?: number | null;
}) {
  const q = query ? Object.fromEntries(query) : undefined;
  return (
    <section className="board" aria-labelledby="board-h">
      <h2 id="board-h">The path this site follows</h2>
      <p className="board-lede">
        Six stages, from how food reaches people to what the figures mean for
        one country. Each answers a question raised by the one before it.
        {foods && countries
          ? ` The figures cover ${foods} foods and ${countries} countries.`
          : ""}
      </p>

      <p className="board-bookend board-shock">
        <strong>Shocks:</strong> poor harvests, higher input costs, closed
        routes, export bans, animal disease, infrastructure failure
      </p>

      <ol className="board-stages">
        {STAGES.map((s, i) => (
          <li key={s.page} className="board-stage">
            <a className="board-card" href={href(s.page, undefined, q)}>
              <span className="board-n" aria-hidden="true">{s.n}</span>
              <span className="board-text">
                <span className="board-label">{s.label}</span>
                <span className="board-q">{s.question}</span>
                <span className="board-gives">{s.gives}</span>
              </span>
            </a>
            {i < STAGES.length - 1 ? (
              <p className="board-because">{s.leadsTo}</p>
            ) : null}
          </li>
        ))}
      </ol>

      <p className="board-bookend board-outcome">
        <strong>What it is for:</strong> seeing which buffers are thin while
        there is still time to do something about it
      </p>
    </section>
  );
}
