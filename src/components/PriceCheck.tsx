import {useEffect,useState} from "react";
import {type Manifest} from "../lib/types";
import {monthWords,dateWords} from "../lib/format";
import {readVerified} from "../lib/data";
import {periodSample,scored,type CheckFile} from "../lib/evaluation";

export function PriceCheck({manifest}:{manifest:Manifest}) {
  const [file,setFile]=useState<CheckFile|null>(null), [failed,fail]=useState(false);
  const [key,choose]=useState("wheat_price"), [era,range]=useState("later"), [quarter,setQuarter]=useState(true);
  const [anchor,pick]=useState(""), [rule,setRule]=useState<"flag"|"prior_flag">("flag");
  useEffect(()=>{
    let live=true;
    readVerified<CheckFile>(manifest,"scientific-validation.json").then(f=>{if(live)setFile(f)}).catch(()=>{if(live)fail(true)});
    return ()=>{live=false};
  },[manifest]);
  const choices=file?.rows.filter(r=>r.origins?.length)??[];
  const active=choices.find(r=>r.id===key)??choices[0];
  const rows=periodSample(active?.origins??[],era,quarter);
  const sel=rows.find(o=>o.month===anchor)??rows.at(-1);
  const stats=scored(rows,rule);
  const results=[["Unusual growth","flag"],["Earlier 10% rise","prior_flag"],["Never flag","never"]] as const;
  return <details className="fold audit-panel">
    <summary>How often did a price signal precede a rise?</summary>
    {failed || (file&&!active) ? <p>This release has no verified month-by-month evaluation.</p> : !file ? <p>Loading the test months…</p> : <>
    <p>Take a month in the World Bank price history. Was the benchmark at least 10% higher three months later? Compare two rules against the same months, separate from the case narrative above.</p>
    <div className="obs-fields">
      <label>Price series<select value={active.id} onChange={e=>choose(e.target.value)}>{choices.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
      <label>Evaluation period<select aria-label="Evaluation period" value={era} onChange={e=>range(e.target.value)}><option value="earlier">2010–2019</option><option value="later">From 2020</option><option value="all">From 2010</option></select></label>
      <label>Starting months<select aria-label="Starting months" value={quarter?"quarter":"month"} onChange={e=>setQuarter(e.target.value==="quarter")}><option value="quarter">Every quarter</option><option value="month">Every month</option></select></label>
    </div>
    {!sel?<p role="status">No eligible windows for this period. Try a longer period or another benchmark.</p>:<>
    <h3>{rows.length} windows starting between {monthWords(rows[0].month)} and {monthWords(rows.at(-1)!.month)}</h3>
    <table className="obs-score"><caption>Outcomes at the three-month mark</caption><thead><tr><th>Rule</th><th>Correct flags</th><th>False flags</th><th>Missed rises</th><th>Correct silence</th></tr></thead><tbody>
    {results.map(([label,id])=>{const s=scored(rows,id);return <tr key={id}><th scope="row">{label}</th><td>{s.hits}</td><td>{s.falseFlags}</td><td>{s.missed}</td><td>{s.quiet}</td></tr>})}
    </tbody></table>
    <div className="obs-fields"><label>Inspect a rule<select value={rule} onChange={e=>setRule(e.target.value==="flag"?"flag":"prior_flag")}><option value="flag">Unusual growth</option><option value="prior_flag">Earlier 10% rise</option></select></label>
    <label>Inspect a starting month<select value={sel.month} onChange={e=>pick(e.target.value)}>{rows.map(o=><option key={o.month} value={o.month}>{monthWords(o.month)} · {o[rule]?"Flag":"No flag"}</option>)}</select></label></div>
    <p className="obs-takeaway" aria-live="polite">{stats.flags?stats.hits+" of "+stats.flags+" flags preceded the specified rise. ":"The rule issued no flags in this sample. "}<strong>{monthWords(sel.month)} to {monthWords(sel.end)}</strong> · {sel.change>0?"+":""}{sel.change.toFixed(2)}% · {sel[rule]?(sel.outcome?"Correct flag":"False flag"):(sel.outcome?"Missed rise":"Correct silence")}.</p>
    </>}
    <p className="figure-note">Unusual growth uses the Observatory’s robust growth score of at least 1. The second rule checks whether prices rose at least 10% over the previous three months. Only data dated through the starting month inform each rule. Quarterly windows share endpoints, monthly windows overlap. Revised data may differ from the figures originally available. This test cannot establish whether food crises or policy benefits were predictable.</p>
    <small><a href="https://www.worldbank.org/en/research/commodity-markets">World Bank commodity prices</a> · Evaluated {dateWords(file.evaluated_at)}</small>
    </>}
  </details>;
}
