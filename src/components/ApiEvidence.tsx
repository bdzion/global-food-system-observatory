import { monthWords } from "../lib/format";
import {useEffect,useState} from "react";
import type {Release} from "../lib/types";
import {hasFile,readVerified} from "../lib/data";
import {SeriesChart} from "./EvidenceVisuals";
type Point={period:string;value:number;baseline?:number|null;anomaly?:number|null;season?:string;baseline_n?:number};
type Source={name:string;url:string;endpoint:string;cadence:string;status:string;limitation:string;licence?:string};
type Market={product:string;commodity:string;admin1:string;market_id:string;market:string;unit:string;currency:string;points:Point[]};
type Site={iso3:string;name:string;latitude:number;longitude:number;status:string;retrieved_at?:string;indicators:Record<string,{unit:string;series:Point[]}>};
type Country={iso3:string;url:string;status:string;licence?:string;licence_url?:string;provider_updated?:string;retrieved_at?:string;series:Market[]};
type Evidence={schema_version:number;retrieved_at:string;enso:Source&{series:Point[];unit:string};climate:Source&{sites:Site[]};domestic:Source&{countries:Country[]}};
const fmt=(v:number|null|undefined)=>v==null?"Unknown":new Intl.NumberFormat("en",{maximumFractionDigits:2}).format(v);
export function ApiEvidence({release,geo,commodity,compact,marketsOnly=false,names={}}:{release:Release;geo:string;commodity:string;compact:boolean;marketsOnly?:boolean;names?:Record<string,string>}){
 const [data,setData]=useState<Evidence|null>(null),[err,setErr]=useState(""),[site,setSite]=useState(""),[country,setCountry]=useState(""),[market,setMarket]=useState(0),[show,setShow]=useState(!compact);
 useEffect(()=>{if(!hasFile(release.manifest,"api-evidence.json"))return;let stop=false;readVerified<Evidence>(release.manifest,"api-evidence.json").then(v=>{if(!stop)setData(v)}).catch(e=>{if(!stop)setErr(String(e))});return()=>{stop=true}},[release.manifest]);
 useEffect(()=>{setMarket(0);setCountry("");setSite("")},[geo,commodity]);
 if(!data)return <section className="visual-panel"><h2>Weather and local food prices</h2><p>{err?"Evidence could not be loaded: "+err:hasFile(release.manifest,"api-evidence.json")?"Loading API evidence…":"This validated snapshot predates the new API feeds. No observations are inferred."}</p></section>;
 const {enso,climate,domestic}=data;
 const sites=climate.sites.filter(s=>geo==="global"||s.iso3===geo);
 const active=sites.find(s=>s.name===site)||sites[0];
 const countries=domestic.countries.filter(c=>geo==="global"||c.iso3===geo);
 const hasMarket=(c:Country)=>c.series.some(r=>commodity==="all"||r.product===commodity);
 const activeCountry=countries.find(c=>c.iso3===country)||countries.find(hasMarket)||countries[0];
 const rows=(activeCountry?.series||[]).filter(r=>commodity==="all"||r.product===commodity);
 const activeMarket=rows[market]||rows[0];
 const recent=enso.series.at(-1);
 const oneyear=activeMarket?.points.find(p=>p.period===((+activeMarket.points.at(-1)!.period.slice(0,4)-1)+"M"+activeMarket.points.at(-1)!.period.slice(5)));
 const last=activeMarket?.points.at(-1);
 const yoy=last&&oneyear&&oneyear.value>0?100*(last.value/oneyear.value-1):null;
 const retail=<>
   <h3>Domestic retail food prices</h3>
   <p>WFP publishes eligible observations in {domestic.countries.filter(c=>c.series.length>0).length} of {domestic.countries.length} countries checked. {domestic.countries.filter(hasMarket).length} have a match for this product selection.</p>
   {activeCountry?<><label>Reporting country<select value={activeCountry.iso3} onChange={e=>{setCountry(e.target.value);setMarket(0)}}>{countries.map(c=><option key={c.iso3} value={c.iso3}>{names[c.iso3]??c.iso3}{!hasMarket(c)?" · no match":""}</option>)}</select></label>
   <p>{activeCountry.status.replaceAll("_"," ")} · <a href={activeCountry.url}>WFP / HDX dataset</a> · {activeCountry.licence_url?<a href={activeCountry.licence_url}>{activeCountry.licence}</a>:activeCountry.licence||"licence not verified"}{activeCountry.retrieved_at&&" · retrieved "+activeCountry.retrieved_at.slice(0,10)}</p>
   {activeMarket?<><label>Market and food type<select value={rows.indexOf(activeMarket)} onChange={e=>setMarket(+e.target.value)}>{rows.map((r,i)=><option key={i} value={i}>{r.commodity} · {r.market} · {r.currency}/{r.unit}</option>)}</select></label>
   <SeriesChart title={activeMarket.commodity+" — "+activeMarket.market} unit={activeMarket.currency+" / "+activeMarket.unit} series={[{name:"Actual retail price",points:activeMarket.points}]}/>
   <p>Latest reading in {monthWords(last?.period)} · {fmt(last?.value)} {activeMarket.currency}/{activeMarket.unit} · change from a year earlier {yoy==null?"unknown":fmt(yoy)+"%"}</p>
   <p>This price represents one market. Check other markets and household purchasing conditions before assessing assistance or procurement.</p>
   </>:<p>No matching local price figures for this food.</p>}</>:<p>No local market figures are available for this country.</p>}
   <p className="figure-note">{domestic.limitation}</p>
 </>;
 if(marketsOnly)return <section className="obs-box">{retail}</section>;
 return <section className="visual-panel"><p className="commodity-kicker">Published weather and market figures</p><h2>Weather and local food prices</h2><p>Weather and local prices tell us different things. A change in one does not prove a change in the other.</p><div className="visual-grid">{[enso,climate,domestic].map(s=><article className="source-tile" key={s.name}><h3><a href={s.url}>{s.name}</a></h3><p><strong>{s.status}</strong> · {s.cadence}</p><p>{s===enso&&recent?fmt(recent.value)+" °C · "+recent.season+" "+recent.period.slice(0,4):s===climate?climate.sites.filter(x=>x.status==="available").length+" of "+climate.sites.length+" pilot sites available":domestic.countries.filter(x=>x.status==="available").length+" of "+domestic.countries.length+" pilot countries available"}</p><p className="figure-note">{s.limitation}</p></article>)}</div><button className="visual-button" aria-expanded={show} onClick={()=>setShow(!show)}>{show?"Hide":"Explore"} figures and charts</button>
 {show&&<><h3>El Niño and La Niña</h3>{enso.status==="available"?<SeriesChart title="Pacific Ocean temperature difference from normal (three-month average)" unit="°C" series={[{name:"RONI",points:enso.series.slice(-36)}]}/>:<p>NOAA series unavailable.</p>}<p className="figure-note">Regional rainfall effects require local evidence. No ENSO phase or production loss is inferred from a single observation.</p>
 <h3>Weather at selected farming-region locations</h3>{active?<><label>Monitoring location<select value={active.name} onChange={e=>setSite(e.target.value)}>{sites.map(s=><option key={s.name}>{s.name}</option>)}</select></label><p>{active.latitude}, {active.longitude} · {active.status} · retrieved {active.retrieved_at||"unknown"}</p>{Object.entries(active.indicators).map(([key,v])=><SeriesChart key={key} title={key==="T2M"?"Mean monthly air temperature":"Mean daily precipitation rate during month"} unit={v.unit} series={[{name:"NASA POWER",points:v.series},{name:"1991–2020 same-month mean",points:v.series.map(p=>({period:p.period,value:p.baseline??null}))}]}/>)}<p className="figure-note">Check crop calendar and field-level evidence before interpreting this point as agricultural stress.</p></>:<p>No selected monitoring location in this country.</p>}
 {retail}</>}
 </section>;
}
