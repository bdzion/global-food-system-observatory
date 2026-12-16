import type {Price} from "./types";
import {monthWords,dateWords} from "./format";

export type CalendarRow={period:string;label:string;iso?:string};
export type Series=CalendarRow&{series:Record<string,number>};
export type Shipment=Series&{food:string;iso:string};
export type Port=Series&{value:number;previous:number};
export type Quote=Series&{unit:string;currency:string;market:string;origin?:string;iso:string};
export type Balance=CalendarRow&{iso:string;value:number;partners:number;suppliers:{name:string;iso:string;share:number;flag:string}[]};
export type Ipc=CalendarRow&{iso:string;start:string;end:string;value:number;assessed:number};
export type Layer=CalendarRow&{id:number;index:number;layer:string;image?:string};
export type Notice=CalendarRow&{url:string;code:string;description:string;topics:string[];end:string|null};
export type Meta={label:string;status:"available"|"retained"|"unavailable"|"rights_review";url:string;
  frequency:string;checked:string;retrieved?:string;latest?:string;scope:string;kind:string;terms:string;
  credit:string;updated?:string;stale_days:number;failed?:string[]};
export type Feed<T>=Meta&{rows:T[]};
export type Monitor={schema_version:number;sources:{
  rates:Feed<Series>;grain:Feed<Shipment>;ports:Feed<Port>;fertilizer:Feed<Balance>;fews:Feed<Quote>;
  asis:Feed<Layer>;asap:Feed<CalendarRow&{classification:string}>;policy:Feed<Notice>;ipc:Feed<Ipc>
}};

export const when=(v?:string)=>!v?"No verified date":v.length===4?v:v.length===7?monthWords(v):dateWords(v);
export const fmt=(val:number,dp=1)=>val.toLocaleString("en-CA",{maximumFractionDigits:dp});
export function older(feed:Meta,period?:string,at=new Date()){
  if(!period)return false;
  const [y,m,d]=period.split("-").map(Number);
  const end=d?Date.UTC(y,m-1,d):Date.UTC(y,m||12,0);
  return at.getTime()-end>feed.stale_days*86400000;
}
export function localBenchmark(rate:Series,price:Price|null|undefined) {
  if(!price||price.unit!=="US$ per tonne")return [];
  return price.history.flatMap(p=>{
    const fx=rate.series[p.period.replace("M","-")];
    return fx>0&&p.value>0?[{period:p.period,value:p.value*fx,world:p.value,rate:fx}]:[];
  });
}
export function lastPoint(row:Series){return row.series[row.period]}
export function ipcText(row:Ipc){
  return when(row.start)+" to "+when(row.end)+" · "+fmt(row.value,0)+" of "+fmt(row.assessed,0)+
    " people assessed ("+fmt(100*row.value/row.assessed)+"%) in Phase 3 or above";
}
export function briefEvidence(data:Monitor,iso:string,food:string,price:Price|null|undefined){
  const s=data.sources, result:string[]=[];
  function add(src:Meta,period:string,line:string) {
    result.push(line+(src.status==="retained"?" [previous release retained]":"")+
      (older(src,period)?" [older than expected]":""),src.credit+" · "+src.url,src.terms,"");
  }
  const g=s.grain.rows.find(r=>r.iso===iso && r.food===food);
  if(g)add(s.grain,g.period,"Last recorded Canadian departure to this destination · "+when(g.period)+" · "+fmt(lastPoint(g))+" tonnes from licensed facilities. Arrival unconfirmed.");
  const rate=s.rates.rows.find(r=>r.iso===iso);
  if(rate){
    const b=localBenchmark(rate,price).at(-1);
    add(s.rates,rate.period,when(rate.period)+" · "+fmt(lastPoint(rate),5)+" "+rate.label+" per US dollar"+
      (b?"\n"+monthWords(b.period)+" · World Bank benchmark × same-month rate = "+fmt(b.value)+" "+rate.label+" per tonne, before local costs.":""));
  }
  for (const row of s.fertilizer.rows.filter(r=>r.iso===iso)) {
    const lead=row.suppliers[0];
    if(lead)add(s.fertilizer,row.period,row.period+" · "+row.label+" · "+lead.name+" supplied "+fmt(lead.share)+"% of recorded bilateral imports.");
  }
  for (const row of s.ipc.rows.filter(r=>r.iso===iso)){
    add(s.ipc,row.period,"IPC "+row.label+" · analysis "+when(row.period)+" · "+ipcText(row)+
      " · HDX file updated "+s.ipc.updated?.split("-").reverse().join("-")+". Coverage may be partial.");
  }
  return result.length?["SUPPLEMENTARY EVIDENCE",...result]:["No matching supplementary data in this release.",""];
}
