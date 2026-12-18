import {Monitoring} from "./Monitoring";
import { HouseholdBuffer } from "./HouseholdBuffer";
import { ViewStatus } from "./ViewStatus";
import { countryMenu, foodMenu } from "../lib/options";
import { useEffect,useState } from "react";
import {loadCommodityIndex,coverageFor,type CommodityRelease,priceSignals} from "../lib/commodities";
import { hasFile, readVerified } from "../lib/data";
import { ExternalEvidence } from "./ExternalEvidence";
import { ApiEvidence } from "./ApiEvidence";
import { SpatialEvidence,ValidationEvidence,AuthenticatedEvidence } from "./AdvancedEvidence";
import { AssessmentArchive } from "./AssessmentArchive";
import { KeyTerms, ThreatGuide } from "./ReaderGuide";
import { DecisionDesk } from "./DecisionDesk";
import { monthWords } from "../lib/format";
import { href, type Route } from "../lib/router";
import type { Release,Price } from "../lib/types";
import { RankedBars,SeriesChart } from "./EvidenceVisuals";
import {EnsoStatus} from "./EnsoStatus";
import {ReportStream} from "./ReportStream";
type ContextIndicator={code:string;label:string;unit:string;limitation:string;source:string;url:string;status:string;records:Record<string,{year:number;value:number}>};
type Context={schema_version:number;retrieved_at:string;indicators:Record<string,ContextIndicator>};
const fmt=(n:number|null|undefined)=>n==null?"Unknown":new Intl.NumberFormat("en",{maximumFractionDigits:2}).format(n);
import { choose, selection } from "../lib/context";
const relevant=(p:Price,commodity:string,benchmark:string|undefined)=>commodity==="all"||p.id===benchmark||["urea_price","dap_price","potash_price","oil_price","gas_price"].includes(p.id);
export function DecisionIntelligence({release,route,mode}:{release:Release;route:Route;mode:"overview"|"watch"|"briefs"|"methods"}){
 const [data,setData]=useState<CommodityRelease|null>(null);
 const [context,setContext]=useState<Context|null>(null);
 const [error,setError]=useState("");
 const { geo: requestedGeo, commodity } = selection(route.query);
 const sections = { prices: "Prices", climate: "Weather", ...(hasFile(release.manifest,"monitor.json")?{supply:"Trade and inputs",local:"Markets and households"}:{}), reports: "Reports and hazards", gaps: "Coverage gaps" };
 const section = route.query.get("section") || "prices";
 const panel = Object.hasOwn(sections,section) ? section : "prices";
 const [metric,setMetric]=useState<"gross_import_share_pct"|"supplier_hhi"|"imports_t">("gross_import_share_pct");
 const [expanded,setExpanded]=useState(false);
 useEffect(()=>{let stop=false;loadCommodityIndex(release.manifest).then(d=>{if(!stop)setData(d)}).catch(e=>{if(!stop)setError(String(e))});if(hasFile(release.manifest,"country-context.json"))readVerified<Context>(release.manifest,"country-context.json").then(c=>{if(!stop)setContext(c)}).catch(e=>{if(!stop)setError(String(e))});return()=>{stop=true}},[release.manifest]);
 const names:Record<string,string>=data?.country_names||Object.fromEntries(Object.values(data?.products||{}).flatMap(p=>Object.values(p.countries).map(r=>[r.iso3,r.name])));
 const products=data?.products||{};
 const selected=commodity==="all"||Object.hasOwn(products,commodity)?commodity:"all";
 const geo = !data || requestedGeo==="global" || Object.hasOwn(names,requestedGeo) ? requestedGeo : "global";
 const country=geo==="global"?"Global":names[geo]||geo;
 const benchmark=selected==="all"?undefined:products[selected]?.price?.id;
 // Shared with the overview so the two pages cannot report different counts.
 const {current:eligible,moving:signals,stale:excluded}=priceSignals(release.world.prices,p=>relevant(p,selected,benchmark));
 const coverage=data?coverageFor(data):{};
 const coverageRows=Object.values(coverage);
 const countryRows=Object.entries(products).filter(([id])=>selected==="all"||id===selected).flatMap(([id,p])=>p.countries[geo]?[{id,name:p.name,year:p.year,r:p.countries[geo]}]:[]);
 const change = (p:string,g:string) => choose(route, { commodity:p, geo:g });
 const link=(page:string,p=selected,g=geo)=>href(page,undefined,{commodity:p==="all"&&["commodities","stress"].includes(page)?"wheat":p,geo:g});
 const titles={overview:"Latest figures",watch:"The threats",briefs:"Country briefs",methods:"Sources and methods"};
 const leads = {
   watch: "Compare prices, weather, trade and household conditions. A change in one of these measures does not establish a local shortage.",
   briefs: "Choose a country and food to assemble a dated brief with sources, uncertainties and questions to check locally.",
   methods: "Check when the publishers last changed their figures and what each measure can tell you.",
   overview: "Latest figures."
 };
 const foodName=selected==="all"?"All products":(products[selected]?.name ?? selected);
 // Each menu is sorted against the other control's current value, so the
 // reader can see before choosing whether figures exist for the pair.
 const foods=foodMenu(data,geo,country);
 const places=countryMenu(data,selected,foodName);
 const relevantPrices = Object.fromEntries(Object.entries(release.world.prices).filter(([,p]) => relevant(p,selected,benchmark)));
 const old = Object.values(relevantPrices).filter(p => excluded.includes(p));
 return <section className="intelligence">
 {mode === "methods"
   ? <h2>{titles[mode]}</h2>
   : <><p className="overline">{mode === "watch" ? "03 · Monitoring" : "06 · Country evidence"}</p><h1>{titles[mode]}</h1></>}
 <p className="lede">{leads[mode]}</p>
 {error&&<p role="alert">Some detail evidence is unavailable: {error}</p>}
 {!data && !error && <p role="status">Loading food and country choices…</p>}
 {data && <KeyTerms/>}
 {data && <div className="picker-dock">
  <div className="commodity-filter">
   <label>Food product
    <select aria-label="Commodity" value={selected} onChange={e=>change(e.target.value,geo)}>
     <option value="all">All products</option>
     {foods.withoutData.length===0
       ? foods.withData.map(c=><option value={c.id} key={c.id}>{c.name}</option>)
       : <><optgroup label={"With figures for "+country}>{foods.withData.map(c=><option value={c.id} key={c.id}>{c.name}</option>)}</optgroup>
           <optgroup label={"No figures for "+country}>{foods.withoutData.map(c=><option value={c.id} key={c.id}>{c.name}</option>)}</optgroup></>}
    </select>
   </label>
   <label>Country
    <select aria-label="Country" value={geo} onChange={e=>change(selected,e.target.value)}>
     <option value="global">Global</option>
     {places.withoutData.length===0
       ? places.withData.map(c=><option key={c.id} value={c.id}>{c.name}</option>)
       : <><optgroup label={"With figures for "+foodName.toLowerCase()}>{places.withData.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>
           <optgroup label={"No figures for "+foodName.toLowerCase()}>{places.withoutData.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</optgroup></>}
    </select>
   </label>
   {(foods.note||places.note)&&<p className="picker-note">{[foods.note,places.note].filter(Boolean).join(" ")} The rest stay in the menu, grouped separately.</p>}
  </div>
  <ViewStatus
    view={{commodity:selected, geo}}
    names={{product:foodName, country}}
  />
  </div>}
 {mode === "watch" && <div className="sections" role="group" aria-label="Threats">
   {Object.entries(sections).map(([id,label]) => <button key={id} aria-pressed={panel === id}
     onClick={() => choose(route,{commodity:selected,geo},{section:id})}>{label}</button>)}
 </div>}
 {mode === "briefs" && data && (geo === "global" || selected === "all") &&
   <div className="example-block">
     <h2>{geo === "global" ? "Choose a country to begin" : "Choose a food for the downloadable brief"}</h2>
     <p>Each brief brings together trade, food prices, rainfall and reported hazards. Try one of these examples.</p>
     <div className="start-links"><a href={link("briefs","rice","BGD")}>Milled rice in Bangladesh →</a>
     <a href={link("briefs","wheat","CAN")}>Wheat in Canada →</a></div>
   </div>}
 {mode==="briefs"&&geo!=="global"&&selected!=="all"&&data&&<DecisionDesk release={release} data={data} geo={geo} commodity={selected} country={country} mode={mode}/>}
 {mode==="watch" && data && ["supply","local","gaps","climate"].includes(panel) &&
   <Monitoring key={release.manifest.release_id} release={release} scope={{geo,country,food:selected,names,price:products[selected]?.price}} panel={panel}/>}
 {mode==="watch" && panel==="prices" && <>
 <h2>What has changed on world markets?</h2>
 <p className="figure-note">Energy and fertilizer prices apply across foods. Country selections affect local evidence only.</p>
 {selected!=="all" && !benchmark && data && <p className="missing-note">There is no matching world price for {products[selected]?.name.toLowerCase()} in this release. The prices below cover energy and fertilizer.</p>}
 <p>{eligible.length === 1 ? "One international price is recent enough to assess." : eligible.length + " international prices are recent enough to assess."} {!eligible.length?"":signals.length===0?"None of them has moved unusually.":signals.length===1?"One of them has moved more than it usually does.":"Of these, "+signals.length+" have moved more than they usually do."} {old.length>0&&<>{old.length===1?"One other price is":old.length+" other prices are"} too old to judge, and {old.length===1?"is":"are"} left out.</>}</p>
 {eligible.length===0?<p>No recent prices for this selection.</p>:signals.length===0?<p>These international prices are within their usual range of change. Other prices and hazards may be missing.</p>:<div className="visual-grid">{signals.slice(0,signals.length).map(p=>{
   const input=["urea_price","dap_price","potash_price","oil_price","gas_price"].includes(p.id);
   const rising=p.climb_reading.state!=="falling";
   return <article className="visual-panel" key={p.id}><p className="commodity-kicker">{rising?"Rising unusually fast":"Falling unusually fast"}</p><h3>{p.plain_name}</h3><strong className="commodity-value">{fmt(p.latest_value)} {p.unit}</strong><p>{monthWords(p.latest_period)} · {p.change_over_year_pct==null?"change over a year not available":p.change_over_year_pct===0?"unchanged from a year earlier":(p.change_over_year_pct>0?"up ":"down ")+fmt(Math.abs(p.change_over_year_pct))+"% on a year earlier"}</p><p><strong>Why it matters:</strong> {input?"Farm and transport costs may change. How much and how soon depends on local prices and contracts.":"This may put pressure on buyers but does not show what families pay or how much food is available."}</p><p><strong>What to check:</strong> {input?"Check input costs, when contracts expire and whether other suppliers are available before planting.":"Check local prices, reliance on affected suppliers and usable stocks before changing purchasing or food assistance."}</p><p className="figure-note">These figures do not establish a deadline for action. <a href="https://www.worldbank.org/en/research/commodity-markets">World Bank benchmark source</a> · <a href={link("commodities")}>Check import reliance</a> · <a href={link("stress")}>Try a possible interruption</a></p></article>;
 })}</div>}
 {old.length>0&&<details className="visual-panel"><summary>Older prices not used to assess recent changes ({old.length})</summary><ul>{old.map(p=><li key={p.id}>{p.plain_name}: last reading {monthWords(p.latest_period)}</li>)}</ul></details>}
 {eligible.length>0&&<SeriesChart title="Selected international benchmarks over time" unit="100 = that price at the start of the series" series={[...signals, ...eligible.filter(p => !signals.includes(p))].slice(0,4).map(p=>{const base=p.history.find(v=>v.value>0)?.value;return {name:p.plain_name,points:p.history.map(v=>({period:v.period,value:base?v.value/base*100:null}))}})}/>}
 <details className="fold"><summary>All recent benchmarks for this selection ({eligible.length})</summary>
   <div className="commodity-table" tabIndex={0}>
     <table><caption>World Bank · Annual change from the same month a year earlier</caption>
       <thead><tr><th>Price</th><th>Month</th><th>Value</th><th>Annual change</th></tr></thead>
       <tbody>{eligible.map(p => <tr key={p.id}><th scope="row">{p.plain_name}</th><td>{monthWords(p.latest_period)}</td><td>{fmt(p.latest_value)} {p.unit}</td><td>{p.change_over_year_pct == null ? "Unknown" : fmt(p.change_over_year_pct)+"%"}</td></tr>)}</tbody>
     </table>
   </div>
 </details>
 </>}
 {geo!=="global" && selected!=="all" && mode==="watch" && panel==="prices" && <p><a href={link("briefs",selected,geo)}>Check local prices, imports and stocks in {country} →</a></p>}
 {geo!=="global"&&selected==="all"&&(mode==="briefs" || (mode==="watch" && panel==="prices"))&&<section className="visual-panel"><h2>Imports and stocks in {country}</h2><p>Compare one measure at a time. Import share can exceed 100% when a country sells food on to other buyers. Supplier concentration runs from 0 to 1, with higher values indicating fewer dominant suppliers.</p><label>Compare indicator<select value={metric} onChange={e=>setMetric(e.target.value as typeof metric)}><option value="gross_import_share_pct">Imports as share of available supply (%)</option><option value="supplier_hhi">Reliance on a few suppliers (HHI)</option><option value="imports_t">Imports (t)</option></select></label><RankedBars title="Up to 12 foods with the highest reported values" unit={metric==="imports_t"?"t":metric==="supplier_hhi"?"":"%"} rows={countryRows.filter(x=>x.r[metric]!=null).sort((a,b)=>b.r[metric]!-a.r[metric]!).slice(0,12).map(x=>({id:x.id,name:x.name+" · "+(metric==="supplier_hhi"?x.r.supplier_year??x.year:x.year),value:x.r[metric]!}))} onSelect={id=>change(id,geo)}/><div className="commodity-table" tabIndex={0}><table><caption>Annual figures for {country} by food</caption><thead><tr><th>Product</th><th>Year</th><th>Imports (t)</th><th>Gross share (%)</th><th>Supplier concentration (0–1)</th><th>Stock cover (months)</th></tr></thead><tbody>{countryRows.map(x=><tr key={x.id}><th scope="row"><a href={link("commodities",x.id)}>{x.name}</a></th><td>{x.year}</td><td>{fmt(x.r.imports_t)}</td><td>{fmt(x.r.gross_import_share_pct)}</td><td>{x.r.supplier_hhi==null ? "Unknown" : <>{x.r.supplier_hhi.toFixed(3)}{x.r.supplier_year && x.r.supplier_year!==x.year ? " ("+x.r.supplier_year+")" : ""}</>}</td><td>{fmt(x.r.estimated_cover_months)}</td></tr>)}</tbody></table></div></section>}
 {mode==="briefs" && geo!=="global" && <>
 <details className="fold"><summary>Household budgets and affordability</summary><HouseholdBuffer geo={geo} country={country} manifest={release.manifest}/></details>
 <details className="fold"><summary>Environment, nutrition and infrastructure</summary>
 {mode==="briefs"&&<section className="visual-panel"><p>Country context, not live crop conditions. Water stress is not drought; electricity access is not cold-chain capacity. Latest available observation per indicator, with its own year.</p>{!context?<p>Additional context has not been published in this snapshot.</p>:geo==="global"?<p>Select a country to examine structural indicators. {Object.values(context.indicators).filter(i=>i.status==="available").length} indicator feeds contain records.</p>:<div className="visual-grid">{Object.values(context.indicators).map(i=>{const v=i.records[geo];return <article className="source-tile" key={i.code}><h3>{i.label}</h3><strong>{v?fmt(v.value)+" "+i.unit:"Unknown"}</strong><p>{v?"Observation year "+v.year:i.status}</p><p className="figure-note">{i.limitation} <a href={i.url}>Source & definition</a></p></article>})}</div>}</section>}
 </details>
 <details className="fold"><summary>Local reports and previous assessments</summary>
 {mode==="briefs"&&<ReportStream release={release} geo={geo} countryName={country} limit={6}/>}
 {mode==="briefs"&&<AssessmentArchive release={release}/>}
 </details>
 </>}
 {mode === "watch" && panel === "climate" && <>
   <p className="scope">Rainfall is a geographic observation. It applies across foods and may differ from conditions in a specific growing region.</p>
   <SpatialEvidence release={release} geo={geo} onCountry={id=>change(selected,id)} allowed={names}/>
   <EnsoStatus release={release} context={{commodity:selected,geo}}/>
 </>}
 {mode === "watch" && panel === "reports" && <>
   <ReportStream release={release} geo={geo} countryName={country} limit={8}/>
   <ApiEvidence release={release} geo={geo} commodity={selected} compact/>
   <ExternalEvidence release={release} commodity={selected} country={country} geo={geo} compact/>
 </>}
 {mode === "watch" && panel === "gaps" && <>
   <ThreatGuide route={route}/>
   <section className="visual-panel"><h2>What we still need to know</h2>
     <p>Reported departures cannot tell us when food reached a buyer. The site has limited evidence on delivery contracts, usable local reserves, cold storage and last-mile access. Market prices and household assessments cover selected places and periods.</p>
     <p>Check these gaps with suppliers and local agencies before deciding to act. <a href={href("how")}>Data and methods →</a></p>
   </section>
 </>}
 {mode==="methods"&&hasFile(release.manifest,"monitor.json")&&<details className="fold"><summary>Source dates, coverage and reuse conditions</summary><Monitoring release={release} scope={{geo,country,food:selected,names}} panel="gaps"/></details>}
 {mode==="methods"&&<><ValidationEvidence release={release}/><AuthenticatedEvidence release={release} geo={geo}/></>}
 {mode==="methods"&&<section className="visual-panel"><h2>Which figures are available?</h2><p>Number of countries with each figure, including reported zeros. More records do not necessarily mean more reliable figures.</p><div className="commodity-table" tabIndex={0}><table><caption>Country counts by product and indicator</caption><thead><tr>{["Product","Year","Profiles","Production","Imports","Exports","Suppliers","Aligned suppliers","Stock cover","Latest price reading"].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{coverageRows.map(c=><tr key={c.name}><th scope="row">{c.name}</th><td>{c.year??"—"}</td><td>{c.countries}</td><td>{c.production_t}</td><td>{c.imports_t}</td><td>{c.exports_t}</td><td>{c.suppliers}</td><td>{c.aligned_suppliers}</td><td>{c.estimated_cover_months}</td><td>{c.price_period?monthWords(c.price_period):"—"}</td></tr>)}</tbody></table></div><p className="figure-note">Release build: {release.manifest.generated_at_utc}; WDI retrieval: {context?.retrieved_at||"not recorded in this release"}. Provider update dates are shown in the source directory.</p></section>}
 {mode==="briefs"&&geo!=="global"&&selected!=="all"&&<section className="visual-panel"><h2>Before sharing this brief</h2><p>Check the figures with people who buy, store or distribute this food in {country}. A change in a world price may never reach local shops.</p><p><a href={link("briefs","all",geo)}>Compare imports and stocks across foods in {country} →</a></p><button className="visual-button" onClick={()=>setExpanded(!expanded)} aria-expanded={expanded}>{expanded?"Hide":"Show"} review checklist</button>{expanded&&<ol><li>Confirm event and observation dates.</li><li>Check exact product and reporting period.</li><li>Verify physical stocks, alternative capacity and delivery time.</li><li>Compare early and delayed action, including equity and displaced buyers.</li><li>Record assumptions and revisit after the next observation.</li></ol>}<p><a href="https://bdzion.github.io/canada-food-system-observatory/#/">Canada Food System Observatory</a> · <a href="https://bdzion.github.io/canada-food-stress-test/">Canada Food System Stress Test</a> · <a href={link("stress")}>Global scenario laboratory</a></p></section>}
 </section>;
}
