import { useState } from "react";
import { monthShort, monthWords } from "../lib/format";
import { priceSignals } from "../lib/commodities";
import type { Price } from "../lib/types";
import { PriceTrend } from "./EvidenceVisuals";
import { Icon } from "./Icon";

function Spark({ price }: { price: Price }) {
  const points = price.history.slice(-13);
  if (points.length < 2 || points.some(p => !Number.isFinite(p.value))) return null;
  const month = (period: string) => Number(period.slice(0,4))*12 + Number(period.slice(5));
  if (points.some((p,i) => i && month(p.period)-month(points[i-1].period) !== 1)) return null;
  const min = Math.min(...points.map(p => p.value));
  const max = Math.max(...points.map(p => p.value));
  const y = (v: number) => max === min ? 22 : 39 - 34 * (v - min) / (max - min);
  const line = points.map((p,i) => (i ? " L" : "M") + (2 + 143*i/(points.length-1)) + " " + y(p.value)).join("");
  return <svg aria-hidden="true" viewBox="0 0 150 44">
    <path d={line + " L145 44H2Z"} fill="currentColor" opacity=".08"/>
    <path d={line} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/>
    <circle cx="145" cy={y(points[points.length-1].value)} r="3.3" fill="currentColor"/>
  </svg>;
}

export function PriceBoard({ prices, benchmark, watch }: {
  prices: Record<string, Price>; benchmark?: string; watch: string;
}) {
  const [all, setAll] = useState(false);
  const [active, setActive] = useState("");
  const { current, moving, stale } = priceSignals(prices);
  const ids = new Set([benchmark, "wheat_price", "maize_price", "soybean_price", "palm_oil_price",
    ...current.map(p => p.id)]);
  const ordered = [...ids].map(id => current.find(p => p.id === id)).filter((p): p is Price => !!p);
  const shown = all ? ordered : ordered.slice(0, 4);
  const detail = shown.find(p => p.id === active);
  return <section className="prices" aria-labelledby="market-title">
    <div className="section-top">
      <div><h2 id="market-title">World market prices</h2>
        <p>Monthly benchmarks from the World Bank. Changes are relative to a year earlier.</p>
      </div>
      {ordered.length > 4 && <button className="text-action" aria-expanded={all} onClick={() => { setAll(!all); setActive(""); }}>
        {all ? "Show fewer prices" : "All " + ordered.length + " recent prices"} <Icon name={all ? "close" : "arrow"}/>
      </button>}
    </div>
    {!current.length && <p>No price series is recent enough to assess.</p>}
    <div className="price-row">
      {shown.map(p => {
        const change = p.change_over_year_pct;
        return <button className="quote" key={p.id} aria-expanded={p.id === detail?.id}
          onClick={() => setActive(active === p.id ? "" : p.id)}>
          <span className="quote-top"><b>{p.plain_name.replace(/^World | price$| benchmark$/g,"").replace(/^./, c => c.toUpperCase())}</b>
            <small>{monthShort(p.latest_period)}</small></span>
          <span className="quote-plot">
            <span><strong>{p.latest_value?.toLocaleString("en-CA") ?? "No figure"}</strong>
              <span>{change == null ? "No comparison" : (change > 0 ? "+" : "") + change.toFixed(1) + "%"}</span>
            </span>
            <Spark price={p}/>
          </span>
          <small>{p.unit}</small>
        </button>;
      })}
    </div>
    {detail && <div className="price-detail">
      <PriceTrend price={detail}/>
      <button onClick={() => setActive("")}>Close price history</button>
    </div>}
    <p className="price-source">Select a price for its history. Each line has its own scale.
      {stale.length > 0 && <> {stale.length} older series excluded.</>}
    </p>
    {!!current.length && <div className="market-reading">
      <Icon name="info"/><span>{moving.length ?
        <><strong>{moving.length} of {current.length} world prices</strong> changed more than usual. {moving.length === 1 ? "The change was in " : "The largest departure was in "}{moving[0].plain_name.replace(/^World /, "").replace(/ price$/, "")} ({monthWords(moving[0].latest_period)}).</>
        : "None of the recent benchmarks moved unusually."} A price change alone cannot establish a shortage.</span>
      <a href={watch}>Check the evidence <Icon name="arrow"/></a>
    </div>}
  </section>;
}
