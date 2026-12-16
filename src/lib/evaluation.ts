/** All comparison rules use the same eligible months and outcome window. */
export type Origin = {month:string;end:string;flag:boolean;prior_flag:boolean;change:number;outcome:boolean;value:number;later:number};
export type CheckFile = {rows:{id:string;name:string;origins?:Origin[]}[];evaluated_at:string};
export function scored(origins:Origin[], rule:"flag"|"prior_flag"|"never"){
  let hits=0, missed=0, falseFlags=0;
  for (const o of origins) {
    const active = rule !== "never" && o[rule];
    if (active && o.outcome) hits++;
    if (active && !o.outcome) falseFlags++;
    if (!active && o.outcome) missed++;
  }
  return {hits,missed,falseFlags,flags:hits+falseFlags,quiet:origins.length-hits-falseFlags-missed};
}
export function periodSample(origins:Origin[], era:string, quarterly:boolean) {
  return origins.filter(o=>(!quarterly||/M(01|04|07|10)$/.test(o.month)) &&
    (era==="all" || (era==="later" ? o.month>="2020M01" : o.end<"2020M01")));
}
