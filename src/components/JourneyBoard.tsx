import { STAGES } from "../lib/journey";
import { href } from "../lib/router";
import { Icon } from "./Icon";

export function JourneyBoard({ query }: { query: URLSearchParams }) {
  return <section className="chapters" aria-labelledby="chapters-title">
    <div className="section-top">
      <h2 id="chapters-title">Follow a disruption from farm to household</h2>
      <a href={href("how")}>Sources and methods <Icon name="arrow"/></a>
    </div>
    <ol>
      {STAGES.map(s => <li key={s.page}>
        <a href={href(s.page, undefined, Object.fromEntries(query))}>
          <span className="chapter-index">0{s.n}</span>
          <span><b>{s.label}</b><span>{s.question}</span></span>
          <Icon name="arrow"/>
        </a>
      </li>)}
    </ol>
  </section>;
}
