import {href,type Route} from "../lib/router";
import {SystemMap} from "./SystemMap";
import { selection } from "../lib/context";

export function ReaderGuide({route}:{route:Route}) {
  return <section className="reader-guide">
    <p className="overline">01 · From farm to household</p>
    <h1>The system</h1>
    <p className="lede">A food shortage can begin far from the people who feel it. Select a stage to see what the observatory measures and what a local decision-maker would still need to check.</p>
    <SystemMap context={selection(route.query)}/>
    <h2>What can keep a disruption from reaching households?</h2>
    <p>Consider a late shipment of wheat. A mill might draw on grain in store or find a second supplier. If replacement wheat costs more, a household might need help paying for bread. These reserves, alternatives and safety nets are buffers.</p>
    <p>Annual trade records show where buyers usually turn. Monthly prices and weather observations can reveal a change. Neither tells us how much grain is available to release today, or how quickly support would reach a household.</p>
  </section>;
}

/* Terms defined where the reader sets them, rather than on a page they would
 * have to leave the view to reach. Kept closed so it costs returning readers
 * nothing, and kept to the words this site actually uses in its own panels.
 * Wording follows the definitions already given beside the figures; if one
 * changes, change both. */
const TERMS: [string,string][] = [
 ["Buffer","A reserve, alternative or safety net that can absorb a disruption before households feel it: grain in store, a second supplier, or help paying for food."],
 ["Shock","An event that interrupts supply — a failed harvest, an export restriction, a closed route. Whether it becomes a crisis depends on the buffers it meets."],
 ["Benchmark price","An international reference price for a traded commodity. It is not what a household pays in a local market."],
 ["Import share","Imports as a share of available supply (production + imports − exports). It can exceed 100% when a country sells food on to other buyers."],
 ["Supplier concentration","The Herfindahl–Hirschman index, from 0 to 1. Higher values mean a few suppliers account for more of the recorded trade."],
 ["Stock cover","Opening stocks divided by average monthly supply. An arithmetic estimate, not a count of reserves an official could release, and not calculated for fresh or animal foods."],
 ["Lead time","The gap between a warning becoming public and the outcome it warned about. The historical replay measures this case by case."]
];

export function KeyTerms(){
 return <details className="key-terms">
  <summary>Key terms — what do buffer, stock cover, supplier concentration mean?</summary>
  <dl>{TERMS.map(([term,meaning])=><div key={term}><dt>{term}</dt><dd>{meaning}</dd></div>)}</dl>
 </details>;
}

export function IndicatorGuide(){return <section className="reader-explainer"><h2>What makes a country vulnerable?</h2><p>A country that buys much of its food abroad may still cope well if it has several suppliers or usable stocks. Choose a food and country, then read these measures together.</p><div className="reader-steps">{[
 ["Reliance on imports","Imports as a share of available supply (production + imports − exports). This can exceed 100% when food is sold on to other countries."],
 ["Reliance on a few suppliers","A measure from 0 to 1 (the Herfindahl–Hirschman index). Higher values mean a few suppliers account for more of the recorded trade."],
 ["Food held in store","Estimated months of supply from opening stocks. Not a count of reserves officials could release; not calculated for fresh or animal foods."],
 ["Prices and affordability","International reference prices and local retail prices differ. Food inflation and healthy-diet costs help explain household pressures."]
 ].map(([title,desc])=><article className="source-tile" key={title}><h3>{title}</h3><p>{desc}</p></article>)}</div></section>}
export function ThreatGuide({route}:{route:Route}){return <section className="reader-explainer"><h2>What could interrupt supply?</h2><p>These are examples of threats, not claims that they are happening now. Current observations appear below. A price change or weather event does not prove that food is in short supply.</p><div className="reader-steps">{[
 ["Poor growing conditions","Drought, floods or heat may reduce a harvest. Check crop locations, growing seasons and field reports."],
 ["Higher input costs","Expensive fertilizer, fuel or feed may increase farm costs. Check local contracts and the next planting season."],
 ["Trade or transport interruption","Export restrictions or damaged routes may delay supplies. Check shipments, alternative suppliers and stocks."],
 ["Animal disease or infrastructure failure","Disease, power cuts or refrigeration failure can affect particular foods. Direct monitoring remains incomplete."]
 ].map(([title,desc])=><article className="source-tile" key={title}><h3>{title}</h3><p>{desc}</p></article>)}</div><p><a href={href("stress",undefined,{commodity:route.query.get("commodity")||"wheat",geo:route.query.get("geo")||"global"})}>Explore possible timelines →</a></p><p className="figure-note">This site is one of several. It works out who depends on whom and what an interruption would mean arithmetically; it does not assess hunger or forecast harvests. <a href={href("how")}>See what else to look at, and when this site is the wrong tool</a>.</p></section>}
