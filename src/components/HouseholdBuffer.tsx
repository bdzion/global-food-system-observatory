import { useEffect, useState } from "react";
import { hasFile, readVerified } from "../lib/data";
import type { Manifest } from "../lib/types";

interface Row { share: number; year: number; country: string }
interface Payload { status: string; countries: Record<string, Row>; latest_year?: number; attribution?: string; source?: string }

export function HouseholdBuffer({ geo, country, manifest }: {geo:string;country:string;manifest:Manifest}) {
  const [data,setData] = useState<Payload|null>(null);
  const [failed,setFailed] = useState(false);
  const [rise,setRise] = useState(10);
  useEffect(()=>{
    let stopped=false;
    if (!hasFile(manifest,"household.json")) { setFailed(true); return; }
    readVerified<Payload>(manifest,"household.json")
      .then(v=>{ if(!stopped) setData(v); })
      .catch(()=>{if(!stopped) setFailed(true);});
    return ()=>{stopped=true;};
  },[manifest]);

  const rows = Object.values(data?.countries??{}).filter(r=>Number.isFinite(r.share));
  if(failed || (data && (data.status!=="available" || !rows.length))) return <p role="status">No verified household spending figures are available for this release.</p>;
  if(!data) return <p role="status">Loading household spending figures…</p>;
  const here = data.countries[geo];
  const shares=rows.map(r=>r.share).sort((a,b)=>a-b);
  const middle=Math.floor(shares.length/2);
  const median=(shares[middle]+shares[Math.floor((shares.length-1)/2)])/2;
  const years=rows.map(r=>r.year);
  const first=Math.min(...years), last=Math.max(...years);
  return <section className="visual-panel">
    <h2>How much room is there in a household budget?</h2>
    {here ? <>
      <p>In {country}, food bought for home use accounted for <strong>{here.share}%</strong> of household spending in {here.year}.</p>
      <label>Assumed rise in food prices · {rise}%
        <input type="range" min="0" max="40" step="1" value={rise} aria-valuetext={rise+" per cent"} onChange={e=>setRise(+e.target.value)}/>
      </label>
      <p className="result-diff" role="status">Buying the same food would cost an extra <strong>{(here.share*rise/100).toFixed(2)}%</strong> of the original household budget.</p>
    </> : <p className="missing-note">No household spending share is available for {country}. The comparison below covers other countries.</p>}
    <p>The median across {rows.length} countries was {Number(median.toFixed(2))}% in {first===last?first:first+"–"+last}. These national averages can hide large differences between households. The figures exclude meals out.</p>
    <p className="figure-note">{data.attribution}{data.source && <> · <a href={data.source}>Source data</a></>}</p>
  </section>;
}
