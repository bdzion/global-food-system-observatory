import { useEffect, useState } from "react";
import { loadCommodities } from "../lib/commodities";
import type { Manifest } from "../lib/types";
import { buildMatrix, type Product, type Food } from "../lib/matrix";

/**
 * Several foods and their buffers in one grid.
 *
 * The shape is borrowed from the risk matrices decision-makers already read.
 * What is not borrowed is the overall score: those collapse a column into one
 * word, and an overall "low" can sit above a cell reading "high", which is
 * the aggregation hiding the exception. Here each cell carries the figure its
 * row measures and nothing else, and a food that reported too little says so
 * instead of being filled in.
 */
export function BufferMatrix({ manifest, foods, onPick, current }: {
  manifest: Manifest;
  foods: Food[];
  onPick?: (id: string) => void;
  current?: string;
}) {
  const [products, setProducts] = useState<Record<string,Product>>({});
  // The compact index has bilateral coverage, not individual supplier shares.
  // Fetch details only when a reader opens this comparison.
  const [rowIndex,setRowIndex] = useState(0);
  const ids = foods.map(f => f.id).join(",");
  useEffect(() => {
    let cancelled = false;
    Promise.all(ids.split(",").map(async id => {
      try {
        const data = await loadCommodities(manifest, id);
        if (data?.products[id]) return [id, data.products[id]] as const;
      } catch { /* An unavailable food is marked separately below. */ }
      return [id, { name: id, countries: {} }] as const;
    })).then(entries => { if (!cancelled) setProducts(Object.fromEntries(entries)); });
    return () => { cancelled = true; };
  }, [manifest, ids]);
  if (foods.some(f => !products[f.id])) return <p role="status">Loading partner records for the comparison…</p>;
  const unavailable = foods.filter(f => !Object.keys(products[f.id].countries).length);
  const rows = buildMatrix(products, foods);
  if (!rows.length || foods.length < 2) return null;

  return (
    <section className="matrix" aria-labelledby="matrix-h">
      <h3 id="matrix-h">Global trade and stocks</h3>
      <p>
        Select a food to inspect its trade figures. Use the food selector above to include another product.
        Shading marks the third with thinner buffers for each measure, including ties.
      </p>
      {unavailable.length > 0 && <p role="alert">Records unavailable for {unavailable.map(f => f.name).join(", ")}.</p>}
      <div className="matrix-phone">
        <label>Global measure<select value={rowIndex} onChange={e=>setRowIndex(Number(e.target.value))}>
          {rows.map((r,i)=><option key={r.id} value={i}>{r.buffer}</option>)}
        </select></label>
        <p>{rows[rowIndex].asks}. {rows[rowIndex].thinWhen}</p>
        {foods.map(f=>{
          const cell=rows[rowIndex].cells[f.id];
          const max = Math.max(0,...Object.values(rows[rowIndex].cells).map(c=>c.n??0));
          return <button key={f.id} className={"compare-row"+(cell.thin?" is-thin":"")} onClick={()=>onPick?.(f.id)}>
            <span>{f.name} <small>{products[f.id].year}</small></span>
            <span className="compare-track" aria-hidden="true"><i style={{width:(max ? 100*(cell.n??0)/max : 0)+"%"}}/></span>
            <strong>{cell.value??"No figure"}{cell.thin&&<span className="sr-only"> · Thinner third</span>}</strong>
          </button>
        })}
      </div>
      <div className="table-wrap matrix-wide" tabIndex={0}>
        <table className="commodity-table matrix-table">
          <caption className="sr-only">
            Buffers by food. Each row states what it measures and which
            direction counts as thin.
          </caption>
          <thead>
            <tr>
              <th scope="col">Buffer</th>
              {foods.map(f => (
                <th key={f.id} scope="col" className={f.id === current ? "matrix-current" : undefined}>
                  {onPick ? (
                    <button type="button" className="linklike" onClick={() => onPick(f.id)}
                      aria-current={f.id === current ? "true" : undefined}>{f.name}</button>
                  ) : f.name}<small>{products[f.id].year ?? "Year unavailable"}</small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.id}>
                <th scope="row">
                  <span className="matrix-buffer">{r.buffer}</span>
                  <span className="matrix-asks">{r.asks}</span>
                  <span className="matrix-thin">{r.thinWhen}</span>
                </th>
                {foods.map(f => {
                  const c = r.cells[f.id];
                  return (
                    <td key={f.id} className={c.thin ? "matrix-thincell" : undefined} title={c.note}>
                      {c.value ?? <span className="figure-note">not reported</span>}
                      {c.thin ? <span className="sr-only"> — thin end of this row</span> : null}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="figure-note">
        FAOSTAT · The export total includes all reporting countries. Buyer shares use importers with partner records from the same year.
        Each measure needs at least five observations. Shading needs at least three foods and some variation and indicates a relative comparison only.
      </p>
    </section>
  );
}
