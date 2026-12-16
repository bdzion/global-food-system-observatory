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
