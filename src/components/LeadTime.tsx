import {useState} from "react";
import {earlierChanges, responseCurve} from "../lib/leadTime";
import {type CommodityProfile,type CommoditySupplier} from "../lib/commodities";
import {type Scenario} from "../lib/scenarioParams";
import {tonnes} from "../lib/format";
import {href} from "../lib/router";

type Props={profile:CommodityProfile;supplier:CommoditySupplier;settings:Scenario;food:string;setDelay:(v:number)=>void};
export function LeadTime({profile:p,supplier:s,settings:a,food,setDelay}:Props){
  const [tolerance,change]=useState(25);
  const {points,limit,last}=responseCurve(s.quantity_t,a,tolerance);
  const active=points[Math.min(a.delay,a.months)];
  const difference=active.residual-points[0].residual;
  const previous=earlierChanges(p.history).filter(x=>x.delta<0)[0];
  const same=p.supplier_year===p.year && p.apparent_supply_t!=null && p.apparent_supply_t>0;
  return <details className="fold audit-panel">
    <summary>How long could a buyer wait?</summary>
    <p>Use {s.name}’s recorded shipments to {p.name} in {p.supplier_year??"the reference year"} to compare starting times. The calculation spreads that yearly volume evenly over 12 months.</p>
    {p.supplier_coverage_pct!=null&&<p className="figure-note">Identified suppliers account for {p.supplier_coverage_pct.toFixed(1)}% of reported import volume. {p.supplier_basis==="exporter_mirrored"?"The flow comes from exporters’ records. ":""}{p.supplier_coverage_pct<80?"Coverage is limited. The selected supplier may represent only part of the trade.":""}</p>}
    <label>Share of the interrupted volume that may remain unfilled · {tolerance}%
      <input type="range" min="0" max="100" step="5" value={tolerance} onChange={ev=>change(+ev.target.value)}/>
    </label>
    <p className="figure-note">You set this planning limit. The initial 25% is illustrative. The model assumes alternative suppliers can ship as soon as the response begins.</p>
    <p className="obs-takeaway" role="status">{!active.gross?"No shipments are interrupted in this test.":last===undefined?
      "Even immediate replacement leaves more than "+tonnes(limit)+" unfilled. Test different replacement and capacity assumptions.":
      last===a.months?"The limit permits the entire interruption to remain unfilled.":last===0?"Replacement must start immediately to stay within "+tonnes(limit)+".":"Waiting up to "+last+" month"+(last===1?"":"s")+" keeps the unfilled amount within "+tonnes(limit)+"."}</p>
    <h3>Unfilled shipments by delay</h3><p>Choose a start time to update the scenario. The final row shows the gap if no replacement arrives.</p>
    <div className="obs-bars">{points.slice(0,-1).map(r=><button type="button" aria-pressed={r.delay===active.delay} key={r.delay} onClick={()=>setDelay(r.delay)}>
      <span>{r.delay===0?"Now":r.delay+" mo"}</span>
      <span className="obs-track"><i style={{width:(r.gross?100*r.residual/r.gross:0)+"%"}}/><b style={{left:tolerance+"%"}}/></span>
      <span>{tonnes(r.residual)}</span>
    </button>)}
      <div><span>No response</span><span className="obs-track"><i style={{width:active.gross?"100%":"0%"}}/><b style={{left:tolerance+"%"}}/></span><span>{tonnes(active.gross)}</span></div>
    </div>
    <p className="figure-note">The vertical mark is your planning limit.</p>
    <p>Relative to immediate action, the selected delay leaves <strong>{tonnes(difference)} more unfilled</strong>. {same&&<>The total gap is {(active.residual/p.apparent_supply_t!*100).toFixed(2)}% of annual apparent supply in {p.year}.</>}</p>
    {previous&&<p>For scale, the largest annual decline in imports from all suppliers in the available history was {tonnes(-previous.delta)} in {previous.year}. Harvests and demand also affect that figure. The causes and time periods differ.</p>}
    <p><strong>Before committing funds</strong> · Verify shipments in transit, contract lead times, usable reserves and who can authorize the purchase. Compare the cost of acting now with the cost of a delay below.</p>
    <a href={href("watch",undefined,{commodity:food,geo:p.iso3,section:"supply"})}>Check shipping and supplier evidence →</a>
  </details>;
}
