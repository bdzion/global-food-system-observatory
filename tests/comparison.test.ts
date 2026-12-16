import { describe, expect, it } from "vitest";
import type { CommodityRelease } from "../src/lib/commodities";
import { countryMeasures, countryOptions } from "../src/lib/comparison";

const fixture = {
  products: {
    wheat:{ name:"Wheat", countries:{ CAN:{iso3:"CAN", name:"Canada",year:2024, imports_t:0, supplier_hhi:0.35,supplier_year:2022} } },
    rice:{ name:"Rice", countries:{ CAN:{iso3:"CAN",name:"Canada",year:2024,imports_t:90,supplier_hhi:0.75,supplier_year:null} } },
    cassava:{ name:"Cassava",countries:{BGD:{iso3:"BGD",name:"Bangladesh",year:2024,imports_t:100}} }
  }
} as unknown as CommodityRelease;

describe("food comparisons for a selected country",()=>{
  it("keeps missing records distinct from observed zeros and other countries",()=>{
    expect(countryMeasures(fixture.products,"CAN","imports_t").map(r=>[r.id,r.value]))
      .toEqual([["rice",90],["wheat",0],["cassava",null]]);
  });
  it("uses the supplier year and withholds undated concentration estimates",()=>{
    const rows = countryMeasures(fixture.products,"CAN","supplier_hhi");
    expect(rows[0]).toMatchObject({id:"wheat",year:2022,value:.35});
    expect(rows.find(r=>r.id==="rice")?.value).toBeNull();
  });
  it("keeps countries selectable regardless of the food selected",()=>{
    expect(countryOptions(fixture)).toEqual([["BGD","Bangladesh"],["CAN","Canada"]]);
  });
});
