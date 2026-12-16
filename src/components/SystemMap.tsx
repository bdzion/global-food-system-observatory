import { useState } from "react";
import { href } from "../lib/router";
import { Icon } from "./Icon";
import type { Selection } from "../lib/context";

const stages=[
 ["Inputs","Seeds, fertilizer, fuel, water and feed make farming possible.","Energy and fertilizer prices","Water availability, input deliveries and local farm costs","commodities","view","prices"],
 ["Farms","Crops, livestock and fisheries supply food and raw materials.","Rainfall and growing conditions","Local crop losses and animal disease","watch","section","climate"],
 ["Storage and processing","Grain is stored or milled; fresh foods may need refrigeration.","Map of estimated stock cover","Usable reserves, processing and refrigeration","commodities","view","map"],
 ["Trade and transport","Food moves between regions and countries by road, rail and sea.","Imports, exports and major suppliers","Current shipments and transport interruptions","commodities","view","trade"],
 ["Markets and households","Local prices and household incomes determine what families can afford.","Local food prices and household budgets","Timely measures of household food insecurity","briefs","view","country"]
];

const symbols = [
  "M12 21V10m0 5C6 15 3 12 3 7c6 0 9 3 9 8Zm0-4c0-5 3-8 9-8 0 5-3 8-9 8Z",
  "M2 11l10-8 10 8M4 10v11h16V10M8 21V12h8v9m-8-9 8 9m-8 0 8-9",
  "M4 21V8l8-5 8 5v13ZM4 9h16M5 14h14m-7-5v12",
  "M2 6h12v12H8M4 18H2V6m12 4h4l4 4v4h-2m-4 0h-2M8 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm12 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z",
  "M3 10l3-6h12l3 6H3Zm2 0v11h14V10m-10 11v-7h6v7M9 4l-1 6m7-6 1 6",
];

export function SystemMap({ context }: { context: Selection }) {
  const [step, setStep] = useState(0);
  const [title, description, evidence, gap, page, parameter, target] = stages[step];
  const destination: Record<string,string> = { ...context };
  if (page !== "briefs") destination[parameter] = target;
  if (target === "map") destination.measure = "estimated_cover_months";
  return <section className="supply-chain">
    <ol aria-label="Follow a food through the system">
      {stages.map(([name],i) => <li key={name}>
        <button aria-pressed={step === i} onClick={() => setStep(i)}>
          <svg viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" fill="none" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round"><path d={symbols[i]}/></svg>
          <span>{i+1}. {name}</span>
        </button>
        {i < stages.length-1 && <Icon name="arrow"/>}
      </li>)}
    </ol>
    <div className="chain-detail" aria-live="polite">
      <div><h2>{title}</h2><p>{description}</p></div>
      <div><strong>What we can examine</strong><p><a href={href(page,undefined,destination)}>{evidence} <Icon name="arrow"/></a></p></div>
      <div><strong>What still needs checking</strong><p>{gap}</p></div>
    </div>
    <p className="figure-note">This is a simplified path. Imported food can enter at several stages. The arrows indicate sequence only.</p>
  </section>;
}
