import {shipmentScenario, type CommodityProfile} from "./commodities";
import type {Scenario} from "./scenarioParams";

export function responseCurve(flow:number,s:Scenario,tolerance:number) {
  const points = Array.from({length:s.months+1},(_,delay)=>({
    delay, ...shipmentScenario(flow,s.stop,s.months,s.replacement,delay,s.capacity),
  }));
  const limit=points[0].gross*tolerance/100;
  const last=points.filter(p=>p.residual<=limit+1e-7).at(-1)?.delay;
  return {points,limit,last};
}

// A fall in all-source imports can reflect a good harvest or a demand change.
// Use it only to compare magnitudes, never to assign a supplier loss.
export function earlierChanges(history:CommodityProfile["history"]) {
  return history.flatMap(r=>{
    const prior=history.find(v=>v.year===r.year-1);
    if (prior?.imports==null || prior.imports<=0 || r.imports==null) return [];
    return [{year:r.year,delta:r.imports-prior.imports}];
  }).sort((a,b)=>a.delta-b.delta);
}
