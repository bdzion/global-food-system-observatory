import {ApiEvidence} from "./ApiEvidence";
import {useState,useEffect,type ReactNode} from "react";
import {type Release,type Price} from "../lib/types";
import {type CalendarRow,type Monitor,type Feed,type Meta,type Series,type Layer,type Shipment,
        fmt,when,lastPoint,older,ipcText,localBenchmark} from "../lib/monitor";
import {readVerified,hasFile} from "../lib/data";
import {href} from "../lib/router";
import {SeriesChart} from "./EvidenceVisuals";

type Names=Record<string,string>;
type Scope={geo:string;country:string;food:string;names:Names;price?:Price|null};
type Sources=Monitor["sources"];
const nameOf=(names:Names,iso:string)=>names[iso]??iso;
const countryRows=<T extends CalendarRow,>(rows:T[],geo:string)=>geo==="global"?rows:rows.filter(r=>r.iso===geo);
const points=(r:Series)=>Object.entries(r.series).sort(([a],[b])=>a.localeCompare(b))
  .map(([period,value])=>({period:period.replace("-","M"),value}));

function Pick<T>({label,rows,onChoose,current,name}:{label:string;rows:T[];current:T;onChoose:(index:number)=>void;name:(row:T)=>string}){
  return <label>{label}<select value={rows.indexOf(current)} onChange={e=>onChoose(+e.target.value)}>
    {rows.map((r,i)=><option key={i} value={i}>{name(r)}</option>)}
  </select></label>;
}
function Citation({src,period}:{src:Meta;period?:string}){
  return <div className="obs-note">
    {src.status==="retained"&&<strong>Refresh failed. Showing the last verified snapshot. </strong>}
    {older(src,period)&&<strong>This record is older than expected. </strong>}
    <p>{src.scope}</p>
    <a href={src.url}>{src.credit}</a>{src.updated&&" · updated "+src.updated.split("-").reverse().join("-")} · <a href={src.terms}>Terms</a>
    {src.retrieved&&" · retrieved "+when(src.retrieved.slice(0,10))}
    {!!src.failed?.length&&<p>Partial coverage. Requests failed for {src.failed.join(", ")}.</p>}
  </div>;
}
function Frame({source,children,title,period}:{source:Meta;children:ReactNode;title:string;period?:string}){
  const gap=source.status==="unavailable"||source.status==="rights_review";
  return <section className="obs-box">
    <p className="overline">{source.kind} · {source.frequency}</p>
    <h2>{title}</h2>
    {gap?<p role="status">{source.status==="rights_review"?"Reuse terms need review.":"No verified response for this release."} Conditions remain unknown.</p>:children}
    <Citation src={source} period={period}/>
  </section>;
}
function Metric({label,children}:{label:string;children:ReactNode}){
  return <div className="obs-metric"><span>{label}</span><strong>{children}</strong></div>;
}

function Grain({feed,scope}:{feed:Feed<Shipment>;scope:Scope}){
  const {geo,food,names,country}=scope;
  const [idx,set]=useState(0);
  const rows=feed.rows.filter(r=>(food==="all"||r.food===food)&&(geo==="global"||geo==="CAN"||geo===r.iso))
    .sort((a,b)=>b.period.localeCompare(a.period)||lastPoint(b)-lastPoint(a));
  const r=rows[idx]??rows[0];
  const title=(row:Shipment)=>nameOf(names,row.iso)+" · "+(row.food==="rapeseed"?"canola":row.food);
  const yearAgo=r?.series[(Number(r.period.slice(0,4))-1)+r.period.slice(4)];
  return <Frame source={feed} title="What has Canada shipped?" period={r?.period}>
    {!r?<p>No matched Canadian export record for this selection. <a href={href("watch",undefined,{section:"supply",geo:"BGD",commodity:"wheat"})}>Explore wheat exports to Bangladesh →</a></p>:
    <>
    {(geo==="CAN"||geo==="global")&&<p>Canada is the exporter. Choose a destination to inspect monthly departures.</p>}
    {rows.length>1?<Pick label="Destination and grain" rows={rows} current={r} name={title} onChoose={set}/>:<h3>Canada → {title(r)}</h3>}
    <div className="obs-pair"><Metric label={"Latest recorded month · "+when(r.period)}>{fmt(lastPoint(r),2)} t</Metric>
      <Metric label="Same month a year earlier">{yearAgo==null?"No record":fmt(yearAgo)+" t"}</Metric></div>
    <SeriesChart title={"Exports to "+nameOf(names,r.iso)} unit="tonnes" series={[{name:"Licensed facilities",points:points(r)}]}/>
    <p>Check arrival records and delivery dates in {nameOf(names,r.iso)} before interpreting a change as a supply interruption.</p>
    <a href={href("stress",undefined,{geo:r.iso,commodity:r.food,from:"CAN"})}>Test a delay in shipments to {geo==="global"||geo==="CAN"?nameOf(names,r.iso):country} →</a>
    </>}
  </Frame>;
}

function Ports({src}:{src:Sources["ports"]}){
  const [index,pick]=useState(0);
  const rows=src.rows;
  const port=rows[index];
  const diff=port&&port.previous>0?100*(port.value/port.previous-1):null;
  return <Frame source={src} title="Has dry-bulk traffic changed?" period={port?.period}>
    {port&&<>
      <p>Global shipping context. Choose a crossing independently of the food and country above.</p>
      <Pick label="Maritime crossing" rows={rows} name={p=>p.label} current={port} onChoose={pick}/>
      <div className="obs-pair">
        <Metric label={"14 days to "+when(port.period)}>{fmt(port.value,0)} passages</Metric>
        <Metric label="Previous 14 days">{fmt(port.previous,0)} passages</Metric>
      </div>
      <p aria-live="polite">{diff==null?"No percentage change can be calculated.":Math.abs(diff)<0.05?"Passage counts were unchanged.":fmt(Math.abs(diff))+"% "+(diff>0?"more":"fewer")+" passages than in the preceding period."} Check whether the selected trade actually uses this crossing.</p>
      <div className="obs-bars">{Object.entries(port.series).slice(-14).map(([d,v])=><div key={d}><span>{when(d).split(" ").slice(0,2).join(" ")}</span>
        <span className="obs-track"><i style={{width:100*v/Math.max(1,...Object.values(port.series))+"%"}}/></span><span>{v}</span></div>)}</div>
    </>}
  </Frame>;
}

function Inputs({src,scope}:{src:Sources["fertilizer"];scope:Scope}){
  const {geo,names}=scope;
  const [idx,set]=useState(0);
  const rows=countryRows(src.rows,geo).sort((a,b)=>nameOf(names,a.iso).localeCompare(nameOf(names,b.iso))||a.label.localeCompare(b.label));
  const r=rows[idx]??rows[0];
  return <Frame source={src} title="Who supplies fertilizer?" period={r?.period}>
    {!r?<p>No partner breakdown for {scope.country} in this release.</p>:<>
      <Pick label="Importing country and nutrient" rows={rows} current={r} onChoose={set} name={v=>nameOf(names,v.iso)+" · "+v.label}/>
      <p><strong>{fmt(r.value)} tonnes</strong> of {r.label.toLowerCase().split(" (")[0]} equivalent from {r.partners} recorded {r.partners===1?"supplier":"suppliers"} in {r.period}.</p>
      <div className="obs-bars wide">{r.suppliers.map(p=><div key={p.iso}>
        <span>{p.name} <small>({p.flag||"–"})</small></span>
        <span className="obs-track"><i style={{width:p.share+"%"}}/></span><span>{fmt(p.share)}%</span>
      </div>)}</div>
      <p className="figure-note">Up to five leading sources. A indicates official figures, E estimates, I imputed values and X an external source. Farming inputs cover multiple crops.</p>
    </>}
  </Frame>;
}

function Rates({src,scope}:{src:Sources["rates"];scope:Scope}){
  const {geo,names,price}=scope;
  const [idx,set]=useState(0);
  const rows=countryRows(src.rows,geo).sort((a,b)=>nameOf(names,a.iso??"").localeCompare(nameOf(names,b.iso??"")));
  const rate=rows[idx]??rows[0];
  const series=rate?localBenchmark(rate,price):[], p=series.at(-1);
  const prev=p&&series.find(v=>v.period===String(+p.period.slice(0,4)-1)+p.period.slice(4));
  return <Frame source={src} title="What does the world price mean in local currency?" period={p?.period.replace("M","-")??rate?.period}>
    {!rate?<p>No matching exchange-rate series for {scope.country}.</p>:<>
      {rows.length>1&&<Pick label="Reference currency" rows={rows} current={rate} name={r=>nameOf(names,r.iso!)+" · "+r.label} onChoose={set}/>}
      {p?<><p>{price?.plain_name} · {when(p.period)} · matching monthly observations</p>
        <div className="obs-pair"><Metric label="International benchmark">US$ {fmt(p.world,2)}/t</Metric>
        <Metric label={"× "+fmt(p.rate,5)+" "+rate.label+" per US dollar"}>{fmt(p.value,2)} {rate.label}/t</Metric></div>
        {prev&&<p>Over one year the dollar benchmark changed by {fmt(100*(p.world/prev.world-1))}% and the converted benchmark by {fmt(100*(p.value/prev.value-1))}%.</p>}
        <SeriesChart title="Converted world benchmark" unit={rate.label+" per tonne"} series={[{name:"World Bank × BIS",points:series}]}/>
        <a href="https://www.worldbank.org/en/research/commodity-markets">World Bank commodity prices ↗</a>
      </>:<><p>No matching dollar price per tonne for this food and period. The rate alone is {fmt(lastPoint(rate),5)} {rate.label} per US dollar in {when(rate.period)}.</p>
      <SeriesChart title="Monthly exchange rate" unit={rate.label+" per US dollar"} series={[{name:rate.label,points:points(rate)}]}/></>}
    </>}
  </Frame>;
}

function CropMaps({src,scope}:{src:Sources;scope:Scope}){
  const layers=src.asis.rows;
  const [idx,set]=useState(0), [bad,setBad]=useState("");
  const maps=layers.filter(r=>r.image);
  const choices=maps.length?maps:layers;
  const r=choices[idx]??choices[0];
  const regions=countryRows(src.asap.rows,scope.geo);
  return <>
    <Frame source={src.asis} title="Where are crops under water stress?" period={r?.period}>
      {r&&<>
        <p>Global map for the ten-day reporting period ending {when(r.period)}. Look for the selected area and check whether its crops were growing during this period.</p>
        <Pick label="Growing season" rows={choices} current={r} name={(m:Layer)=>m.label+" · "+when(m.period)} onChoose={set}/>
        {r.image&&r.image!==bad?<figure className="obs-map">
          <a href={r.image}><img src={r.image} loading="lazy" alt={"FAO global agricultural stress index on cropland, "+r.label+", "+when(r.period)+". Open the original map for its legend and regional detail."} onError={()=>setBad(r.image!)}/></a>
          <figcaption>FAO ASIS · {r.label} · <a href={r.image}>Open full-size map ↗</a></figcaption>
        </figure>:<p>The catalogue lists this period. <a href={src.asis.url}>Check the original map at FAO ↗</a></p>}
        <p>Shading indicates the share of cropland affected within each reporting area. Check the map legend for the difference between low stress, land outside its growing season and missing observations.</p>
        <details><summary>Published layers and reporting periods</summary><ul>{layers.map(l=><li key={l.id}>{when(l.period)} · {l.layer}</li>)}</ul></details>
      </>}
    </Frame>
    <details className="fold"><summary>Compare JRC ASAP regional crop warnings</summary>
      <Frame source={src.asap} title="What do regional crop warnings show?" period={src.asap.latest}>
        {!regions.length?<p>No verified regional classification for {scope.country}.</p>:<>
        <p>Latest regional records, up to 30 shown. Follow the JRC link for definitions and full coverage.</p>
        <ul>{regions.slice().sort((a,b)=>b.period.localeCompare(a.period)).slice(0,30).map((row,i)=>
          <li key={i}>{row.label} ({row.iso}) · {when(row.period)} · {row.classification}</li>)}</ul></>}
      </Frame>
    </details>
  </>;
}

function Policy({src,food}:{src:Sources["policy"];food:string}){
  const [only,filter]=useState(false);
  const rows=src.rows.filter(n=>!only||n.topics.includes(food)||n.topics.includes("fertilizer"));
  return <Frame source={src} title="Which trade measures need checking?">
    <p>Global notices across reporting members. The index checks the wording of the public listing. A listed measure may have expired or changed.</p>
    {food!=="all"&&<label><input type="checkbox" checked={only} onChange={e=>filter(e.target.checked)}/> Only titles matching this product or fertilizer</label>}
    {rows.length?<ul className="obs-list">{rows.map(r=><li key={r.url}>
      <strong>{r.label}</strong> · <a href={r.url}>{r.description} ↗</a>
      <p>Reported start {when(r.period)} · {r.end?"reported end "+when(r.end):"no end date in listing"} · {r.code}</p>
    </li>)}</ul>:<p>No matching titles on the page checked. Other measures may exist.</p>}
    <p>Confirm scope with the customs authority before changing a procurement plan.</p>
  </Frame>;
}

function Retail({src,scope}:{src:Sources["fews"];scope:Scope}){
  const [idx,pick]=useState(0);
  const rows=countryRows(src.rows,scope.geo);
  const r=rows[idx]??rows[0];
  return <Frame source={src} title="What did shoppers pay at this market?" period={r?.period}>
    {!r?<p>No eligible FEWS NET retail series for {scope.country}. <a href={href("watch",undefined,{section:"local",commodity:scope.food,geo:"global"})}>Explore all reporting markets →</a></p>:<>
      <p>This sample covers different foods. Select the exact variety and unit separately from the international benchmark.</p>
      <Pick label="FEWS NET market and product" rows={rows} current={r} onChoose={pick}
        name={v=>[nameOf(scope.names,v.iso),v.market,v.label,v.origin,v.currency+" / "+v.unit.replaceAll("_"," ")].filter(Boolean).join(" · ")}/>
      <p><strong>{fmt(lastPoint(r),2)} {r.currency} per {r.unit.replaceAll("_"," ")}</strong> · {r.market}, {when(r.period)}</p>
      <div className="obs-bars">{Object.entries(r.series).sort().map(([d,v])=><div key={d}><span>{when(d)}</span>
        <span className="obs-track"><i style={{width:100*v/Math.max(1,...Object.values(r.series))+"%"}}/></span>
        <span>{fmt(v,2)}</span></div>)}</div>
    </>}
  </Frame>;
}

function Household({src,scope}:{src:Sources["ipc"];scope:Scope}){
  const [idx,pick]=useState(0);
  const countries=[...new Set(countryRows(src.rows,scope.geo).map(r=>r.iso))].sort((a,b)=>nameOf(scope.names,a).localeCompare(nameOf(scope.names,b)));
  const iso=countries[idx]??countries[0];
  const rows=src.rows.filter(r=>r.iso===iso).sort((a,b)=>a.start.localeCompare(b.start));
  const today=new Date().toISOString().slice(0,10);
  return <Frame source={src} title="How many people face acute food insecurity?" period={rows.at(-1)?.period}>
    {!rows.length?<p>No matched IPC assessment for {scope.country}. <a href={href("watch",undefined,{geo:"global",section:"local",commodity:scope.food})}>See reporting countries →</a></p>:<>
      <p>Crisis or worse (IPC Phase 3 or above) across foods. The bar shows the share of people covered by each analysis.</p>
      {countries.length>1&&<Pick label="IPC reporting country" current={iso} rows={countries} onChoose={pick} name={v=>nameOf(scope.names,v)}/>}
      {rows.map((r,i)=><article className="obs-ipc" key={i}>
        <h3>{r.label==="current"?"Assessment":r.label==="first projection"?"First projection":"Second projection"} · {nameOf(scope.names,iso)}</h3>
        <p>Analysis dated {when(r.period)}{r.end<today?" · period ended":r.start>today?" · future period":" · within stated period"}</p>
        <span className="obs-track" aria-hidden="true"><i style={{width:r.value*100/r.assessed+"%"}}/></span>
        <p>{ipcText(r)}.</p>
      </article>)}
      <p>Do not add these periods together. Check <a href="https://www.ipcinfo.org/ipc-country-analysis/">the country analysis</a> for geography, assumptions and revisions. <a href="https://data.humdata.org/dataset/global-acute-food-insecurity-country-data">HDX national file ↗</a></p>
    </>}
  </Frame>;
}

function Status({src}:{src:Sources}){
  return <section className="obs-box"><h2>What was available at the last check?</h2>
    <p>The observation date can be much earlier than the download. Open a source for its coverage, retrieval date and terms.</p>
    {Object.values(src).map(f=><details className="obs-status" key={f.label}><summary>{f.label} · {f.status==="rights_review"?"rights under review":f.status}{f.latest?" · "+when(f.latest):""}</summary>
      <p>{f.frequency} · last checked {when(f.checked.slice(0,10))}. {f.rows.length} records. A record may be one series, assessment period, map layer or notice.</p>
      <Citation src={f} period={f.latest}/>
    </details>)}
  </section>;
}

export function Monitoring({release,scope,panel}:{release:Release;scope:Scope;panel:string}){
  const [data,set]=useState<Monitor|null>(null), [err,fail]=useState(false);
  const {manifest}=release;
  const present=hasFile(manifest,"monitor.json");
  useEffect(()=>{
    let active=true;
    if(present)readVerified<Monitor>(manifest,"monitor.json").then(d=>{if(active)set(d)}).catch(()=>{if(active)fail(true)});
    return ()=>{active=false};
  },[manifest,present]);
  if(!present)return null;
  if(err||!data)return <p role="status">{err?"The additional evidence could not be verified. Please check back after the next release.":"Checking the published evidence…"}</p>;
  const s=data.sources;
  return <div className="obs" key={scope.geo+scope.food+panel}>
    {panel==="supply"&&<>
      <Grain feed={s.grain} scope={scope}/>
      <details className="fold"><summary>Compare vessel traffic at a crossing</summary><Ports src={s.ports}/></details>
      <details className="fold"><summary>Trace fertilizer imports by nutrient</summary><Inputs src={s.fertilizer} scope={scope}/></details>
      <details className="fold"><summary>Review WTO trade notifications</summary><Policy src={s.policy} food={scope.food}/></details>
    </>}
    {panel==="local"&&<>
      <Rates src={s.rates} scope={scope}/>
      <details className="fold"><summary>Check WFP retail prices by market</summary><ApiEvidence release={release} geo={scope.geo} commodity={scope.food} names={scope.names} compact marketsOnly/></details>
      <details className="fold"><summary>Compare FEWS NET retail observations</summary><Retail src={s.fews} scope={scope}/></details>
      <details className="fold"><summary>Examine IPC assessments and projections</summary><Household src={s.ipc} scope={scope}/></details>
    </>}
    {panel==="climate"&&<CropMaps src={s} scope={scope}/>}
    {panel==="gaps"&&<Status src={s}/>}
  </div>;
}
