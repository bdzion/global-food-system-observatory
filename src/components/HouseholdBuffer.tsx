import { useEffect, useState } from "react";

/**
 * The buffer inside the household budget.
 *
 * The site reads buffers in order — harvest, stocks, household budget, safety
 * net — and measured only the first two. This is the third, and it is the one
 * that decides whether a move on a world market reaches a kitchen. A
 * household spending a tenth of everything on food can absorb a dearer food
 * bill by giving something else up; one spending six tenths cannot, because
 * there is not enough of anything else.
 */
interface Row { share: number; year: number; country: string }
interface Payload { status: string; countries: Record<string, Row>; latest_year?: number; attribution?: string }

/** Country names that read wrongly without a definite article. */
const NEEDS_THE = /^(United States|United Kingdom|Netherlands|Philippines|Gambia|Bahamas|Czech Republic|Dominican Republic|Democratic Republic|Maldives|Comoros|Seychelles|United Arab Emirates|Central African Republic)/;
const theName = (n: string) => (NEEDS_THE.test(n) ? `the ${n}` : n);

/** What a given rise in food prices takes out of all household spending. */
function exposure(share: number, rise: number): number {
  return Math.round(share * rise) / 100;
}

export function HouseholdBuffer({ geo }: { geo: string }) {
  const [data, setData] = useState<Payload | null>(null);
  useEffect(() => {
    fetch(import.meta.env.BASE_URL + "data/household.json")
      .then(r => (r.ok ? r.json() : null))
      .then(setData)
      .catch(() => setData(null));
  }, []);

  if (!data || data.status !== "available") return null;
  const rows = Object.entries(data.countries);
  const here = geo !== "global" ? data.countries[geo] : undefined;

  const shares = rows.map(([, r]) => r.share).sort((a, b) => a - b);
  const median = shares[Math.floor(shares.length / 2)];
  const lowest = rows.reduce((a, b) => (b[1].share < a[1].share ? b : a));
  const highest = rows.reduce((a, b) => (b[1].share > a[1].share ? b : a));

  return (
    <section className="visual-panel">
      <h2>The buffer inside the household budget</h2>
      {here ? (
        <>
          <p>
            In {here.country}, food eaten at home took{" "}
            <strong>{here.share} per cent</strong> of all household spending in{" "}
            {here.year}. A tenth added to the food bill therefore costs about{" "}
            <strong>{exposure(here.share, 10)} per cent</strong> of everything a
            household spends — money that has to come from somewhere else.
          </p>
          <p className="figure-note">
            For comparison, the middle of the {rows.length} countries reported
            is {median} per cent, {theName(highest[1].country)} the highest at{" "}
            {highest[1].share} and {theName(lowest[1].country)} the lowest at{" "}
            {lowest[1].share}. The same price rise costs a household in{" "}
            {theName(highest[1].country)} about{" "}
            {Math.round(highest[1].share / lowest[1].share)} times as much of
            its budget as one in {theName(lowest[1].country)}.
          </p>
        </>
      ) : (
        <p>
          Across the {rows.length} countries reported, food eaten at home takes
          a median of <strong>{median} per cent</strong> of household spending,
          from {lowest[1].share} per cent in {theName(lowest[1].country)} to{" "}
          {highest[1].share} per cent in {theName(highest[1].country)}. A tenth added to
          food prices costs the first about {exposure(lowest[1].share, 10)} per
          cent of all its spending and the second about{" "}
          {exposure(highest[1].share, 10)} per cent. Choose a country to see
          where it sits.
        </p>
      )}
      <p className="figure-note">
        <strong>What this is not.</strong> A national average, so it says
        nothing about the spread inside a country, where poorer households
        spend a larger share than the average and are more exposed than this
        figure suggests. It covers food bought to eat at home, not meals out,
        and the arithmetic above assumes a household buys the same food after a
        price rise as before: it overstates the cost where people can switch to
        something cheaper, and understates it where they are already at the
        cheapest option.
      </p>
      <p className="figure-note">
        {data.attribution}. Latest year {data.latest_year}.
      </p>
    </section>
  );
}
