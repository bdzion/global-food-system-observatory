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
export function BufferMatrix({ products, foods, onPick, current }: {
  products: Record<string, Product>;
  foods: Food[];
  onPick?: (id: string) => void;
  current?: string;
}) {
  const rows = buildMatrix(products, foods);
  if (!rows.length || foods.length < 2) return null;

  return (
    <section className="matrix" aria-labelledby="matrix-h">
      <h2 id="matrix-h">The buffers, food by food</h2>
      <p>
        Each row is a buffer and each column a food. A shaded figure is at the
        thin end of its row among the foods shown. There is no overall score
        here: the rows measure different things, and adding them would hide
        whichever one is the exception.
      </p>
      <div className="table-wrap" tabIndex={0}>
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
                  ) : f.name}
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
        Shading marks the thin third of the foods shown on that row, and only
        where at least three reported a figure. It is a comparison between
        these foods, not a threshold: a food can be at the thin end of every
        row and still be in no difficulty, and a food at the wide end can be
        in trouble for a reason none of these rows measures.
      </p>
    </section>
  );
}
