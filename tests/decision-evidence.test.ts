import {it,expect} from "vitest";
import {responseCurve,earlierChanges} from "../src/lib/leadTime";
import {DEFAULTS} from "../src/lib/scenarioParams";
import {periodSample,scored} from "../src/lib/evaluation";

it("uses the last delay within tolerance and respects capacity",()=>{
  const params={...DEFAULTS,stop:50,replacement:100,months:6,capacity:80};
  const c=responseCurve(1200,params,50);
  expect(c.limit).toBe(150);
  expect(c.last).toBe(3);
  expect(c.points[3].residual).toBe(150);
  expect(responseCurve(1200,{...params,capacity:5},50).last).toBeUndefined();
  expect(responseCurve(1200,params,0).last).toBe(0);
  expect(responseCurve(1200,params,100).last).toBe(6);
});
it("does not bridge missing trade years",()=>{
  const obs=(year:number,imports:number|null)=>({year,imports,exports:null,production:null,flags:{}});
  expect(earlierChanges([obs(2020,300),obs(2022,200),obs(2023,null),obs(2024,10)])).toEqual([]);
});
it("holds out windows spanning the 2020 split and retains false positives",()=>{
  const o={month:"2019M10",end:"2020M01",flag:true,prior_flag:false,outcome:false,change:-3,value:100,later:97};
  const a=[o,{...o,month:"2021M01",end:"2021M04"},{...o,month:"2021M02",end:"2021M05",outcome:true,change:10,later:110}];
  expect(periodSample(a,"earlier",false)).toHaveLength(0);
  expect(periodSample(a,"later",true)).toHaveLength(1);
  expect(scored(a,"flag")).toMatchObject({hits:1,falseFlags:2,missed:0});
  expect(scored(a,"never")).toMatchObject({missed:1,quiet:2});
});

import {localBenchmark,older,type Meta} from "../src/lib/monitor";
import type {Price} from "../src/lib/types";
it("converts only a matching month in dollars per tonne",()=>{
  const rate={iso:"CAN",label:"CAD",period:"2026-01",series:{"2026-01":1.4}};
  const p={unit:"US$ per tonne",history:[{period:"2025M12",value:100},{period:"2026M01",value:200}]} as Price;
  expect(localBenchmark(rate,p)).toEqual([{period:"2026M01",rate:1.4,world:200,value:280}]);
  expect(localBenchmark(rate,{...p,unit:"cents per kg"})).toEqual([]);
});
it("measures age from the last day of each observation period",()=>{
  const m={stale_days:30} as Meta;
  expect(older(m,"2024-02",new Date("2024-03-15"))).toBe(false);
  expect(older(m,"2024-02",new Date("2024-04-01"))).toBe(true);
  expect(older(m,"2024",new Date("2025-01-15"))).toBe(false);
});
