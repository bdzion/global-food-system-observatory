import { useState } from "react";
import type { CommodityRelease } from "../lib/commodities";
import type { Manifest } from "../lib/types";
import { countryMeasures, measures, type Measure } from "../lib/comparison";
import { BufferMatrix } from "./BufferMatrix";

type Props = {
  manifest: Manifest;
  data: CommodityRelease;
  geo: string;
  country: string;
  current: string;
  onPick: (food: string) => void;
  worldwide: boolean;
  onScope: (world: boolean) => void;
};

export function FoodComparison({ manifest, data, geo, country, current, onPick, worldwide, onScope }: Props) {
  const [metric, setMetric] = useState<Measure>("gross_import_share_pct");
  const [showAll, setShowAll] = useState(false);
  const products = data.products;
  const world = geo === "global" || worldwide;
  const options = Object.entries(products);
  const rows = countryMeasures(products,geo,metric);
  const available = rows.filter(r => r.value != null);
  const missing = rows.filter(r => r.value == null);
  const max = Math.max(0,...available.map(r => r.value!));
  const chosen = rows.find(r=>r.id===current);
  const visible = available.filter((row,i) => i < 7 || showAll || row.id === current);
  const remaining = available.length - visible.length;
  const worldFoods = [...new Set(["wheat","maize","rice","soybeans","barley","sorghum",current])]
    .filter(id=>products[id]).map(id=>({id,name:products[id].name}));
  const descriptor = measures[metric];
  const format = (n:number) => n.toLocaleString("en-CA",{maximumFractionDigits:metric==="supplier_hhi"?3:2})+descriptor.unit;
  return <section className="compare-foods" aria-labelledby="comparison-title">
    <div className="section-top">
      <h2 id="comparison-title">The buffers, food by food</h2>
      {geo !== "global" && <div className="metric-switch" role="group" aria-label="Comparison area">
        <button aria-pressed={!world} onClick={()=>onScope(false)}>{country}</button>
        <button aria-pressed={world} onClick={()=>onScope(true)}>Worldwide</button>
      </div>}
    </div>
    {world ? <>
      <p className="scope">Worldwide comparison · The figures cover reporting countries for each food.
      {geo === "global" ? " Choose a country above to compare the foods it buys." : " Select "+country+" to see the national figures."}</p>
      <BufferMatrix manifest={manifest} foods={worldFoods} current={current} onPick={onPick}/>
    </> : <>
      <div className="comparison-lede">
        <label>Measure for {country}
          <select value={metric} onChange={e=>{setMetric(e.target.value as Measure);setShowAll(false);}}>
            {Object.entries(measures).map(([id,m])=><option value={id} key={id}>{m.label}</option>)}
          </select>
        </label>
        <p>{descriptor.note}</p>
      </div>
      <div className="comparison-list">
        <h3>{descriptor.label} · {country}</h3>
        <p className="figure-note" role="status">{available.length} of {options.length} foods have figures. Select a food to examine its trade and stocks.</p>
        {chosen?.value == null && <p className="missing-note">No figure for {products[current]?.name.toLowerCase()} in {country} for this measure.</p>}
        {visible.map(r=><button className="compare-row" key={r.id} onClick={()=>onPick(r.id)} aria-current={r.id===current?"true":undefined}>
          <span>{r.name} <small>{r.year}</small></span>
          <span className="compare-track" aria-hidden="true"><i style={{width:(max ? 100*r.value!/max : 0)+"%"}}/></span>
          <strong>{format(r.value!)}</strong>
        </button>)}
        {available.length > 7 && (showAll || remaining>0) && <button className="text-action" aria-expanded={showAll}
          onClick={()=>setShowAll(!showAll)}>{showAll ? "Show fewer foods" : "Show all "+available.length+" foods with figures"}</button>}
      </div>
      <p className="figure-note">FAOSTAT · Bars are relative to the largest value for this measure in {country}. Each record shows its own year.</p>
      {!!missing.length && <details className="fold"><summary>Foods without a figure ({missing.length})</summary>
        <p>{missing.map(r=>r.name).join(", ")}. A missing figure cannot establish a zero.</p>
      </details>}
    </>}
  </section>;
}
