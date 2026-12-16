import { useState } from "react";
import { monthWords } from "../lib/format";
import { priceAge } from "../lib/commodities";
import { avoidable, breakEvenDelay, BAND_FACTOR, type Tonnes } from "../lib/avoidable";

/* What waiting costs, and who pays it.
 *
 * The tables above this panel are in tonnes, which is where most
 * stress-testing work stops. A finance ministry asks a different question:
 * what would acting earlier have saved, and who would have captured the
 * saving. This panel answers it, and is explicit that three of its four
 * numbers are the reader's assumptions rather than observations.
 *
 * The controls are deliberately prominent. A reader who cannot move the
 * assumptions cannot see how much the answer depends on them, and a figure
 * that looks authoritative because its inputs are hidden is worse than no
 * figure. */

/** Money at the scale these figures land on. Cents would be a false precision. */
function usd(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e9) return `US$${(v / 1e9).toFixed(2)} bn`;
  if (a >= 1e6) return `US$${(v / 1e6).toFixed(1)} m`;
  if (a >= 1e3) return `US$${Math.round(v / 1e3).toLocaleString("en-CA")}k`;
  return `US$${Math.round(v).toLocaleString("en-CA")}`;
}

/** A payer line is read for its sign before its size. */
function signed(v: number): string {
  if (Math.abs(v) < 1) return "no change";
  return v > 0 ? `gains ${usd(v)}` : `pays ${usd(-v)}`;
}

export function AvoidableLoss({
  productName,
  benchmarkPeriod,
  benchmark,
  unit,
  early,
  late,
  tonnesAfter,
  delay,
  months,
}: {
  productName: string;
  benchmarkPeriod?: string;
  benchmark: number | null;
  unit: string | null;
  early: Tonnes;
  late: Tonnes;
  tonnesAfter: (delayMonths: number) => Tonnes;
  delay: number;
  months: number;
}) {
  const [earlyPremium, setEarlyPremium] = useState(5);
  const [latePremium, setLatePremium] = useState(25);
  const [shortfall, setShortfall] = useState<number | null>(null);
  const [readiness, setReadiness] = useState(20);

  if (!benchmarkPeriod || benchmark == null || !unit?.includes("tonne") || priceAge(benchmarkPeriod)!=="current") {
    return <section className="visual-panel">
      <h3>Cost comparison unavailable</h3>
      <p>{benchmarkPeriod && benchmark!=null && unit?.includes("tonne")
        ? "The last matching benchmark for "+productName.toLowerCase()+" is from "+monthWords(benchmarkPeriod)+". It is too old to use for this cost comparison."
        : "This release has no matching price per tonne for "+productName.toLowerCase()+"."} You can still compare shipment gaps in tonnes.</p>
    </section>;
  }

  const missCost = shortfall ?? benchmark * 2;
  const shared = {
    early,
    benchmarkUsdPerT: benchmark,
    earlyPremiumPct: earlyPremium,
    latePremiumPct: latePremium,
    shortfallUsdPerT: missCost,
    readinessUsdPerT: readiness,
  };
  const r = avoidable({ ...shared, late });
  const flip = breakEvenDelay(shared, tonnesAfter, months);

  return (
    <section className="visual-panel">
      <h3>What waiting costs, and who pays it</h3>
      <p>
        We use the world {productName.toLowerCase()} benchmark for {monthWords(benchmarkPeriod)} of{" "}
        {usd(benchmark)} per tonne. The premiums, cost of a shortfall and readiness costs below
        are illustrative assumptions you can change.
      </p>

      <div className="assumption-grid">
        <label>
          Premium buying ahead: {earlyPremium}% over {usd(benchmark)}/t
          <input type="range" min={0} max={60} value={earlyPremium} aria-valuetext={`${earlyPremium} per cent above the benchmark price`}
            onChange={(e) => setEarlyPremium(Number(e.target.value))} />
        </label>
        <label>
          Premium buying late: {latePremium}% over {usd(benchmark)}/t
          <input type="range" min={0} max={200} value={latePremium} aria-valuetext={`${latePremium} per cent above the benchmark price`}
            onChange={(e) => setLatePremium(Number(e.target.value))} />
        </label>
        <label>
          Cost of a tonne of unmet demand: {usd(missCost)}/t
          <input type="range" min={0} max={Math.round(benchmark * 10)} step={10}
            value={Math.round(missCost)} aria-valuetext={`${usd(missCost)} per tonne of unmet demand`}
            onChange={(e) => setShortfall(Number(e.target.value))} />
        </label>
        <label>
          Readiness costs: {usd(readiness)}/t of replacement secured
          <input type="range" min={0} max={Math.round(benchmark * 2)} step={5}
            value={readiness} aria-valuetext={`${usd(readiness)} per tonne of replacement secured`}
            onChange={(e) => setReadiness(Number(e.target.value))} />
        </label>
      </div>

      <div className="commodity-table" tabIndex={0}>
        <table>
          <caption>
            Cost of each course of action over {months} month{months === 1 ? "" : "s"}
          </caption>
          <thead>
            <tr>
              <th scope="col">Course</th>
              <th scope="col">Replacement supply</th>
              <th scope="col">Unmet demand</th>
              <th scope="col">Readiness</th>
              <th scope="col">Total</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Act straight away</th>
              <td>{usd(r.early.procurementUsd)}</td>
              <td>{usd(r.early.shortfallUsd)}</td>
              <td>{usd(r.early.readinessUsd)}</td>
              <td><strong>{usd(r.early.totalUsd)}</strong></td>
            </tr>
            <tr>
              <th scope="row">Wait {delay} month{delay === 1 ? "" : "s"}</th>
              <td>{usd(r.late.procurementUsd)}</td>
              <td>{usd(r.late.shortfallUsd)}</td>
              <td>{usd(0)}</td>
              <td><strong>{usd(r.late.totalUsd)}</strong></td>
            </tr>
          </tbody>
        </table>
      </div>

      <p className="reader-explainer">
        <strong>
          {r.netUsd >= 0
            ? `Acting early saves about ${usd(r.netUsd)}.`
            : `Acting early costs about ${usd(-r.netUsd)} more than waiting.`}
        </strong>{" "}
        Somewhere between {usd(r.band.lowUsd)} and {usd(r.band.highUsd)}, if a
        missing tonne turns out to cost half or {BAND_FACTOR} times what is set
        above. Real uncertainty is wider, because that band moves only one of
        the four numbers.
        {r.netUsd < 0 && (
          <>
            {" "}A negative answer is a real answer, not a fault in the
            arithmetic. Independent reviews of anticipatory action report
            benefit-to-cost ratios that are sometimes close to one.
          </>
        )}
      </p>

      <h4>Who the money moves between</h4>
      <div className="commodity-table" tabIndex={0}>
        <table>
          <caption>Effect of acting early rather than waiting, by who bears it</caption>
          <thead>
            <tr>
              <th scope="col">Who</th>
              <th scope="col">Effect</th>
              <th scope="col">Why</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">The buyer</th>
              <td>{signed(r.byPayer.buyer)}</td>
              <td>Procures tonnes it would otherwise have left unmet, though at a lower premium.</td>
            </tr>
            <tr>
              <th scope="row">Households</th>
              <td>{signed(r.byPayer.households)}</td>
              <td>A smaller shortfall means less of the shock passes through to consumers.</td>
            </tr>
            <tr>
              <th scope="row">The public purse</th>
              <td>{signed(r.byPayer.publicPurse)}</td>
              <td>Carries the readiness cost, and captures none of the avoided loss.</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="figure-note">
        That split is itself an assumption: that procurement sits with the
        buyer, that the shortfall reaches households, and that readiness is
        publicly funded. Where the money actually falls depends on who holds
        the stock and who sets the price. The pattern is the point. The body
        that pays to be ready is rarely the body that would have borne the
        loss, which is a standing reason anticipatory action is hard to
        finance.
      </p>

      <p className="reader-explainer">
        {flip != null ? (
          <>
            <strong>The answer changes at about {flip.toFixed(1)} months of waiting.</strong>{" "}
            Before that point the arithmetic favours one course, after it the
            other. That crossing, rather than any single figure, is what a
            decision deadline would have to beat.
          </>
        ) : (
          <>
            <strong>The answer does not change at any point in this interruption.</strong>{" "}
            On these assumptions one course is better throughout, so there is
            no deadline to find.
          </>
        )}
      </p>

      <p className="figure-note">
        Nothing here is a forecast. Three of the four inputs are stated
        judgements, not measurements, and the tonnes they are applied to come
        from the scenario above with its own assumptions. Treat the sign and
        the order of magnitude as the output, not the figure.
      </p>
    </section>
  );
}
