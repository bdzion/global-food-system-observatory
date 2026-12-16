import type { Release } from "../lib/types";
import { ageWords, dateWords, monthWords } from "../lib/format";
import { Column, DataTable, Source, Tag } from "../components/ui";

export function HowItWorks({ release }: { release: Release }) {
  const { sources, manifest, countries, world } = release;

  const columns: Column<(typeof sources.sources)[number]>[] = [
    {
      key: "name",
      head: "What it tells us",
      render: (s) => (
        <>
          <strong>{s.plain_name ?? s.dataset}</strong>
          <br />
          <span className="figure-note">{s.provider}</span>
        </>
      ),
    },
    {
      key: "age",
      head: "Last changed by the publisher",
      render: (s) => (
        <>
          {s.provider_updated ? dateWords(s.provider_updated) : "not stated"}
          <br />
          <span className="figure-note">{ageWords(s.days_old)}</span>
        </>
      ),
    },
    {
      key: "state",
      head: "Freshness",
      render: (s) =>
        !s.provider_updated ? <Tag state="no_data">Update unknown</Tag> : s.older_than_expected ? (
          <Tag state="watching">Older than we expect</Tag>
        ) : (
          <Tag state="quiet">As expected</Tag>
        ),
    },
    {
      key: "caveat",
      head: "What it does not tell us",
      render: (s) => s.caveat ?? "—",
    },
    {
      key: "licence",
      head: "Licence",
      render: (s) => (
        <a href={s.licence_url} target="_blank" rel="noreferrer">
          {s.licence.replace(" International", "")}
        </a>
      ),
    },
  ];

  return (
    <>
      <p className="overline">Research documentation</p>
      <h1>Sources and methods</h1>
      <p className="lede">The observatory combines annual trade and supply records with more frequent prices and weather observations. An automated release checks the files. The release date can be much later than the observation.</p>
      <p className="figure-note">Release {manifest.release_id} · {dateWords(manifest.generated_at_utc)} · The figures have not been reviewed individually.</p>
      <h2>Core data sources</h2>
      <DataTable
        caption="Sources checked for this release. A source marked older than we expect has not been updated as often as its publisher normally updates it — which may mean a delay at their end, or a problem at ours."
        columns={columns}
        rows={sources.sources}
        rowKey={(s) => s.id}
      />

      <h2>What this site does not do</h2>
      <ul>
        <li>
          <strong>It does not forecast.</strong> Possible timelines is arithmetic
          on assumptions you set. It says nothing about what will happen.
        </li>
        <li>
          <strong>It does not rank countries by risk.</strong> A single score
          hides the thing that matters, which is <em>which</em> buffer is thin
          and <em>why</em>.
        </li>
        <li>
          <strong>It does not estimate hunger.</strong> Trade exposure is not
          food insecurity. Turning one into the other needs evidence this site
          does not have.
        </li>
        <li>
          <strong>It cannot see whole links of the chain.</strong> Nothing here measures grain actually moving, or what a harvest will finally come to. The weather and crop-condition pages are the closest we get, and they are indirect.
        </li>
        <li>
          <strong>It is not current for most things.</strong> Prices and some weather data are monthly. Many trade, stock and diet figures are annual and arrive much later.
        </li>
      </ul>

      <details className="method-detail">
        <summary><h2>The arithmetic behind each figure</h2><span>Open this to check our working</span></summary>
      <h3>Share bought abroad</h3>
      <p>
        For each food, we add imports to production and subtract exports to estimate
        the supply available in a year. We divide imports by this supply and multiply
        by 100. The share can exceed 100% when exports exceed production. We leave
        the share blank if the supply estimate is zero or negative, or any input is missing.
      </p>
      <h3>Months held in store</h3>
      <p>
        We divide opening stocks by one twelfth of that year's estimated supply.
        Stocks may belong to different owners, and some may be hard to release.
        A missing estimate tells us nothing about how much food is in storage.
      </p>
      <h3>Who a country buys from</h3>
      <p>
        We use the buyer's records where possible. Otherwise, we use recorded sales
        from the countries that supplied it. A supplier's share is its fraction of
        the bilateral trade we can observe. Coverage compares the sum of those flows
        with total recorded imports for the same year. The two totals can differ.
      </p>
      <p>
        The supplier concentration index (HHI) adds up the squared supplier shares,
        expressed as fractions. Two equal suppliers give 0.5, while one supplier gives 1.
        Incomplete reporting may make purchases appear more concentrated than they are.
      </p>
      <h3>How we compare foods</h3>
      <p>
        To measure export concentration, we divide the five largest sellers’ combined
        exports by the total for all recorded exporters of that food. We also count how
        many importing countries buy at least half of their observed imports from one
        supplier. This comparison uses countries with positive imports and supplier
        records for the same year. For stock cover, we use the median among importers
        with a published estimate. Each comparison requires at least five observations.
      </p>
      <h3>How to read the source notes</h3>
      <p>
        An imputed figure fills a gap in the data. The flag alone cannot tell us how
        the gap was filled. We identify purchases reconstructed from suppliers’ records
        separately. See the <a href="https://www.fao.org/fi/static-media/MeetingDocuments/cwp/cwp_26/7e.pdf#page=21">FAO guide to observation flags</a>.
      </p>

      <h3>Whether a price is rising unusually fast</h3>
      <p>
        We compare the past month's and the past year's change against how much
        that price usually changes over a month and a year, looking back fifteen
        years, and weight the yearly view more heavily. The result is about the
        rate of change, not the level. The fifteen-year window and the weighting
        are our choices, not a standard, and we say so because changing them
        changes some readings. It is in the spirit of the food price anomaly
        indicator the Food and Agriculture Organization publishes, and it is not
        that indicator.
      </p>

      <h3>Food prices against prices in general</h3>
      <p>
        How much the food price index rose over twelve months, minus how much
        the general price index rose over the same twelve months, from the same
        source. A positive gap means food prices rose faster or fell more slowly than prices overall. Where
        the two series do not share a recent month, we publish nothing.
      </p>

      </details>

      <details className="method-detail">
        <summary><h2>Which version of the figures you are looking at</h2><span>Open this to check what was published when</span></summary>
      <ul>
        <li>Release {manifest.release_id}, put together {dateWords(manifest.generated_at_utc)}.</li>
        <li>The detailed wheat profiles cover {manifest.coverage.countries_profiled} countries in {countries.year}. Coverage varies by product and measure.</li>
        <li>{manifest.coverage.price_series} world price series, to {monthWords(world.situation.as_of)}.</li>
        <li>
          {manifest.coverage.assumptions_checked} assumptions checked,{" "}
          {manifest.coverage.assumptions_broken} contradicted.
        </li>
      </ul>
      <p className="figure-note">
        Every file in a release carries a checksum in its manifest, and an
        earlier release is never mixed with a later one. If a source fails, the
        release does not go out and the previous one stays up, visibly labelled
        with its age.
      </p>

      </details>

      <h2>Who made this, and how to tell us it is wrong</h2>
      <p>
        Built by Dr. Md Bodrud-Doza at the Department of Geography, Environment
        and Geomatics, University of Guelph, as part of research on food-system
        resilience and anticipatory action. It is a research project, not an
        official warning system, and it has not been validated against a real
        disruption.
      </p>
      <p>
        Corrections are welcome and will be recorded with their date:{" "}
        <a href="mailto:mbodrudd@uoguelph.ca">mbodrudd@uoguelph.ca</a>. Every
        figure on this site can be traced to the source listed beside it and
        to the method described on this page, and each release is identified
        by the version shown at the top of every page.
      </p>
      <Source
        name="FAO and World Bank data, used under Creative Commons Attribution 4.0"
        note="FAO and the World Bank are not responsible for anything on this site."
      />
    </>
  );
}
