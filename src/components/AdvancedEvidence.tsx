import { monthWords } from "../lib/format";
import {useEffect,useState} from "react";
import {hasFile,readVerified} from "../lib/data";
import type {Release} from "../lib/types";
type Country={name:string;cells:number;valid_cells:number;coverage:number;total_mm:number;normal_mm:number;anomaly_mm:number;anomaly_pct:number|null};
type Spatial={status:string;source:string;url:string;limitation:string;period_start?:string;period_end?:string;retrieved_at?:string;latitude?:number[];longitude?:number[];anomaly_mm?: (number|null)[][];anomaly_pct?: (number|null)[][];valid_cells?:number;countries:Record<string,Country>};
type Score={n:number;tp:number;fp:number;fn:number;tn:number;precision:number|null;recall:number|null;false_positive_rate:number|null;accuracy:number|null};
type Validation={status:string;target:string;method:string;limitation:string;rows:{id:string;name:string;screen:Score;persistence:Score;no_alert:Score}[]};
type Auth={usda:{name:string;status:string;url:string;limitation:string;response_records?:number;comparison?:{comparable_records:number;matching_records:number;status:string};records?:{product:string;country:string;market_year:number;attribute:string;unit:string;value:number;source_calendar_year:number|null;source_month:number|null}[]};hapi:{name:string;status:string;url:string;limitation:string;records:{iso3:string;name:string;phase:string;assessment_type:string;start:string;end:string;population:number;resource_hdx_id:string}[]}};
type Geometry={width:number;height:number;countries:{iso3:string;name:string;d:string}[]};
const fmt=(v:number|null|undefined)=>v==null?"Unknown":new Intl.NumberFormat("en",{maximumFractionDigits:1}).format(v);
const pct=(v:number|null)=>v==null?"—":fmt(v*100)+"%";
function useEvidence<T>(release:Release,name:string){
 const [value,setValue]=useState<T|null>(null),[error,setError]=useState("");
 useEffect(()=>{let stop=false;setValue(null);setError("");if(hasFile(release.manifest,name))readVerified<T>(release.manifest,name).then(v=>{if(!stop)setValue(v)}).catch(e=>{if(!stop)setError(String(e))});return()=>{stop=true}},[release.manifest,name]);
 return {value,error};
}
const colors=["#9c421f","#d58a53","#f4d9af","#f4f3ed","#c5e3e9","#64a7bd","#245c84"];
export function SpatialEvidence({release,geo,onCountry,allowed}:{release:Release;geo:string;onCountry:(id:string)=>void;allowed:Record<string,string>}){
 const {value:s,error}=useEvidence<Spatial>(release,"spatial-evidence.json");
 const [metric,setMetric]=useState<"anomaly_mm"|"anomaly_pct">("anomaly_pct"),[focus,setFocus]=useState(""),[geometry,setGeometry]=useState<Geometry|null>(null);
 useEffect(()=>{let stop=false;fetch(import.meta.env.BASE_URL+"world-paths.json").then(r=>r.json()).then(g=>{if(!stop)setGeometry(g)}).catch(()=>{});return()=>{stop=true}},[]);
 const limit=metric==="anomaly_pct"?[ -50,-25,-10,10,25,50 ]:[-150,-75,-25,25,75,150];
 const color=(v:number|null)=>v==null?"#a8adb5":colors[limit.findIndex(t=>v<t)<0?6:limit.findIndex(t=>v<t)];
 const current=focus||geo, active=s?.countries[current];
 const selectCountry=(id:string)=>{
   if (id && !Object.hasOwn(allowed,id)) setFocus(id);
   else { setFocus(""); onCountry(id || "global"); }
 };
 useEffect(()=>setFocus(""),[geo]);
 const grid=s?.[metric];const lat=s?.latitude,lon=s?.longitude;
 const pathsByColor:Record<string,string[]>={};if(grid&&lat&&lon)grid.forEach((row,i)=>row.forEach((v,j)=>{const c=color(v),x=(lon[j]+180-1.25)*1000/360,y=(90-lat[i]-1.25)*1000/360,w=1000*2.5/360+.15;(pathsByColor[c]??=[]).push(`M${x.toFixed(2)},${y.toFixed(2)}h${w.toFixed(2)}v${w.toFixed(2)}h-${w.toFixed(2)}Z`)}));
 return <section className="visual-panel"><p className="commodity-kicker">Rainfall around the world</p><h2>Rainfall over the last three reported months</h2>
 {!s||s.status!=="available"?<p>{error||(!s?(hasFile(release.manifest,"spatial-evidence.json")?"Loading validated global grid…":"Global grid not present in this data release."):"Provider grid unavailable; no anomaly is inferred.")}</p>:<><p>{monthWords(s.period_start)}–{monthWords(s.period_end)} compared with 1991–2020 · {s.valid_cells?.toLocaleString()} valid grid cells · <a href={s.url}>{s.source}</a></p><label>Map indicator<select value={metric} onChange={e=>setMetric(e.target.value as typeof metric)}><option value="anomaly_pct">Percentage above or below normal</option><option value="anomaly_mm">Difference from normal (mm)</option></select></label>
 {grid&&lat&&lon&&<svg viewBox="0 0 1000 500" className="evidence-map" role="img" aria-label="Global three-month precipitation departure from historical normal"><g>{Object.entries(pathsByColor).map(([c,paths])=><path key={c} d={paths.join("")} fill={c}/>)}</g>{geometry&&<g transform="translate(0 16.667)">{geometry.countries.map((c,i)=><path key={c.iso3+i} d={c.d} fill="transparent"
   stroke={current===c.iso3?"#10292e":"#263442"} strokeOpacity={current===c.iso3?1:.55}
   strokeWidth={current===c.iso3?2.5:.65} className={s.countries[c.iso3]?"rain-country":""}
   onClick={()=>{if(s.countries[c.iso3]) selectCountry(c.iso3);}}>
   <title>{c.name} · {s.countries[c.iso3]?.[metric]!=null?fmt(s.countries[c.iso3][metric])+(metric==="anomaly_pct"?"%":" mm"):"No figure"}</title>
   </path>)}</g>}</svg>}
 <div className="map-legend">{colors.map((c,i)=><span key={c}><i style={{background:c}}/>{i===0?"< "+limit[0]:i===6?"≥ "+limit[5]:limit[i-1]+" to "+limit[i]} {metric==="anomaly_pct"?"%":"mm"}</span>)}<span><i style={{background:"#a8adb5"}}/>Unknown</span></div>
 <p>{Object.keys(s.countries).length} country summaries. Choose a country on the map or in the list. Some countries have too few grid points for an estimate.</p><label>Choose a country<select value={active ? current : ""} onChange={e=>selectCountry(e.target.value)}><option value="">All countries</option>{Object.entries(s.countries).sort((a,b)=>a[1].name.localeCompare(b[1].name)).map(([k,c])=><option key={k} value={k}>{c.name}</option>)}</select></label>
 {active&&<><h3 aria-live="polite">Rainfall in {active.name}</h3>{focus&&<p className="missing-note">This area has a rainfall summary only. The other sections keep your previous selection.</p>}</>}
 {active?<div className="visual-grid">{[["Three-month precipitation",fmt(active.total_mm)+" mm"],["Historical normal",fmt(active.normal_mm)+" mm"],["Difference",fmt(active.anomaly_mm)+" mm"],["Relative departure",fmt(active.anomaly_pct)+(active.anomaly_pct==null?"":"%")]].map(([l,v])=><article className="source-tile" key={l}><h3>{l}</h3><strong>{v}</strong></article>)}</div>:geo!=="global"?<p className="missing-note">No rainfall summary for {allowed[geo]??geo} in this release.</p>:null}{active&&<p className="figure-note">{active.valid_cells} of {active.cells} grid centres valid; weighted coverage {fmt(active.coverage*100)}%.</p>}
 <p className="figure-note">{s.limitation} Check local crop conditions, crop calendars, soil moisture and irrigation before inferring agricultural effects.</p></>}
 </section>;
}
export function ValidationEvidence({release}:{release:Release}){
 const {value:v,error}=useEvidence<Validation>(release,"scientific-validation.json");
 const [method,setMethod]=useState<"screen"|"persistence"|"no_alert">("screen");
 return <section className="visual-panel"><h2>How well have the price indicators worked?</h2>{!v||v.status!=="available"?<p>{error||"Retrospective evaluation is not available in this release."}</p>:<><p><strong>What we tested:</strong> {v.target}</p><p>{v.method}</p><label>Compare methods<select value={method} onChange={e=>setMethod(e.target.value as typeof method)}><option value="screen">Unusual price-change rule</option><option value="persistence">Recent price rise rule</option><option value="no_alert">Never flag a change</option></select></label><div className="commodity-table" tabIndex={0}><table><caption>Historical test results. A dash means a percentage cannot be calculated.</caption><thead><tr>{["Benchmark","Months tested","Correct flags","False flags","Missed rises","Correct non-flags","Flags followed by rise","Rises identified","False flag rate"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{v.rows.map(r=>{const a=r[method];return <tr key={r.id}><th scope="row">{r.name}</th><td>{a.n}</td><td>{a.tp}</td><td>{a.fp}</td><td>{a.fn}</td><td>{a.tn}</td><td>{pct(a.precision)}</td><td>{pct(a.recall)}</td><td>{pct(a.false_positive_rate)}</td></tr>})}</tbody></table></div><p className="figure-note">{v.limitation}</p></>}</section>;
}
export function AuthenticatedEvidence({release,geo}:{release:Release;geo:string}){
 const {value:a,error}=useEvidence<Auth>(release,"authenticated-evidence.json");
 return <section className="visual-panel"><h2>Sources that require access permission</h2>{hasFile(release.manifest,"monitor.json")&&<p>These checks refer to the authenticated channels. <a href="#/watch?section=local">IPC assessments and projections</a> use a separate public national file when available.</p>}{!a?<p>{error||"Credentialed service status not yet in this release."}</p>:<><div className="visual-grid">{[a.usda,a.hapi].map(s=><article className="source-tile" key={s.name}><h3><a href={s.url}>{s.name}</a></h3><strong>{s.status.replaceAll("_"," ")}</strong><p>{s.limitation}</p></article>)}</div>{a.usda.response_records!=null&&<p>USDA returned {a.usda.response_records} parsed records. Same-vintage reconciliation: {a.usda.comparison?.matching_records??0} of {a.usda.comparison?.comparable_records??0} matching.</p>}{(a.usda.records?.length??0)>0&&<details><summary>Authenticated USDA records</summary><div className="commodity-table" tabIndex={0}><table><caption>Separate USDA marketing-year estimates and forecasts</caption><thead><tr><th>Product</th><th>Area</th><th>Market year</th><th>Attribute</th><th>Value</th><th>Unit</th><th>Vintage</th></tr></thead><tbody>{a.usda.records!.slice(0,100).map((r,i)=><tr key={i}><td>{r.product}</td><td>{r.country}</td><td>{r.market_year}</td><td>{r.attribute}</td><td>{fmt(r.value)}</td><td>{r.unit}</td><td>{r.source_calendar_year??"—"}/{r.source_month??"—"}</td></tr>)}</tbody></table></div><p>First 100 of {a.usda.records!.length} records; full records in the verified release file.</p></details>}{a.hapi.records.length>0&&<div className="commodity-table" tabIndex={0}><table><caption>IPC national records (assessment types and periods separate)</caption><thead><tr><th>Country</th><th>Period</th><th>Type</th><th>Phase</th><th>People</th><th>Resource</th></tr></thead><tbody>{a.hapi.records.filter(r=>geo==="global"||r.iso3===geo).slice(0,100).map((r,i)=><tr key={i}><td>{r.name}</td><td>{r.start}–{r.end}</td><td>{r.assessment_type}</td><td>{r.phase}</td><td>{fmt(r.population)}</td><td>{r.resource_hdx_id}</td></tr>)}</tbody></table></div>}</>}</section>;
}
