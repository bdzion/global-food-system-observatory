# How the Observatory checks its monitoring evidence

A buyer can start with a question such as “Would a delay in Canadian wheat shipments put deliveries to Bangladesh at risk?” Select wheat and Bangladesh, then examine the reported departures, the annual supplier record, local prices and the validity periods of any household assessments. Each answers a different part of that question.

The [trade view](https://bdzion.github.io/global-food-system-observatory/#/watch?commodity=wheat&geo=BGD&section=supply), [household view](https://bdzion.github.io/global-food-system-observatory/#/watch?commodity=wheat&geo=BGD&section=local) and [timing comparison](https://bdzion.github.io/global-food-system-observatory/#/stress?commodity=wheat&geo=BGD&from=CAN) keep these choices in the URL. The [source status view](https://bdzion.github.io/global-food-system-observatory/#/watch?section=gaps) shows coverage and dates for the current release.

## Observation units and limits

| Source | What is measured | Interpretation |
| --- | --- | --- |
| [WFP via HDX](https://data.humdata.org/visualization/wfp-food-price/) | Actual monthly retail quotes, screened for publisher, licence, market, variant, currency and unit | The panel checks 42 countries. Up to five series per food and country are retained from a two-year window, with at least three valid months. Conflicting quotes for the same market series and month are excluded. The quotes cannot establish a national trend. |
| [FEWS NET](https://fdw.fews.net/api/marketpricefacts/) | Published retail prices collected by FEWS NET, with exact market, product, source and unit | Twelve countries are queried. The site displays up to 20 eligible series per country with at least two observations. Country coverage may be sparse. Quoted prices and validity dates are kept separate from IPC periods. |
| [BIS WS_XRU](https://data.bis.org/topics/XRU) and [World Bank](https://www.worldbank.org/en/research/commodity-markets) | Monthly average local currency units per US dollar multiplied by a dollar benchmark per tonne for the same month | Excludes transport, duties, retailer margins and timing of contracts. Missing months are left out. Price changes use the same month one year earlier. |
| [Canadian Grain Commission](https://www.grainscanada.gc.ca/en/grain-research/statistics/exports-grain-licensed-facilities/) | Licensed facilities, destination, grain and calendar month, from the monthly export CSV | Convert thousands of tonnes to tonnes. Net corrections within the destination, product and month. Wheat includes durum. Show positive net flows only, with up to 36 completed months. Blank months cannot establish zero shipments. Check arrivals separately. |
| [PortWatch](https://portwatch.imf.org/) | Dry-bulk passages per crossing, in two consecutive 14-day periods | All 28 days must be observed. A vessel can cross more than one point. Counts cannot establish the cargo, buyer or supplier. |
| [FAOSTAT](https://www.fao.org/faostat/en/#data/RFM) | Recorded annual imports of nitrogen, phosphate and potash as nutrient equivalents | Supplier shares divide partner tonnes by the sum of positive recorded shipments to the buyer for the nutrient and year. Retain supplier flags. These shares exclude domestic output and unknown partners. |
| [FAO ASIS](https://eo.apps.fao.org/asis/index_1.jsp?lang=en) | Cropland under stress, separately for each growing season | Validate the catalogue date, land type and dated FAO image. Open the provider map for the legend. No yield penalty is inferred. |
| [JRC ASAP](https://agricultural-production-hotspots.ec.europa.eu/download.php) | Regional crop warning classes from the public feature service | Only classified, dated regional records with a usable country code can be shown. An incomplete or unfamiliar response can leave this source unavailable. |
| [IPC via HDX](https://data.humdata.org/dataset/global-acute-food-insecurity-country-data) | Phase 3 or above divided by the population assessed in the same analysis and period | Use the national “long” file only. Keep current and projected periods separate. Reviewed IPC countries only. No extrapolation to unassessed populations. Credit IPC, the update date and the [CC BY-NC-SA 3.0 IGO](https://creativecommons.org/licenses/by-nc-sa/3.0/igo/) apply to these extracts. |
| [WTO quantitative restrictions](https://qr.wto.org/en/qrs) | Food and fertilizer keywords in the first public listing of notifications | This is a partial index of links. Read the legal text for product definitions, dates, exceptions and current applicability. |
| [ReliefWeb](https://apidoc.reliefweb.int/) | Links to original reports, publisher, geography and dates | Set the repository variable RELIEFWEB_APPNAME to an [approved identifier](https://docs.google.com/forms/d/e/1FAIpQLScR5EE_SBhweLLg_2xMCnXNbT6md4zxqIB00OL0yZWyrqX_Nw/viewform) for the v2 API. The workflow also supports RSS. If all searches fail, the site can show separately dated, verified links for up to seven days after collection. These links never increment the current search count. |

## Release and provenance

The scheduled workflow starts four times a day at 02:23, 08:23, 14:23 and 20:23 UTC. The scheduler can run late. Data availability follows the provider's timetable. Check three dates separately.

1. **Observation period** identifies the period measured, or the analysis and validity dates for an IPC assessment.
2. **Retrieval time** records when a usable provider response was obtained. An old observation stays old even if the download succeeds today.
3. **Release time** is when the Observatory assembled the files. The manifest lists the byte size and SHA-256 digest of each payload. A release can be recovered from the corresponding commit on the data branch.

For the additional feeds in monitor.json, the refresh interval in hours and the observation-age flag in days are separate settings in [monitor.py](../pipeline/gfso/monitor.py). They are operational conventions. They have no calibrated relationship to the severity or probability of a shortage. A matching previous snapshot must pass schema, digest and size checks before reuse. A failed request may retain that snapshot for at most the shorter of 30 days and its age threshold, measured from retrieval. Its original date and a visible warning travel with it. A rights failure suppresses the affected records. WFP has a separate same-day cache. Failed downloads and missing country series never supply a zero.

## What the historical test measures

For each eligible month from 2010, the [historical check](https://bdzion.github.io/global-food-system-observatory/#/replay) asks whether the international benchmark ended at least 10% higher three months later. The growth rule uses only records dated through the starting month. For each growth rate the standardization subtracts the historical median and divides by 1.4826 times the median absolute deviation. A missing lag or a zero denominator rules out that month. It weights standardized monthly growth by 0.4 and annual growth by 0.6, with a robust historical baseline over up to 15 years. A score of at least 1 issues a flag. The comparisons are a previous three-month rise of at least 10% and a rule that never issues a flag.

All three rules use identical eligible months. Count correct flags, false flags, missed rises and correct silence. Precision divides correct flags by all flags. Recall divides them by all actual rises. A zero denominator leaves the percentage undefined. Release checks reconstruct the counts from individual records, check the three-month intervals and recompute changes from both endpoint prices.

The default uses quarterly starting months from 2020. Earlier windows crossing into 2020 are excluded from the early subset. Consecutive quarters share an endpoint. Monthly windows overlap more heavily. Provider revisions and publication lags constrain the interpretation. A separate replay shows dated evidence from selected historical cases. Neither analysis establishes the effectiveness of an intervention.

## How to read a delay comparison

For annual recorded flow F, interrupted share s and duration m in months, disrupted tonnes equal F × s × m / 12. With desired replacement fraction r, alternative capacity c as a fraction of ordinary flow, and delay d in months, recovered tonnes equal F × min(s × r, c) × max(0, m − d) / 12. Subtract recovered volume from disrupted volume to get the remaining gap. The latest start is the last tested month satisfying the reader's maximum acceptable unfilled share.

The initial 25% tolerance is an example. The model assumes uniform shipments and immediate availability of replacement supply once the response starts. It does not model price feedback, logistics queues, competing buyers or seasonal arrivals. The annual history supplies a magnitude comparison only. A different basis year, incomplete partner coverage or an absent supplier limits comparability.

Before committing funds, document the inventory actually accessible, outstanding contracts, the time required for approval and transport, who can act, the financial cost and who bears the loss if the warning proves wrong. Revisit the decision when a new observation arrives or the assumptions change.
