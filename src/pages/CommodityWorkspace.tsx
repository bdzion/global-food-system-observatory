import { BufferMatrix } from "../components/BufferMatrix";
import { ViewStatus } from "../components/ViewStatus";
import { useEffect, useState } from "react";
import { readScenario, writeScenario } from "../lib/scenarioParams";
import { ShipmentTimeline } from "../components/ShipmentTimeline";
import { IndicatorGuide } from "../components/ReaderGuide";
import { CompoundLab } from "../components/CompoundLab";
import { AvoidableLoss } from "../components/AvoidableLoss";
import { WorldEvidenceMap, RankedBars, PriceTrend, CountryTrends, SupplierNetwork, ExposurePlot } from "../components/EvidenceVisuals";
import { loadCommodities, shipmentScenario, priceAge, type CommodityRelease, type CommodityProfile } from "../lib/commodities";
import { href, type Route } from "../lib/router";
import { monthWords, tonnes } from "../lib/format";
import type { Release } from "../lib/types";

type Mode = "overview" | "explore" | "stress";
type Result = { kind: "loading" } | { kind: "legacy" } | { kind: "error"; message: string } | { kind: "ready"; data: CommodityRelease; selection:string; compound:boolean };
const STORE = "gfso.commodity-context.v1";
const readPreference = (key: string, fallback: string) => {
  try { return JSON.parse(localStorage.getItem(STORE) || "{}")[key] || fallback; }
  catch { return fallback; }
};
const number = (v: number | null | undefined, digits = 0) => v == null ? "Not available" : new Intl.NumberFormat("en", { maximumFractionDigits: digits }).format(v);
const percent = (v: number | null | undefined) => v == null ? "Not available" : number(v, 1) + "%";
const t = (v: number | null | undefined) => v == null ? "Not available" : tonnes(v);
const nameFor = (p: CommodityProfile | undefined) => p?.name || "Unknown country";

/* FAO marks every figure with a one-letter flag saying where it came from.
 * The letters mean nothing to a reader, and a page that prints "X" beside a
 * number is asking them to go and look it up. */
const FLAG_WORDS: Record<string, string> = {
  A: "Reported by the country",
  E: "Estimated by FAO",
  I: "Filled in from the trading partner's figures",
  X: "Supplied by another organization",
};
const sourceWords = (note: string | undefined) => {
  if (!note) return "No source given";
  const words = note.split(",").map(f => FLAG_WORDS[f.trim()]).filter(Boolean);
  return words.length ? words.join("; ") : note;
};

/** Says whether what follows answers to the picker or is the same for everyone. */
function Scope({ children, sub }: { children: React.ReactNode; sub: string }) {
  return (
    <p className="scope">
      <span className="scope-tag">{children}</span>
      <span className="scope-sub">{sub}</span>
    </p>
  );
}

export function CommodityWorkspace({ release, route, mode }: { release: Release; route: Route; mode: Mode }) {
  const [result, setResult] = useState<Result>({ kind: "loading" });
  const [selected, setSelected] = useState<string>(() => route.query.get("commodity") || readPreference("commodity", "wheat"));
  const [iso, setIso] = useState<string>(() => route.query.get("geo") || readPreference("geo", "global"));
  // Seeded from the URL so a shared link opens the scenario it describes.
  const seed = readScenario(route.query);
  const [stop, setStop] = useState(seed.stop);
  const [months, setMonths] = useState(seed.months);
  const [replacement, setReplacement] = useState(seed.replacement);
  const [capacity, setCapacity] = useState(seed.capacity);
  const [delay, setDelay] = useState(seed.delay);
  const [supplier, setSupplier] = useState(seed.supplier);
  const [compound, setCompound] = useState(seed.compound);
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

  useEffect(() => {
    const product = route.query.get("commodity");
    const geography = route.query.get("geo");
    if (product) setSelected(product);
    if (geography) setIso(geography);
    if (product || geography) {
      try { localStorage.setItem(STORE, JSON.stringify({ commodity: product || readPreference("commodity", "wheat"), geo: geography || readPreference("geo", "global") })); } catch { /* optional */ }
      setSupplier("");
    }
  }, [route.query]);

  // Mirror the scenario into the query string. replaceState, not pushState:
  // a slider drag would otherwise bury the reader's previous page under a
  // hundred history entries. The link updates, the back button still leaves.
  useEffect(() => {
    if (mode !== "stress") return;
    const next = writeScenario(route.query, {
      stop, months, replacement, capacity, delay, compound, supplier,
    });
    const url = href(route.page, route.id, Object.fromEntries(next));
    if (url !== window.location.hash.replace(/^#/, "") && url !== window.location.hash) {
      window.history.replaceState(null, "", url);
    }
  }, [mode, stop, months, replacement, capacity, delay, compound, supplier]);

  function select(product: string, geography: string) {
    setSelected(product); setIso(geography); setSupplier("");
    try { localStorage.setItem(STORE, JSON.stringify({ commodity: product, geo: geography })); } catch { /* optional */ }
    const query = new URLSearchParams(route.query);
    query.set("commodity", product); query.set("geo", geography);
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
  const allCountries = new Map<string, string>();
  for (const p of Object.values(products)) for (const c of Object.values(p.countries)) allCountries.set(c.iso3, c.name);
  const choices = [...allCountries].sort((a,b) => a[1].localeCompare(b[1]));
  const geo = iso === "global" || allCountries.has(iso) ? iso : "global";
  const profile = product.countries[geo];
  const actualSupplier = profile?.suppliers.find(s => s.iso3 === supplier) || profile?.suppliers[0];
  const scenarioRows = profile && actualSupplier
    ? Object.entries(products).filter(([id]) => id === key || (compound && ["wheat","maize","soybeans","rice","palm_oil","soybean_oil","chicken","eggs"].includes(id) && !(key === "rice_paddy" && id === "rice") && id !== key))
      .map(([id, p]) => {
        const buyer = p.countries[geo];
        const flow = buyer?.suppliers.find(s => s.iso3 === actualSupplier.iso3);
        return { id, name: p.name, year: buyer?.supplier_year??p.year, basis: buyer?.supplier_basis, flow: flow?.quantity_t,
          early: flow ? shipmentScenario(flow.quantity_t, stop, months, replacement, 0, capacity) : null,
          late: flow ? shipmentScenario(flow.quantity_t, stop, months, replacement, delay, capacity) : null };
      }) : [];
  const imports = [...countries].filter(c => c.imports_t != null).sort((a,b) => b.imports_t! - a.imports_t!);
  const title = {overview:"A connected global food system",explore:"The indicators",stress:"Possible timelines"}[mode];
  const groupOf = (id:string) => products[id].group || (id === "soybeans" ? "oils" : "staples");
  const groups = [["all","All products"],["staples","Staple crops"],["oils","Oilseeds & edible oils"],["pulses","Pulses"],["animal","Animal-source foods"],["fresh","Fresh foods"]];
  const visibleProducts = Object.entries(products).filter(([id])=>group==="all"||groupOf(id)===group);
  const publishedCount = Object.values(products).filter(p=>Object.keys(p.countries).length>0).length;
  return <section className="commodity-workspace">
    <div className="commodity-intro">
      <p className="commodity-kicker">A research project · not an official warning system</p>
      <h1>{title}</h1>
      <p className="lede">{mode==="stress"?"Choose a country, a food and a supplier. Explore what might happen if shipments were interrupted, and compare acting now with acting later. These are scenarios, not forecasts.":"Find out how food is produced and traded, where countries depend on imports and what may help them cope with a disruption. Annual figures describe existing dependencies, not today’s shortages."}</p>
    </div>
    {mode==="explore"&&<IndicatorGuide/>}
    <div className="picker-dock">
    <div className="commodity-filter" aria-label="Choose a food and a country">
      <label>Food product<select aria-label="Commodity" value={key} onChange={e => select(e.target.value, geo)}>{Object.entries(products).map(([id,p]) => <option key={id} value={id}>{p.name}</option>)}</select></label>
      <label>Country<select aria-label="Country" value={geo} onChange={e => select(key, e.target.value)}><option value="global">Global</option>{choices.map(([id,n]) => <option key={id} value={id}>{n}</option>)}</select></label>
    </div>
    <ViewStatus
      view={{commodity:key, geo}}
      names={{product:product.name, country:geo === "global" ? "Global" : (allCountries.get(geo) ?? geo)}}
      note={`figures for ${product.year ?? "an unknown year"}`}
    />
    </div>
    {(mode === "overview" || mode === "explore") && <WorldEvidenceMap product={product} selected={geo} onSelect={id=>select(key,id)}/>}
    {(mode === "overview" || mode === "explore") && <>
      <Scope sub="The food catalogue and the shared input prices; the same whatever you pick.">Worldwide</Scope>
      <BufferMatrix
        products={products as never}
        foods={["wheat","maize","rice","soybeans","barley","sorghum"]
          .filter(id => products[id])
          .map(id => ({ id, name: products[id].name }))}
        current={key}
        onPick={id => select(id, geo)}
      />

      <h2>Foods covered</h2>
      <p className="figure-note">We have country figures for {publishedCount} food products. Select a group or food to explore it.</p>
      <div className="product-groups" aria-label="Filter product catalogue">{groups.map(([id,label])=><button key={id} className="visual-button" aria-pressed={group===id} onClick={()=>setGroup(id)}>{label}</button>)}</div>
      {visibleProducts.length===0&&<p role="status">Figures are unavailable for this group. This does not mean there is no production or trade. See Sources &amp; methods.</p>}
      <div className="commodity-grid">{visibleProducts.map(([id,p]) => <article className="commodity-panel" key={id}>
        <h3>{p.name}</h3><p>{p.role}</p><p><strong>{Object.keys(p.countries).length}</strong> country records · {p.year ?? "no year"}</p>
        <p>{p.price ? <>{p.price.plain_name}: {number(p.price.latest_value, 1)} {p.price.unit} ({monthWords(p.price.latest_period)} · {priceAge(p.price.latest_period)})</> : "No international reference price available"}</p>
        <a href={href("commodities", undefined, {commodity:id, geo})}>Explore {p.name.toLowerCase()}</a>
      </article>)}</div>
      <h2>Shared pressures: energy and fertilizer</h2><div className="commodity-grid">{Object.values(release.world.prices).filter(p => ["urea_price","dap_price","potash_price","oil_price","gas_price"].includes(p.id)).map(p => <article className="commodity-panel" key={p.id}><h3>{p.plain_name}</h3><strong>{number(p.latest_value,1)} {p.unit}</strong><p>{monthWords(p.latest_period)} · {percent(p.change_over_year_pct)} different from a year earlier</p></article>)}</div>
      <Scope sub="From here on the figures follow the food chosen above, and the country where one is chosen.">For your selection</Scope>
      <p className="figure-note">These are international reference prices, not the price a particular farmer paid. The size and timing of any effect on harvests depend on local costs and planting decisions.</p>
    </>}
    {(mode === "overview" || mode === "explore") && <>
      <PriceTrend price={product.price}/>
      <ExposurePlot product={product} selected={geo} onSelect={id=>select(key,id)}/>
      <h2>{product.name}: {geo === "global" ? "reported trade" : allCountries.get(geo)}</h2>
      <p>{product.role}. Figures are for this exact product only — milled rice is never added to paddy, and soybeans are never added to soybean oil, because they are not the same thing. (FAOSTAT item {product.item_code}.)</p>
      {geo === "global" ? <><div className="visual-grid"><RankedBars title="Largest reported exporters" unit="t" rows={product.exporters.slice(0,8).map(c=>({id:c.iso3,name:c.name,value:c.exports_t}))} onSelect={id=>select(key,id)}/><RankedBars title="Largest reported importers" unit="t" rows={imports.slice(0,8).map(c=>({id:c.iso3,name:c.name,value:c.imports_t!}))} onSelect={id=>select(key,id)}/></div><div className="commodity-grid">
        <article className="commodity-panel"><h3>Largest exporters</h3>{product.exporters.length ? <ol>{product.exporters.map(c => <li key={c.iso3}><a href={href("commodities",undefined,{commodity:key,geo:c.iso3})}>{c.name}</a> — {t(c.exports_t)}</li>)}</ol> : <p>Not available.</p>}</article>
        <article className="commodity-panel"><h3>Largest importers</h3>{imports.length ? <ol>{imports.slice(0,12).map(c => <li key={c.iso3}><a href={href("commodities",undefined,{commodity:key,geo:c.iso3})}>{c.name}</a> — {t(c.imports_t)}</li>)}</ol> : <p>Not available.</p>}</article>
      </div></> : profile ? <>
        <div className="commodity-grid">{[
          ["Grew",t(profile.production_t),profile.flags.production],
          ["Bought from abroad",t(profile.imports_t),profile.flags.imports],
          ["Sold abroad",t(profile.exports_t),profile.flags.exports],
          ["Share bought from abroad",percent(profile.gross_import_share_pct),"Imports as a share of what the country had available to use. Can pass 100% where a country sells most of it on again."],
          ["Held in store at the start of the year",t(profile.opening_stocks_t),profile.stock_note ? "Not published. See below." : profile.flags.opening_stocks],
          ["How long that would last",profile.estimated_cover_months == null ? "Not available" : number(profile.estimated_cover_months,1)+" months","Measured as months of this country’s own use. An FAO estimate, not a count of grain in silos."],
        ].map(([label,value,note]) => <article className="commodity-panel" key={label}><h3>{label}</h3><strong className="commodity-value">{value}</strong><p className="figure-note">{sourceWords(note as string | undefined)}</p></article>)}</div>
        {profile.stock_note ? <p className="notice"><strong>Why there is no stock figure here. </strong>{profile.stock_note}</p> : null}
        <p className="figure-note">We never rank countries on the stock figures, and we do not treat them as grain a government could release tomorrow.</p>
        <h3>Where imports come from</h3>
        <p>{profile.supplier_basis === "importer_reported" ? "This country reports its own purchases, so this is its own account of who it buys from." : profile.supplier_basis === "exporter_mirrored" ? "This country does not report its own purchases. The list below is pieced together from what other countries said they sold it, so it covers only the sellers who do report." : "Neither this country nor its suppliers report this trade in a form we can use."} {profile.supplier_year&&profile.supplier_year!==profile.year? "Supplier evidence is from "+profile.supplier_year+"; supply balance is from "+profile.year+". No cross-year coverage ratio is calculated.":profile.supplier_coverage_pct!=null?"Observed flows account for "+percent(profile.supplier_coverage_pct)+" of recorded imports.":"Comparable supplier coverage is unavailable."}</p>
        {profile.suppliers.length ? <div className="commodity-table" tabIndex={0}><table><caption>Observed supplier flows · {profile.supplier_year??profile.year}</caption><thead><tr><th>Supplier</th><th>Tonnes</th><th>Share</th><th>Where the figure comes from</th></tr></thead><tbody>{profile.suppliers.slice(0,15).map(s => <tr key={s.iso3}><th scope="row">{s.name}</th><td>{number(s.quantity_t)}</td><td>{percent(s.share_pct)}</td><td>{sourceWords(s.flag)}</td></tr>)}</tbody></table></div> : <p>No supplier-by-supplier trade figures available.</p>}
        <RankedBars title="Largest observed suppliers — share of reported bilateral flows" unit="%" rows={profile.suppliers.slice(0,8).map(s=>({id:s.iso3,name:s.name,value:s.share_pct}))}/>
        <SupplierNetwork profile={profile}/>
        <CountryTrends profile={profile}/>
        <h3>Earlier years</h3><div className="commodity-table" tabIndex={0}><table><caption>Annual quantities in tonnes, same product form</caption><thead><tr><th>Year</th><th>Production</th><th>Imports</th><th>Exports</th></tr></thead><tbody>{profile.history.map(y => <tr key={y.year}><th scope="row">{y.year}</th><td>{number(y.production)}</td><td>{number(y.imports)}</td><td>{number(y.exports)}</td></tr>)}</tbody></table></div>
        <h3>What this means for households</h3><p>National food inflation minus general inflation: {profile.food_price_gap ? number(profile.food_price_gap.gap_pct_points,1)+" percentage points ("+monthWords(profile.food_price_gap.period)+")" : "Not available"}. Unable to afford a healthy diet: {profile.healthy_diet_unaffordable ? percent(profile.healthy_diet_unaffordable.value)+" ("+profile.healthy_diet_unaffordable.year+")" : "Not available"}. Neither indicator is specific to this commodity.</p>
      </> : <p>We hold no figures for this crop in this country for that year. That is a gap in what is published, not a statement that the country grows or buys none.</p>}
    </>}
    
    {mode === "stress" && <>
      <p className="commodity-warning"><strong>Scenario, not a forecast.</strong> Past annual shipments are spread evenly across months. Actual shipping schedules, prices, household food access and usable stocks are not predicted. Missing trade figures are not zero.</p>
      {geo === "global" || !profile || !actualSupplier ? <div className="reader-explainer"><h2>Choose a country to begin</h2><p>A shipment interruption only means something for a particular buyer, so this page needs a country before it can work anything out. Pick one above, or start with an example.</p><p><a className="reader-next" href={href("stress",undefined,{commodity:"wheat",geo:"EGY"})}>Try wheat shipments to Egypt →</a></p><p className="figure-note">Egypt buys more wheat than any other country and gets most of it from one supplier, which makes the arithmetic easy to follow. Choosing it here is an illustration, not a judgement about Egypt.</p></div> : <>
        <label>Which supplier stops or reduces shipments?<select value={actualSupplier.iso3} onChange={e=>setSupplier(e.target.value)}>{profile.suppliers.map(s=><option key={s.iso3} value={s.iso3}>{s.name}</option>)}</select></label>
        <div className="commodity-grid commodity-controls">
          <label>Share of shipments lost: {stop}%<input type="range" min="0" max="100" step="5" value={stop} aria-valuetext={`${stop} per cent of shipments`} onChange={e=>setStop(+e.target.value)}/></label>
          <label>For how long: {months} months<input type="range" min="1" max="12" value={months} aria-valuetext={`${months} month${months===1?"":"s"}`} onChange={e=>setMonths(+e.target.value)}/></label>
          <label>Share of lost shipments to replace: {replacement}%<input type="range" min="0" max="100" step="5" value={replacement} aria-valuetext={`${replacement} per cent replaced`} onChange={e=>setReplacement(+e.target.value)}/></label>
          <label>Maximum alternative supply (% of normal shipments from affected supplier): {capacity}%<input type="range" min="0" max="100" step="5" value={capacity} aria-valuetext={`${capacity} per cent of normal shipments`} onChange={e=>setCapacity(+e.target.value)}/></label>
          <label>Months before replacement begins: {delay} months<input type="range" min="0" max="12" value={delay} aria-valuetext={`${delay} month${delay===1?"":"s"} before replacement begins`} onChange={e=>setDelay(+e.target.value)}/></label>
        </div>
        <label className="commodity-check"><input type="checkbox" checked={compound} onChange={e=>setCompound(e.target.checked)}/> Also test the same interruption for other foods. Results are calculated separately and are not added together.</label>
        <div className="commodity-table" tabIndex={0}><table><caption>{nameFor(profile)} · possible unfilled shipments (tonnes); foods shown separately</caption><thead><tr><th>Commodity / year</th><th>Reporting basis</th><th>No action</th><th>Early action</th><th>Delayed action</th></tr></thead><tbody>{scenarioRows.map(s=><tr key={s.id}><th scope="row">{s.name} · {s.year ?? "unknown"}</th><td>{s.flow == null ? "Unknown" : s.basis?.replaceAll("_"," ")}</td><td>{t(s.early?.gross)}</td><td>{t(s.early?.residual)}</td><td>{t(s.late?.residual)}</td></tr>)}</tbody></table></div>
        {scenarioRows.map(s=>s.early&&s.late?<RankedBars key={s.id} title={s.name+" — remaining shipment gap"} unit="t" rows={[{id:"none",name:"No action",value:s.early.gross},{id:"early",name:"Early action",value:s.early.residual},{id:"late",name:"Delayed action",value:s.late.residual}]}/>:null)}
        <p className="figure-note">Early action assumes replacement begins immediately; delayed action starts after the selected lead time. Replacement is capped by the assumed alternative supplier capacity and available time; competing buyers and seasonal availability are not modelled. No aggregation or substitution across products is inferred.</p>
        <ShipmentTimeline annualFlow={actualSupplier.quantity_t} stop={stop} months={months} replacement={replacement} delay={delay} capacity={capacity}/>
        {(() => {
          const after = (d:number) => { const r = shipmentScenario(actualSupplier.quantity_t, stop, months, replacement, d, capacity); return {replacedT:r.offset, shortT:r.residual}; };
          return <AvoidableLoss productName={product.name} benchmark={product.price?.latest_value ?? null}
            unit={product.price?.unit ?? null} early={after(0)} late={after(delay)}
            tonnesAfter={after} delay={delay} months={months}/>;
        })()}
        <CompoundLab key={key+":"+geo+":"+actualSupplier.iso3} profile={profile} supplier={actualSupplier}/>
        <h3>What officials and importers should check</h3><div className="commodity-grid"><article className="commodity-panel"><strong>Importers</strong><p>Check how much other suppliers can sell, how to pay for it and when it could arrive.</p></article><article className="commodity-panel"><strong>Government</strong><p>Check which stocks can actually be released, whether families need help buying food, and whether buying elsewhere would leave other countries short.</p></article></div>
      </>}
      <p><a href={href("what-if")}>Detailed wheat scenario, including other buyers</a></p>
    </>}
    
    {geo!=="global"&&mode==="explore"&&<p><a href={href("watch",undefined,{commodity:key,geo})}>Next: The threats →</a> · <a href={href("briefs",undefined,{commodity:key,geo})}>Country brief →</a></p>}
    <details className="commodity-panel"><summary>Evidence and methods</summary><dl>{Object.entries(method).map(([id,value])=><div key={id}><dt><strong>{id.replaceAll("_"," ")}</strong></dt><dd>{value}</dd></div>)}</dl><ul>{Object.entries(sources).map(([id,url])=><li key={id}><a href={url}>{id}</a>{Object.hasOwn(provider_updated,id) ? " · provider update "+(provider_updated[id] || "unknown") : ""}</li>)}</ul><p>Release {release.manifest.release_id}. Data dates differ by source. <a href={href("how")}>Data and methods</a></p></details>
    {mode !== "stress" && <p><a href={href("commodities","what-if",{commodity:key,geo})}>Next: Possible timelines →</a></p>}
  </section>;
}
