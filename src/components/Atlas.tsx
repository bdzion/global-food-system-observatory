import { useEffect, useState } from "react";
import { Icon } from "./Icon";
import { METRICS, binIndex, limitsFor, measurement, metrics, observed, type Metric } from "../lib/atlas";
import type { Commodity } from "../lib/commodities";

type Geometry = { width: number; height: number; countries: { iso3: string; name: string; d: string }[] };
const colours = ["#d4e7d6", "#9ecfb7", "#54af9e", "#1d847d", "#084d50"];
let geography: Promise<Geometry> | undefined;

function outlines() {
  if (!geography) {
    geography = fetch(import.meta.env.BASE_URL + "world-paths.json").then(r => {
      if (!r.ok) throw new Error("Map unavailable");
      return r.json() as Promise<Geometry>;
    });
    geography.catch(() => { geography = undefined; });
  }
  return geography;
}

const short = (n: number) => n.toLocaleString("en-CA", { notation: "compact", maximumSignificantDigits: 3 });

type Props = {
  product: Commodity; selected: string; onSelect: (id: string) => void;
  metric: Metric; onMetric: (metric: Metric) => void; compact?: boolean; fullView?: string; selectedName?: string;
};

export function Atlas({ product, selected, onSelect, metric, onMetric, compact, fullView, selectedName }: Props) {
  const [geo, setGeo] = useState<Geometry | null>(null);
  const [failed, setFailed] = useState(false);
  const [table, setTable] = useState(false);
  const [search, setSearch] = useState("");
  const [scale, setScale] = useState("fixed");
  const [hover, setHover] = useState<{ name: string; iso: string; x: number; y: number } | null>(null);
  useEffect(() => {
    let cancelled = false;
    outlines().then(g => { if (!cancelled) setGeo(g); })
      .catch(() => { if (!cancelled) { setFailed(true); setTable(true); } });
    return () => { cancelled = true; };
  }, []);

  // Supplier data can lag the supply balance. Only join like years on a map.
  const value = (iso: string) => {
    const row = product.countries[iso];
    if (metric === "supplier_hhi" && (row?.supplier_year == null || row.supplier_year !== product.year)) return null;
    return row?.[metric];
  };
  const rows = Object.values(product.countries);
  const has = rows.map(r => value(r.iso3)).filter(observed);
  const shown = rows.filter(r => r.name.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a,b) => a.name.localeCompare(b.name));
  const joined = new Set(geo?.countries.map(c => c.iso3));
  const missing = rows.filter(r => observed(value(r.iso3)) && !joined.has(r.iso3)).length;
  const cuts = limitsFor(metric, scale, has);
  const { label, unit } = METRICS[metric];
  const title = product.name + " · " + label.toLowerCase() + " (" + unit + ") · " + (product.year ?? "Year unavailable");
  const picked = product.countries[selected];
  const palette = [...cuts, Infinity].map((_,i) => colours[Math.round(4 * i / Math.max(1,cuts.length))]);
  const select = (iso: string) => { setHover(null); onSelect(iso); };
  return <section className={"atlas" + (compact ? " atlas-home" : "")} aria-label={title}>
    <div className="atlas-tools">
      {compact ? <div className="metric-switch" role="group" aria-label="Measure">
        {metrics.slice(0,4).map(id => <button key={id} aria-pressed={metric === id}
          onClick={() => onMetric(id)}>{METRICS[id].label}</button>)}
      </div> : <div className="atlas-filters">
        <label>Map indicator<select value={metric} onChange={e => onMetric(e.target.value as Metric)}>
          {metrics.map(id => <option key={id} value={id}>{METRICS[id].label} ({METRICS[id].unit})</option>)}
        </select></label>
        <label>Colour scale<select value={scale} onChange={e => setScale(e.target.value)}>
          <option value="fixed">Fixed ranges</option>
          <option value="relative">Equal intervals</option>
          <option value="quantile">Similar country counts</option>
        </select></label>
      </div>}
      {!failed && <button className="map-toggle" onClick={() => { setTable(!table); setSearch(""); setHover(null); }}>
        <Icon name={table ? "map" : "table"}/>{table ? "Map" : "Table"}
      </button>}
    </div>
    {failed && <p role="alert">The map could not load. The same figures are in the table.</p>}
    {!has.length && <p role="status" className="missing-note">No {label.toLowerCase()} figures for {product.name.toLowerCase()} in this release. Select another measure or food.</p>}
    {table ? <div className="atlas-data">
      <input type="search" aria-label="Filter the country table" placeholder="Find a country" value={search} onChange={e => setSearch(e.target.value)}/>
      <div className="atlas-scroll" tabIndex={0}>
        <table><caption>{title}</caption><thead><tr><th>Country</th><th>{label}</th></tr></thead>
          <tbody>{shown.map(r => <tr key={r.iso3} className={r.iso3 === selected ? "chosen" : ""}>
            <th scope="row"><button className="linklike" onClick={() => select(r.iso3)}>{r.name}</button></th>
            <td>{measurement(value(r.iso3), metric)}</td>
          </tr>)}</tbody>
        </table>
        {!shown.length && <p role="status">No matching record for this food. Check the spelling or choose another food.</p>}
      </div>
    </div> : <>
      <div className="atlas-canvas">
        {!geo ? <p role="status">Loading the map…</p> :
          <svg viewBox={"-4 -4 " + (geo.width + 8) + " " + (geo.height + 8)}
            role="img" aria-label={title + ". Use Country or Table to read each value."}
            onPointerLeave={() => setHover(null)}>
            <defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse">
              <rect width="6" height="6" fill="#e4e8e6"/><path d="M0 6L6 0" stroke="#bbc4c4" strokeWidth="1.1"/>
            </pattern></defs>
            {geo.countries.map((c, i) => {
              const bin = binIndex(value(c.iso3), cuts);
              const selectable = Object.hasOwn(product.countries, c.iso3);
              return <path key={c.iso3 + i} d={c.d} fill={bin < 0 ? "url(#hatch)" : palette[bin]}
                stroke="#fff" strokeWidth=".8" className={selectable ? "available" : ""}
                onPointerMove={e => {
                  if (e.pointerType === "touch") return;
                  const box = e.currentTarget.ownerSVGElement!.getBoundingClientRect();
                  setHover({ name: c.name, iso: c.iso3, x: e.clientX-box.left, y: e.clientY-box.top });
                }}
                onPointerLeave={() => setHover(null)}
                onClick={() => { if (selectable) select(c.iso3); }}/>;
            })}
            {geo.countries.filter(c => c.iso3 === selected).map((c, i) =>
              <path key={i} d={c.d} stroke="#ad5d0a" strokeWidth="2.8" fill="none" pointerEvents="none"/>)}
          </svg>}
        {hover && <span className="atlas-tip" style={{ left: "clamp(6rem," + hover.x + "px,100% - 6rem)", top: hover.y }}>
          {product.countries[hover.iso]?.name ?? hover.name}<b>{measurement(value(hover.iso),metric)}</b>
        </span>}
      </div>
      {has.length > 0 && <div className="atlas-legend" aria-label="Map legend">
        <strong>{unit === "t" ? "Tonnes" : unit === "%" ? "% of supply" : unit}</strong>
        {palette.map((colour,i) => <span key={i}><i style={{background:colour}}/>
          {!cuts.length ? "All values" : i === 0 ? "≤" + short(cuts[0]) : i === cuts.length ? ">" + short(cuts[i-1]) : ">" + short(cuts[i-1]) + "–" + short(cuts[i])}
        </span>)}
        <span><i className="hatch"/>No figure</span>
      </div>}
    </>}
    <div className="atlas-caption">
      <span role="status">{picked ? <><strong>{picked.name}</strong> · {measurement(value(selected), metric)}{geo && !joined.has(selected) ? " (table only)" : ""}</> :
        selected !== "global" ? <><strong>{selectedName ?? selected}</strong> · No figure</> : has.length ? has.length + " countries with figures" : "No figures for this measure"}</span>
      <span>FAOSTAT · {product.year ?? "Year unknown"}</span>
      {fullView && <a className="expand-map" href={fullView}>Open full map ↗</a>}
    </div>
    {metric === "gross_import_share_pct" && <p className="atlas-note">Imports divided by production plus imports minus exports. Re-exports can push the share above 100%.</p>}
    {!compact && <p className="atlas-note">Darker colours show larger values. {geo && missing > 0 && <>{missing} observations appear only in the table. </>}
      {metric === "estimated_cover_months" && "Stock cover is an estimate. Usable reserves may differ. "}
      {metric === "supplier_hhi" && "The index ranges from 0 to 1. Higher values indicate fewer dominant sellers. Only suppliers from the stated year are included. "}
      Boundaries from <a href="https://www.naturalearthdata.com/about/">Natural Earth</a> are simplified and imply no endorsement.</p>}
  </section>;
}
