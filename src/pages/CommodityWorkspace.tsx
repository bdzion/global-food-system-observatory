import {hasFile} from "../lib/data";
import { LeadTime } from "../components/LeadTime";
import { FoodComparison } from "../components/FoodComparison";
import { countryOptions } from "../lib/comparison";
import { ViewStatus } from "../components/ViewStatus";
import { useEffect, useState } from "react";
import { DEFAULTS, readScenario, writeScenario, type Scenario } from "../lib/scenarioParams";
import { Atlas } from "../components/Atlas";
import { metrics } from "../lib/atlas";
import { selection } from "../lib/context";
import { Icon } from "../components/Icon";
import { ShipmentTimeline } from "../components/ShipmentTimeline";
import { IndicatorGuide } from "../components/ReaderGuide";
import { CompoundLab } from "../components/CompoundLab";
import { AvoidableLoss } from "../components/AvoidableLoss";
import { RankedBars, PriceTrend, CountryTrends, SupplierNetwork, ExposurePlot } from "../components/EvidenceVisuals";
import { loadCommodities, shipmentScenario, priceAge, type CommodityRelease, type CommodityProfile } from "../lib/commodities";
import { href, type Route } from "../lib/router";
import { monthWords, tonnes } from "../lib/format";
import type { Release } from "../lib/types";

type Mode = "explore" | "stress";
type Result = { kind: "loading" } | { kind: "legacy" } | { kind: "error"; message: string } | { kind: "ready"; data: CommodityRelease; selection:string; compound:boolean };
const STORE = "gfso.commodity-context.v1";
const number = (v: number | null | undefined, digits = 0) => v == null ? "Not available" : new Intl.NumberFormat("en", { maximumFractionDigits: digits }).format(v);
const percent = (v: number | null | undefined) => v == null ? "Not available" : number(v, 1) + "%";
const t = (v: number | null | undefined) => v == null ? "Not available" : tonnes(v);
const nameFor = (p: CommodityProfile | undefined) => p?.name || "Unknown country";

/* FAO marks every figure with a one-letter flag saying where it came from.
 * The letters mean nothing to a reader, and a page that prints "X" beside a
 * number is asking them to go and look it up. */
const FLAG_WORDS: Record<string, string> = {
  A: "Official figure",
  E: "Estimated value",
  I: "Imputed to fill a gap in the data",
  X: "Supplied by another organization",
};
const sourceWords = (note: string | undefined) => {
  if (!note) return "No source given";
  const words = note.split(",").map(f => FLAG_WORDS[f.trim()]).filter(Boolean);
  return words.length ? words.join("; ") : note;
};

export function CommodityWorkspace({ release, route, mode }: { release: Release; route: Route; mode: Mode }) {
  const [result, setResult] = useState<Result>({ kind: "loading" });
  const { commodity: requested, geo: iso } = selection(route.query);
  const selected = requested === "all" ? "wheat" : requested;
  const options = { trade: "Trade and stocks", map: "World map", compare: "Compare foods", prices: "Prices" };
  const view = route.query.get("view") || "trade";
  const panel = Object.hasOwn(options, view) ? view : "trade";
  const worldwide = mode==="explore" && panel==="compare" && route.query.get("scope")==="world";
  const metric = metrics.find(m => m === route.query.get("measure")) ?? "imports_t";
  // The URL remains authoritative when a second link opens on the same page.
  const settings = readScenario(route.query);
  const { stop, months, replacement, capacity, delay, supplier } = settings;
  const compound = mode==="stress" && settings.compound;
  const [showLink,setShowLink] = useState(false);
  const [resetId,setResetId] = useState(0);
  const [group, setGroup] = useState("staples");

  useEffect(() => {
    let cancelled = false;
    setResult({kind:"loading"});
    loadCommodities(release.manifest,selected,mode==="stress"&&compound).then(data => {
      if (!cancelled) setResult(data ? { kind: "ready", data, selection:selected, compound } : { kind: "legacy" });
    }).catch((error: unknown) => {
      if (!cancelled) setResult({ kind: "error", message: String(error) });
    });
    return () => { cancelled = true; };
  }, [release.manifest,selected,compound,mode]);
  function changeScenario(delta: Partial<Scenario>) {
    const query=writeScenario(route.query,{...settings,...delta});
    query.set("commodity",selected);
    query.set("geo",iso);
    window.history.replaceState(null,"",href(route.page,route.id,Object.fromEntries(query)));
    window.dispatchEvent(new Event("gfso-context"));
  }
  function reset() {
    setResetId(n=>n+1);
    changeScenario(DEFAULTS);
  }
  function select(product: string, geography: string, section = panel, measure = metric, world = worldwide) {
    try { localStorage.setItem(STORE, JSON.stringify({ commodity: product, geo: geography })); } catch { /* optional */ }
    const query = new URLSearchParams(route.query);
    query.set("commodity", product);
    query.set("geo", geography);
    if (mode === "explore") {
      query.set("view", section);
      if (section === "compare" && geography === iso && world) query.set("scope","world"); else query.delete("scope");
      query.set("measure", measure);
    } else {
      query.delete("from");
    }
    window.history.replaceState(null, "", href(route.page, route.id, Object.fromEntries(query)));
    window.dispatchEvent(new Event("gfso-context"));
  }

  if (result.kind === "loading") return <p role="status">Loading commodity evidence…</p>;
  if (result.kind === "legacy") return <section className="commodity-panel"><h2>These figures have not been published yet</h2><p>This update covers wheat only. Figures for other foods are not available.</p><a href={href("wheat")}>Open original wheat evidence</a></section>;
  if (result.kind === "error") return <section className="commodity-panel"><h2>The crop figures could not be loaded</h2><p role="alert">Nothing is being shown rather than a page that looks empty. Reason given: {result.message}</p><a href={href("home")}>Go to the front page</a></section>;
  if(result.selection!==selected||result.compound!==compound)return <p role="status">Loading selected commodity evidence…</p>;
  const { products, sources, provider_updated, method } = result.data;
  const key = Object.hasOwn(products, selected) ? selected : "wheat";
  const product = products[key];
  if (!product) return <p role="alert">No commodity record is available.</p>;
  const countries = Object.values(product.countries).sort((a,b) => a.name.localeCompare(b.name));
  const choices = countryOptions(result.data);
  const allCountries = new Map(choices);
  const geo = iso === "global" || allCountries.has(iso) ? iso : "global";
  const profile = product.countries[geo];
  const actualSupplier = profile?.suppliers.find(s => s.iso3 === supplier) || profile?.suppliers[0];
  const scenarioQuery = writeScenario(new URLSearchParams({commodity:key,geo}),{...settings,supplier:actualSupplier?.iso3??""});
  const scenarioLink = window.location.origin+window.location.pathname+href("stress",undefined,Object.fromEntries(scenarioQuery));
  const scenarioRows = profile && actualSupplier
    ? Object.entries(products).filter(([id]) => id === key || (compound && ["wheat","maize","soybeans","rice","palm_oil","soybean_oil","chicken","eggs"].includes(id) && !(key === "rice_paddy" && id === "rice") && id !== key))
      .map(([id, p]) => {
        const buyer = p.countries[geo];
        const flow = buyer?.suppliers.find(s => s.iso3 === actualSupplier.iso3);
        return { id, name: p.name, year: buyer?.supplier_year??p.year, basis: buyer?.supplier_basis, flow: flow?.quantity_t,
          early: flow != null ? shipmentScenario(flow.quantity_t, stop, months, replacement, 0, capacity) : null,
          late: flow != null ? shipmentScenario(flow.quantity_t, stop, months, replacement, delay, capacity) : null };
      }) : [];
  const imports = [...countries].filter(c => c.imports_t != null).sort((a,b) => b.imports_t! - a.imports_t!);
  const title = {explore:"The indicators",stress:"Possible timelines"}[mode];
  const groupOf = (id:string) => products[id].group || (id === "soybeans" ? "oils" : "staples");
  const groups = [["all","All products"],["staples","Staple crops"],["oils","Oilseeds & edible oils"],["pulses","Pulses"],["animal","Animal-source foods"],["fresh","Fresh foods"]];
  const visibleProducts = Object.entries(products).filter(([id])=>group==="all"||groupOf(id)===group);
  const publishedCount = Object.values(products).filter(p=>Object.keys(p.countries).length>0).length;
  return <section className="commodity-workspace">
    <div className="commodity-intro">
      <p className="overline">{mode === "stress" ? "04 · Scenario" : "02 · Annual evidence"}</p>
      <h1>{title}</h1>
      <p className="lede">{mode === "stress"
        ? "If a supplier stopped shipping, how much could a buyer replace? Change the assumptions to compare acting early with waiting."
        : "Choose a food and a country to see where supplies come from and how much is held in store."}</p>
    </div>
    <div className="picker-dock">
    <div className="commodity-filter" aria-label="Choose a food and a country">
      <label>Food product<select aria-label="Commodity" value={key} onChange={e => select(e.target.value, geo)}>{Object.entries(products).map(([id,p]) => <option key={id} value={id}>{p.name}</option>)}</select></label>
      <label>Country<select aria-label="Country" value={geo} onChange={e => select(key, e.target.value)}><option value="global">Global</option>{choices.map(([id,n]) => <option key={id} value={id}>{n}</option>)}</select></label>
    </div>
    <ViewStatus
      view={{commodity:key, geo: worldwide || (mode==="explore"&&panel==="prices") ? "global" : geo}}
      names={{product:product.name, country:worldwide ? "Worldwide comparison" : mode==="explore"&&panel==="prices" ? "World prices" : geo === "global" ? "Global" : (allCountries.get(geo) ?? geo)}}
      note={mode==="explore"&&panel==="prices" ? "monthly benchmarks" : mode==="explore"&&panel==="compare"?(worldwide?undefined:"comparison"):`figures for ${product.year ?? "an unknown year"}`}
    />
    </div>
    {mode === "explore" && <>
      <div className="sections" role="group" aria-label="Indicator views">
        {Object.entries(options).map(([id,label]) =>
          <button key={id} aria-pressed={panel === id} onClick={() => select(key,geo,id)}>{label}</button>)}
      </div>
      {panel === "map" && <>
        <Atlas product={product} selected={geo} selectedName={allCountries.get(geo)} metric={metric}
          onSelect={id => select(key,id)} onMetric={m => select(key,geo,panel,m)}/>
        {profile && <button className="primary" onClick={() => select(key,geo,"trade")}>Trade and stocks in {profile.name} <Icon name="arrow"/></button>}
      </>}
      {panel === "compare" && <>
        <FoodComparison key={geo} manifest={release.manifest} data={result.data}
          geo={geo} country={allCountries.get(geo) ?? "Global"} current={key}
          worldwide={worldwide} onScope={world=>select(key,geo,"compare",metric,world)}
          onPick={id=>select(id,worldwide?"global":geo,"trade")}/>
        <details className="fold"><summary>Browse the full catalogue ({publishedCount} foods)</summary>
      <h2>Foods covered</h2>
      <p className="figure-note">We have country figures for {publishedCount} food products. Select a group or food to explore it.</p>
      <div className="product-groups" aria-label="Filter product catalogue">{groups.map(([id,label])=><button key={id} className="visual-button" aria-pressed={group===id} onClick={()=>setGroup(id)}>{label}</button>)}</div>
      {visibleProducts.length===0&&<p role="status">Figures are unavailable for this group. This does not mean there is no production or trade. See Sources &amp; methods.</p>}
      <div className="commodity-grid">{visibleProducts.map(([id,p]) => <article className="commodity-panel" key={id}>
        <h3>{p.name}</h3><p>{p.role}</p><p><strong>{Object.keys(p.countries).length}</strong> country records · {p.year ?? "no year"}</p>
        <p>{p.price ? <>{p.price.plain_name}: {number(p.price.latest_value, 1)} {p.price.unit} ({monthWords(p.price.latest_period)} · {priceAge(p.price.latest_period)})</> : "No international reference price available"}</p>
        <a href={href("commodities", undefined, {commodity:id, geo})}>Explore {p.name.toLowerCase()}</a>
      </article>)}</div>
        </details>
      </>}
      {panel === "prices" && <>
        <h2>{product.name} on world markets</h2>
        <PriceTrend price={product.price}/>
        {geo !== "global" && <p><a href={hasFile(release.manifest,"monitor.json")?href("watch",undefined,{commodity:key,geo,section:"local"}):href("briefs",undefined,{commodity:key,geo})}>Check local price coverage for {allCountries.get(geo)} →</a></p>}
      <h2>Energy and fertilizer prices</h2><div className="commodity-grid">{Object.values(release.world.prices).filter(p => ["urea_price","dap_price","potash_price","oil_price","gas_price"].includes(p.id)).map(p => <article className="commodity-panel" key={p.id}><h3>{p.plain_name}</h3><strong>{number(p.latest_value,1)} {p.unit}</strong><p>{monthWords(p.latest_period)} · {percent(p.change_over_year_pct)} change from a year earlier</p></article>)}</div>
      <p className="figure-note">These are international reference prices, not the price a particular farmer paid. The size and timing of any effect on harvests depend on local costs and planting decisions.</p>
        <p className="figure-note">World Bank commodity price data · <a href={href("watch",undefined,{commodity:key,geo})}>Check recent changes</a></p>
      </>}
      {panel === "trade" && <>
        <div className="section-top">
          <h2>{product.name} · {geo === "global" ? "Global trade" : allCountries.get(geo)}</h2>
          {profile && <a href={href("briefs",undefined,{commodity:key,geo})}>Country brief <Icon name="arrow"/></a>}
        </div>
        <p className="figure-note">FAOSTAT · {product.year ?? "Year unavailable"} · Item {product.item_code} · {product.role}. Each product form is reported separately.</p>
      {geo === "global" ? <><div className="visual-grid"><RankedBars title="Largest reported exporters" unit="t" rows={product.exporters.slice(0,8).map(c=>({id:c.iso3,name:c.name,value:c.exports_t}))} onSelect={id=>select(key,id)}/><RankedBars title="Largest reported importers" unit="t" rows={imports.slice(0,8).map(c=>({id:c.iso3,name:c.name,value:c.imports_t!}))} onSelect={id=>select(key,id)}/></div>
        <details className="fold"><summary>See the leading buyers and sellers in tonnes</summary><div className="commodity-grid">
        <article className="commodity-panel"><h3>Largest exporters</h3>{product.exporters.length ? <ol>{product.exporters.map(c => <li key={c.iso3}><a href={href("commodities",undefined,{commodity:key,geo:c.iso3})}>{c.name}</a> — {t(c.exports_t)}</li>)}</ol> : <p>Not available.</p>}</article>
        <article className="commodity-panel"><h3>Largest importers</h3>{imports.length ? <ol>{imports.slice(0,12).map(c => <li key={c.iso3}><a href={href("commodities",undefined,{commodity:key,geo:c.iso3})}>{c.name}</a> — {t(c.imports_t)}</li>)}</ol> : <p>Not available.</p>}</article>
        </div></details>
      </> : profile ? <>
        <div className="commodity-grid country-facts">{[
          ["Produced at home",t(profile.production_t),profile.flags.production],
          ["Bought from abroad",t(profile.imports_t),profile.flags.imports],
          ["Sold abroad",t(profile.exports_t),profile.flags.exports],
          ["Share bought from abroad",percent(profile.gross_import_share_pct),"Imports as a share of what the country had available to use. Can pass 100% where a country sells most of it on again."],
          ["Held in store at the start of the year",t(profile.opening_stocks_t),profile.stock_note ? "Not published. See below." : profile.flags.opening_stocks],
          ["How long that would last",profile.estimated_cover_months == null ? "Not available" : number(profile.estimated_cover_months,1)+" months","Opening stocks divided by average monthly supply. Actual use can vary through the year."],
        ].map(([label,value,note]) => <article className="commodity-panel" key={label}><h3>{label}</h3><strong className="commodity-value">{value}</strong><p className="figure-note">{sourceWords(note as string | undefined)}</p></article>)}</div>
        {profile.stock_note ? <p className="notice"><strong>Why there is no stock figure here. </strong>{profile.stock_note}</p> : null}
        <p className="figure-note">Stock estimates tell us little about who holds the food or how quickly it could reach buyers.</p>
        <h3>Where imports come from</h3>
        {hasFile(release.manifest,"monitor.json")&&<p><a href={href("watch",undefined,{commodity:key,geo,section:"supply"})}>Check Canadian exports, shipping and fertilizer suppliers →</a></p>}
        <p>{profile.supplier_basis === "importer_reported" ? "These shares use the importing country’s records of purchases from each supplier." : profile.supplier_basis === "exporter_mirrored" ? "For this food and year, we use the quantities that suppliers reported selling to this country. Some suppliers may be missing." : "No usable records identify suppliers for this food and country."} {profile.supplier_year&&profile.supplier_year!==profile.year? "Supplier figures are for "+profile.supplier_year+" and the supply balance is for "+profile.year+". We do not compare coverage across years.":profile.supplier_coverage_pct!=null?"Observed flows account for "+percent(profile.supplier_coverage_pct)+" of recorded imports.":"Comparable supplier coverage is unavailable."}</p>
        <div className="visual-grid">
        <RankedBars title="Largest observed suppliers — share of reported bilateral flows" unit="%" rows={profile.suppliers.slice(0,8).map(s=>({id:s.iso3,name:s.name,value:s.share_pct}))}/>
        <SupplierNetwork profile={profile}/>
        </div>
        <details className="fold"><summary>Recorded suppliers, quantities and shares</summary>
        {profile.suppliers.length ? <div className="commodity-table" tabIndex={0}><table><caption>Observed supplier flows · {profile.supplier_year??profile.year}</caption><thead><tr><th>Supplier</th><th>Tonnes</th><th>Share</th><th>Where the figure comes from</th></tr></thead><tbody>{profile.suppliers.map(s => <tr key={s.iso3}><th scope="row">{s.name}</th><td>{number(s.quantity_t)}</td><td>{percent(s.share_pct)}</td><td>{sourceWords(s.flag)}</td></tr>)}</tbody></table></div> : <p>No supplier-by-supplier trade figures available.</p>}
        </details>
        <details className="fold"><summary>Production, imports and exports over time</summary>
        <CountryTrends profile={profile}/>
        <h3>Earlier years</h3><div className="commodity-table" tabIndex={0}><table><caption>Annual quantities in tonnes, same product form</caption><thead><tr><th>Year</th><th>Production</th><th>Imports</th><th>Exports</th></tr></thead><tbody>{profile.history.map(y => <tr key={y.year}><th scope="row">{y.year}</th><td>{number(y.production)}</td><td>{number(y.imports)}</td><td>{number(y.exports)}</td></tr>)}</tbody></table></div>
        </details>
        <h3>What this means for households</h3><p>National food inflation minus general inflation: {profile.food_price_gap ? number(profile.food_price_gap.gap_pct_points,1)+" percentage points ("+monthWords(profile.food_price_gap.period)+")" : "Not available"}. Unable to afford a healthy diet: {profile.healthy_diet_unaffordable ? percent(profile.healthy_diet_unaffordable.value)+" ("+profile.healthy_diet_unaffordable.year+")" : "Not available"}. Neither indicator is specific to this commodity.</p>
      </> : <div className="missing-note"><p>No annual records for {product.name.toLowerCase()} in {allCountries.get(geo)}. Imports and production are unknown.</p><button className="text-action" onClick={()=>select(key,geo,"compare")}>See other foods in {allCountries.get(geo)} →</button></div>}
      <ExposurePlot product={product} selected={geo} onSelect={id=>select(key,id)}/>
        {key === "wheat" && <p><a href={href("countries")}>Detailed wheat country figures</a></p>}
      </>}
      <details className="fold"><summary>How to read the indicators</summary><IndicatorGuide/></details>
    </>}
    {mode === "stress" && <>
      <p className="commodity-warning"><strong>Illustrative scenario.</strong> The starting values are assumptions. We spread annual shipments evenly across months. The results describe gaps in shipments and cannot predict shortages or prices.</p>
      {supplier && actualSupplier && actualSupplier.iso3!==supplier && profile ? <section className="example-block">
        <h2>No recorded supplier flow for {supplier}</h2>
        <p>The annual trade data for {profile.name} have no comparable record for this supplier. Monthly departures can cover different years and product definitions. Select a recorded supplier to run the calculation.</p>
        <label>Recorded supplier<select value="" onChange={e=>changeScenario({supplier:e.target.value})}>
          <option value="" disabled>Choose a supplier</option>
          {profile.suppliers.map(s=><option key={s.iso3} value={s.iso3}>{s.name}</option>)}
        </select></label>
      </section> : geo === "global" || !profile || !actualSupplier ? <div className="example-block">
        <h2>{geo === "global" ? "Choose a country to begin" : "No supplier figures for this selection"}</h2>
        <p>{geo === "global" ? "A shipment interruption needs a buyer and a supplier. Choose a country above or try an example." : "The published records cannot support a shipment test here. Try a different food or country."}</p>
        <a className="primary" href={href("stress",undefined,{commodity:"wheat",geo:"EGY"})}>Try wheat shipments to Egypt <Icon name="arrow"/></a>
      </div> : <>

        <div className="experiment">
          <div className="assume">
            <div className="section-top"><h2>Assumptions</h2><button className="text-action" title="Reset shipment assumptions" onClick={reset}><Icon name="reset"/> Reset</button></div>
        <label>Which supplier stops or reduces shipments?<select value={actualSupplier.iso3} onChange={e=>changeScenario({supplier:e.target.value})}>{profile.suppliers.map(s=><option key={s.iso3} value={s.iso3}>{s.name}</option>)}</select></label>
        <div className="commodity-grid commodity-controls">
          <label>Share of shipments lost: {stop}%<input type="range" min="0" max="100" step="1" value={stop} aria-valuetext={`${stop} per cent of shipments`} onChange={e=>changeScenario({stop:+e.target.value})}/></label>
          <label>Duration · {months} {months === 1 ? "month" : "months"}<input type="range" min="1" max="12" value={months} aria-valuetext={`${months} month${months===1?"":"s"}`} onChange={e=>changeScenario({months:+e.target.value,delay:Math.min(delay,+e.target.value-1)})}/></label>
          <label>Share of lost shipments to replace: {replacement}%<input type="range" min="0" max="100" step="1" value={replacement} aria-valuetext={`${replacement} per cent replaced`} onChange={e=>changeScenario({replacement:+e.target.value})}/></label>
          <label>Alternative capacity (% of usual flow) · {capacity}%<input type="range" min="0" max="100" step="1" value={capacity} aria-valuetext={`${capacity} per cent of normal shipments`} onChange={e=>changeScenario({capacity:+e.target.value})}/></label>
          <label>Months before replacement begins · {delay} {delay===1?"month":"months"}<input disabled={months===1} type="range" min="0" max={months-1} value={delay} aria-valuetext={`${delay} month${delay===1?"":"s"} before replacement begins`} onChange={e=>changeScenario({delay:+e.target.value})}/></label>
        </div>
          </div>
          <div className="result-frame">
            <div className="overline">Cumulative gap after {months} {months===1?"month":"months"}</div>
            <h2>{actualSupplier.name} → {profile.name}</h2>
            <p className="figure-note">{product.name} · {t(actualSupplier.quantity_t)} recorded in {profile.supplier_year ?? profile.year} · FAOSTAT</p>
            {scenarioRows.filter(s=>s.id === key).map(s => s.early && s.late &&
              <div key={s.id}>
                <RankedBars title="Estimated gap in tonnes" unit="t" rows={[
                  {id:"none",name:"No action",value:s.early.gross},
                  {id:"late",name:"Delayed action",value:s.late.residual},
                  {id:"early",name:"Early action",value:s.early.residual}
                ]}/>
                <p className="result-diff" role="status">{!stop ? "There is no shipment loss under these assumptions."
                : !delay ? "Both responses begin immediately, so their shipment gaps are the same."
                : !replacement || !capacity ? "Neither response can replace shipments with these settings."
                : <>Acting now reduces the gap by <strong>{number(Math.max(0,s.late.residual-s.early.residual),2)} tonnes</strong> compared with waiting {delay} {delay === 1 ? "month" : "months"}.</>}</p>
              </div>)}
            <p className="figure-note">Other buyers may also compete for the same shipments.</p>
            <button type="button" className="text-action" aria-expanded={showLink} onClick={()=>setShowLink(!showLink)}>{showLink?"Hide link":"Share shipment scenario"}</button>
            {showLink && <div className="scenario-link">
              <label>Link to these shipment assumptions<input type="text" readOnly onFocus={e=>e.target.select()} onClick={e=>e.currentTarget.select()} value={scenarioLink}/></label>
              <p className="figure-note">Copy this link to reopen the supplier, food, country and shipment settings with the latest release. The separate cost and harvest exercises use their own defaults.</p>
            </div>}
          </div>
        </div>
        <label className="commodity-check"><input type="checkbox" checked={compound} onChange={e=>changeScenario({compound:e.target.checked})}/> Also test the same interruption for other foods. Results are calculated separately and are not added together.</label>
        <LeadTime key={key+geo+actualSupplier.iso3+resetId} food={key} profile={profile} supplier={actualSupplier} settings={settings} setDelay={delay=>changeScenario({delay})}/>
        <details className="fold" open={compound}><summary>Shipment estimates and reporting basis</summary>
        <div className="commodity-table" tabIndex={0}><table><caption>{nameFor(profile)} · possible unfilled shipments (tonnes); foods shown separately</caption><thead><tr><th>Commodity / year</th><th>Reporting basis</th><th>No action</th><th>Early action</th><th>Delayed action</th></tr></thead><tbody>{scenarioRows.map(s=><tr key={s.id}><th scope="row">{s.name} · {s.year ?? "unknown"}</th><td>{s.flow == null ? "Unknown" : s.basis?.replaceAll("_"," ")}</td><td>{t(s.early?.gross)}</td><td>{t(s.early?.residual)}</td><td>{t(s.late?.residual)}</td></tr>)}</tbody></table></div>
        </details>
        <p className="figure-note">Early action starts immediately. Delayed action begins after the chosen wait. Replacement is limited by available time and capacity. We do not model competition, seasonal supply or substitution between foods.</p>
        <ShipmentTimeline annualFlow={actualSupplier.quantity_t} stop={stop} months={months} replacement={replacement} delay={delay} capacity={capacity}/>
        <details className="fold"><summary>Compare the costs of acting early and waiting</summary>
        {(() => {
          const after = (d:number) => { const r = shipmentScenario(actualSupplier.quantity_t, stop, months, replacement, d, capacity); return {replacedT:r.offset, shortT:r.residual}; };
          return <AvoidableLoss key={key+":"+geo+":"+actualSupplier.iso3+":"+resetId} productName={product.name} benchmark={product.price?.latest_value ?? null}
            benchmarkPeriod={product.price?.latest_period}
            unit={product.price?.unit ?? null} early={after(0)} late={after(delay)}
            tonnesAfter={after} delay={delay} months={months}/>;
        })()}
        </details>
        <details className="fold"><summary>What if the harvest also falls?</summary>
        <CompoundLab key={key+":"+geo+":"+actualSupplier.iso3+":"+resetId} profile={profile} supplier={actualSupplier}/>
        </details>
        <h3>What officials and importers should check</h3><div className="commodity-grid"><article className="commodity-panel"><strong>Importers</strong><p>Check how much other suppliers can sell, how to pay for it and when it could arrive.</p></article><article className="commodity-panel"><strong>Government</strong><p>Check which stocks can actually be released, whether families need help buying food, and whether buying elsewhere would leave other countries short.</p></article></div>
      </>}
      <p><a href={href("what-if")}>Detailed wheat scenario, including other buyers</a></p>
    </>}
    <details className="fold"><summary>Evidence and methods</summary><dl>{Object.entries(method).map(([id,value])=><div key={id}><dt><strong>{id.replaceAll("_"," ")}</strong></dt><dd>{value}</dd></div>)}</dl><ul>{Object.entries(sources).map(([id,url])=><li key={id}><a href={url}>{id}</a>{Object.hasOwn(provider_updated,id) ? " · provider update "+(provider_updated[id] || "unknown") : ""}</li>)}</ul><p>Release {release.manifest.release_id}. Data dates differ by source. <a href={href("how")}>Data and methods</a></p></details>
  </section>;
}
