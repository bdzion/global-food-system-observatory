import { useEffect, useState } from "react";
import { lastSeenRelease, loadRelease, rememberRelease, type LoadState } from "./lib/data";
import { href, useRoute } from "./lib/router";
import { dateWords } from "./lib/format";
import { Home } from "./pages/Home";
import { Replay } from "./pages/Replay";
import { STAGES } from "./lib/journey";
import { selection } from "./lib/context";
import { Icon } from "./components/Icon";
import { NextStage } from "./components/NextStage";
import { Overview } from "./pages/Overview";
import { ReaderGuide } from "./components/ReaderGuide";
import { DecisionIntelligence } from "./components/DecisionIntelligence";
import { SourceAtlas, SystemPathways } from "./components/SourceAtlas";
import { CommodityWorkspace } from "./pages/CommodityWorkspace";
import { Countries } from "./pages/Countries";
import { CountryPage } from "./pages/CountryPage";
import { ChainPage } from "./pages/ChainPage";
import { WhatIf } from "./pages/WhatIf";
import { Assumptions } from "./pages/Assumptions";
import { HowItWorks } from "./pages/HowItWorks";
import {Landscape} from "./components/Landscape";

const NAV = [{ page: "home", label: "Home" }, ...STAGES, { page: "how", label: "Sources and methods" }];

export function App() {
  const route = useRoute();
  const [menu, setMenu] = useState(false);
  const context = selection(route.query);
  const countryProfile = (route.page==="country" || route.page==="countries") && route.id;
  if (countryProfile) {
    context.commodity="wheat";
    if (/^[a-z]{3}$/i.test(countryProfile)) context.geo=countryProfile.toUpperCase();
  }
  if (["commodities","stress","home"].includes(route.page) && context.commodity==="all") context.commodity="wheat";
  const to = (page: string) => href(page, undefined, { ...context });
  useEffect(() => { setMenu(false); }, [route.page]);
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [previous, setPrevious] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadRelease()
      .then((release) => {
        if (cancelled) return;
        setPrevious(lastSeenRelease());
        rememberRelease(release.manifest.release_id);
        setState({ status: "ready", release });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setState({
          status: "failed",
          reason: error instanceof Error ? error.message : String(error),
        });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // A country profile belongs under Countries in the navigation, so the
  // reader can see where they are rather than losing the highlight entirely.
  const current = route.page === "country" ? "countries" : route.page;
  const active = ["countries","country"].includes(current) ? "commodities" : ["chain","assumptions"].includes(current) ? "watch" : current === "what-if" || (current==="commodities"&&route.id==="what-if") ? "stress" : current === "wheat" ? "system" : current;

  useEffect(() => {
    const name = NAV.find(n => n.page === active)?.label;
    document.title = (name && active !== "home" ? name + " · " : "") + "Global Food System Observatory";
  }, [active]);

  return (
    <>
      <a className="skip" href="#content" onClick={e=>{e.preventDefault();document.getElementById("content")?.focus();document.getElementById("content")?.scrollIntoView()}}>
        Skip to the main content
      </a>

      <header className="site-head" onKeyDown={ev => {
        if (menu && ev.key === "Escape") {
          setMenu(false);
          document.getElementById("menu-toggle")?.focus();
        }
      }}>
        <div className="site-width">
          <div className="identity">
            <a className="signature" href={to("home")} onClick={() => setMenu(false)}>
              <img alt="" width="45" height="45" src={import.meta.env.BASE_URL+"favicon.svg"} />
              <span>Global Food System Observatory<small>Arrell Food Institute · University of Guelph</small></span>
            </a>
            <div className="edition">
              {state.status === "ready" && <span><Icon name="calendar"/> Release of {dateWords(state.release.manifest.generated_at_utc)}</span>}
              <a href={to("how")} aria-current={active === "how" ? "page" : undefined}>
                <Icon name="book"/> Sources and methods
              </a>
            </div>
            <button id="menu-toggle" aria-expanded={menu} aria-controls="main-nav"
              onClick={() => setMenu(!menu)}><Icon name={menu ? "close" : "menu"}/>{menu ? "Close" : "Menu"}</button>
          </div>
          <nav id="main-nav" aria-label="Main" className={menu ? "open" : ""}>
            {NAV.map(item => <a key={item.page} href={to(item.page)} onClick={() => setMenu(false)}
              aria-current={active === item.page ? "page" : undefined}>{item.label}</a>)}
          </nav>
        </div>
      </header>

      <main id="content" className={"page-" + active} tabIndex={-1}>
        {state.status === "loading" ? (
          <p aria-live="polite">Loading the latest figures…</p>
        ) : null}

        {state.status === "failed" ? (
          <>
            <h1>The figures could not be loaded</h1>
            <p>We could not verify this release. Try again to load the figures for your selection.</p>
            <button className="primary" onClick={() => window.location.reload()}>Try again</button>
            <details className="fold"><summary>Technical details</summary><p>{state.reason}</p></details>
            <p>
              If this keeps happening, please tell us:{" "}
              <a href="mailto:mbodrudd@uoguelph.ca">mbodrudd@uoguelph.ca</a>.
            </p>
          </>
        ) : null}

        {state.status === "ready" ? (
          <>
            {previous && previous !== state.release.manifest.release_id ? (
              <p className="figure-note" aria-live="polite">
                The figures have been updated since you were last here
                (release {state.release.manifest.release_id}, put together{" "}
                {dateWords(state.release.manifest.generated_at_utc)}).
              </p>
            ) : null}

            {current==="home" ? <Overview release={state.release} route={route}/> : null}
            {current==="system" ? <ReaderGuide route={route}/> : null}
            {["commodities","stress"].includes(current) ? (
              <CommodityWorkspace
                release={state.release}
                route={route}
                key={current+":"+route.id}
                mode={current==="stress" || route.id === "what-if" ? "stress" : "explore"}
              />
            ) : null}
            {current === "replay" ? <Replay route={route} manifest={state.release.manifest}/> : null}
            {current === "wheat" ? <Home release={state.release} /> : null}

            {current === "watch" ? <><DecisionIntelligence key="watch" release={state.release} route={route} mode="watch"/><details className="fold"><summary>How disruptions spread through the system</summary><SystemPathways/></details><p><a href={href("chain")}>Detailed wheat supply-chain analysis</a> · <a href={href("assumptions")}>Assumptions behind the wheat scenario</a></p></> : null}
            {current === "briefs" ? <DecisionIntelligence key="briefs" release={state.release} route={route} mode="briefs"/> : null}
            {current === "how" ? <><HowItWorks release={state.release}/><details className="fold"><summary>Other observatories and when to use them</summary><Landscape/></details><details className="fold"><summary>Data coverage, checks and historical evaluation</summary><DecisionIntelligence key="methods" release={state.release} route={route} mode="methods"/></details><details className="fold"><summary>Source directory and access conditions</summary><SourceAtlas release={state.release}/></details></> : null}
            {current === "countries" && !route.id ? (
              <Countries release={state.release} />
            ) : null}
            {countryProfile ? (
              <CountryPage release={state.release} iso={countryProfile.toUpperCase()} />
            ) : null}
            {current === "chain" ? <ChainPage release={state.release} /> : null}
            {current === "what-if" ? (
              <WhatIf
                release={state.release}
                preselect={route.query.get("country") ?? undefined}
              />
            ) : null}
            {current === "assumptions" ? <Assumptions release={state.release} /> : null}

            {!NAV.some((n) => n.page === current) && !["country","countries","chain","what-if","assumptions","commodities","wheat"].includes(route.page) ? (
              <>
                <h1>That page is not here</h1>
                <p>
                  <a href={href("home")}>Start from the home page</a>.
                </p>
              </>
            ) : null}
          </>
        ) : null}
            {state.status === "ready" && <NextStage page={active} query={new URLSearchParams(context)} />}
      </main>

      <footer className="site-foot">
        <div className="site-width">
          <div>
            <strong>Global Food System Observatory</strong>
            <p>Arrell Food Institute · University of Guelph</p>
            <p>This research prototype does not issue warnings or forecasts. FAO, the World Bank and other providers retain their data rights and are not responsible for our conclusions.</p>
          </div>
          <div className="foot-links">
            <a href={to("how")}>Sources and methods</a>
            <a href="https://bdzion.github.io/canada-food-system-observatory/#/">Canada Food System Observatory ↗</a>
            <a href="mailto:mbodrudd@uoguelph.ca">Report an error or send feedback</a>
          </div>
          {state.status === "ready" && <div>
            <strong>Release of {dateWords(state.release.manifest.generated_at_utc)}</strong>
            <p>{state.release.sources.sources.filter(s => !s.older_than_expected && s.provider_updated).length} of {state.release.sources.sources.length} core sources within their expected age.</p>
            <small>{state.release.manifest.release_id}</small>
          </div>}
        </div>
      </footer>
    </>
  );
}
