import { useEffect, useState } from "react";
import { JourneyBoard } from "../components/JourneyBoard";
import { Atlas } from "../components/Atlas";
import { Icon } from "../components/Icon";
import { PriceBoard } from "../components/PriceBoard";
import { loadCommodityIndex, type CommodityRelease } from "../lib/commodities";
import { metrics, type Metric } from "../lib/atlas";
import { countryOptions } from "../lib/comparison";
import { selection, choose } from "../lib/context";
import { href, type Route } from "../lib/router";
import type { Release } from "../lib/types";

export function Overview({ release, route }: { release: Release; route: Route }) {
  const [data, setData] = useState<CommodityRelease | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    loadCommodityIndex(release.manifest).then(index => {
      if (!cancelled) { setData(index); setFailed(!index); }
    }).catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [release.manifest]);

  const requested = selection(route.query);
  const products = data?.products ?? {};
  const commodity = Object.hasOwn(products, requested.commodity) ? requested.commodity : "wheat";
  const product = products[commodity];
  const countries = data ? countryOptions(data) : [];
  const geo = countries.some(([id]) => id === requested.geo) ? requested.geo : "global";
  const country = countries.find(([id]) => id === geo)?.[1];
  const metric = metrics.slice(0,4).find(m => m === route.query.get("measure")) ?? "imports_t";
  const pick = (food: string, country: string, measure: Metric = metric) => {
    choose(route, { commodity: food, geo: country }, {measure});
  };
  const context = { commodity, geo };
  const indicators = href("commodities", undefined, { ...context, measure: metric });
  const watch = href("watch", undefined, { commodity: "all", geo });
  const total = data?.country_names ? Object.keys(data.country_names).length : new Set(
    Object.values(products).flatMap(p => Object.keys(p.countries))).size;
  const { foods_assessed: assessed, foods_top5_sell_half: concentrated } = release.manifest.coverage;

  return <>
    <section className="opening" aria-labelledby="home-question">
      <div className="opening-copy">
        <div className="overline">Global food trade</div>
        <h1 id="home-question">Where does our food come from?</h1>
        <p>Explore who grows food, who buys it and what countries can fall back on if a supplier stops shipping.</p>
        {product && <div className="start-fields">
          <label>Food<select aria-label="Food" value={commodity} onChange={e => pick(e.target.value,geo)}>
            {Object.entries(products).map(([id,p]) => <option key={id} value={id}>{p.name}</option>)}
          </select></label>
          <label>Country<select aria-label="Country" value={geo} onChange={e => pick(commodity,e.target.value)}>
            <option value="global">All countries</option>
            {countries.map(([id,name]) => <option value={id} key={id}>{name}</option>)}
          </select></label>
        </div>}
        {product && country && !product.countries[geo] && <p role="status" className="missing-note">
          No annual figures for {product.name.toLowerCase()} in {country}.{" "}
          <a href={href("commodities",undefined,{...context,view:"compare"})}>See foods with records in {country}</a>
        </p>}
        <div className="start-links">
          <a className="primary" href={indicators}>Explore indicators <Icon name="arrow"/></a>
          {geo !== "global" ? <a href={href("briefs", undefined, context)}>Country brief</a>
            : <a href={href("system", undefined, context)}>How it works</a>}
        </div>
        {data && <small>{Object.keys(products).length} food products · {total} countries across all products</small>}
      </div>
      {product ? <Atlas product={product} selected={geo} selectedName={country} onSelect={id => pick(commodity,id)}
        compact fullView={href("commodities",undefined,{...context,view:"map",measure:metric})} metric={metric} onMetric={m => pick(commodity,geo,m)}/> :
        <div className="atlas-placeholder" role="status">{failed
          ? "The trade map is unavailable for this release. The price series below are independent."
          : "Loading trade figures…"}</div>}
    </section>
    <PriceBoard prices={release.world.prices} benchmark={product?.price?.id} watch={watch}/>
    <section className="finding">
      <div>
        <div className="overline">Trading partners · FAOSTAT</div>
        <h2>How much trade depends on a few suppliers?</h2>
        {assessed > 0 && concentrated != null && <p>For <strong>{concentrated} of {assessed} foods</strong>, the five largest sellers accounted for at least half of recorded exports in the latest annual figures.</p>}
      </div>
      <div>
        <p>A buyer can still have other options. Grain in store, a second supplier or money to pay a higher price can cushion a disruption. We call these buffers.</p>
        <a href={href("commodities",undefined,{...context,view:"compare",scope:"world"})}>Compare buffers across foods <Icon name="arrow"/></a>
      </div>
    </section>
    <JourneyBoard query={new URLSearchParams(context)}/>
  </>;
}
