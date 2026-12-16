"""Actual Chromium verification of built site against a validated snapshot."""
import os
from playwright.sync_api import sync_playwright
URL=os.environ.get("GFSO_TEST_URL","http://127.0.0.1:4173/global-food-system-observatory/")
with sync_playwright() as p:
    browser=p.chromium.launch()
    for width,height in [(1440,900),(390,844)]:
        page=browser.new_page(viewport={"width":width,"height":height})
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        # A single gateway failure on the first release read should recover.
        page.route("**/data/manifest.json",lambda route:route.fulfill(status=503,body="temporarily unavailable"),times=1)
        for route,title in [("home","Where does our food come from?"),("system","The system"),("commodities?commodity=maize&geo=CAN","The indicators"),("watch","The threats"),("stress?commodity=wheat&geo=BGD","Possible timelines"),("briefs","Country briefs"),("how","Sources and methods")]:
            page.goto(URL+"#/"+route,wait_until="domcontentloaded")
            page.get_by_role("heading",name=title,exact=True,level=1).wait_for(timeout=30000)
            page.wait_for_timeout(300)
            assert not page.locator("body").inner_text().startswith("Nothing is being shown"),route
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 4"),f"Horizontal overflow {width} {route}"
            print(width,route,"rendered")
        # Exercise a sparse product without silently replacing the country.
        page.goto(URL+"#/home?commodity=cassava&geo=CAN")
        page.get_by_role("combobox",name="Food",exact=True).wait_for(timeout=15000)
        assert page.get_by_role("combobox",name="Country",exact=True).input_value()=="CAN"
        page.get_by_role("link",name="Open full map",exact=False).click()
        page.get_by_role("combobox",name="Map indicator",exact=True).wait_for(timeout=15000)
        assert page.get_by_role("combobox",name="Country",exact=True).input_value()=="CAN"
        assert "view=map" in page.url
        page.goto(URL+"#/system?commodity=wheat&geo=CAN")
        page.get_by_role("link",name="Energy and fertilizer prices",exact=False).click()
        page.get_by_role("heading",name="Energy and fertilizer prices",exact=True).wait_for(timeout=15000)
        assert "view=prices" in page.url and "geo=CAN" in page.url
        page.goto(URL+"#/home?commodity=wheat&geo=global")
        page.get_by_role("button",name="Exports",exact=True).click()
        page.get_by_role("button",name="Table",exact=True).click()
        page.get_by_role("searchbox",name="Filter the country table").fill("Canada")
        page.get_by_role("button",name="Canada",exact=True).click()
        assert page.get_by_role("combobox",name="Country",exact=True).input_value()=="CAN"
        page.get_by_role("link",name="Explore indicators",exact=True).click()
        page.wait_for_url("**/#/commodities?commodity=wheat&geo=CAN&measure=exports_t")
        page.get_by_role("heading",name="The indicators",exact=True,level=1).wait_for(timeout=30000)
        page.get_by_role("combobox",name="Commodity",exact=True).wait_for(timeout=30000)
        page.get_by_role("combobox",name="Commodity",exact=True).select_option("maize")
        page.get_by_role("heading",name="The indicators",exact=True,level=1).wait_for(timeout=30000)
        assert page.get_by_role("combobox",name="Commodity",exact=True).input_value()=="maize"
        page.get_by_role("combobox",name="Country",exact=True).select_option("BGD")
        page.wait_for_function("location.hash.includes('geo=BGD')")
        page.get_by_role("button",name="Compare foods",exact=True).click()
        page.get_by_role("heading",name="The buffers, food by food",exact=True).wait_for(timeout=30000)
        page.get_by_role("combobox",name="Measure for Bangladesh").select_option("supplier_hhi")
        page.get_by_role("heading",name="Supplier concentration · Bangladesh",exact=True).wait_for(timeout=15000)
        page.get_by_role("button",name="Worldwide",exact=True).click()
        page.get_by_role("heading",name="Global trade and stocks",exact=True).wait_for(timeout=30000)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 4")
        if width < 791:
            assert page.get_by_role("combobox",name="Global measure",exact=True).is_visible()
        else:
            assert page.get_by_role("columnheader",name="Buffer",exact=True).is_visible()
        page.get_by_role("button",name="Bangladesh",exact=True).click()
        assert page.get_by_role("combobox",name="Measure for Bangladesh").input_value()=="supplier_hhi"
        if width < 791:
            page.get_by_role("button",name="Menu",exact=True).click()
        page.get_by_role("link",name="The threats",exact=True).click()
        page.get_by_role("heading",name="The threats",exact=True,level=1).wait_for(timeout=30000)
        assert page.get_by_role("combobox",name="Country",exact=True).input_value()=="BGD"
        page.get_by_role("button",name="Reports and hazards",exact=True).click()
        page.get_by_role("heading",name="What others are reporting about Bangladesh",exact=True).wait_for(timeout=15000)
        page.get_by_role("link",name="FAO country brief for Bangladesh",exact=False).wait_for(timeout=15000)
        assert "no organization filed" not in page.locator("main").inner_text()
        page.get_by_role("button",name="Weather",exact=True).click()
        weather = page.get_by_role("combobox",name="Choose a country",exact=True)
        weather.wait_for(timeout=15000)
        weather.select_option("CAN")
        page.get_by_role("heading",name="Rainfall in Canada",exact=True).wait_for(timeout=15000)
        assert page.get_by_role("combobox",name="Country",exact=True).input_value()=="CAN"
        assert "geo=CAN" in page.url and "section=climate" in page.url
        page.goto(URL+"#/stress?commodity=wheat&geo=BGD&stop=60&months=8")
        loss=page.get_by_role("slider",name="Share of shipments lost",exact=False)
        loss.wait_for(timeout=15000)
        assert loss.input_value()=="60"
        loss.press("End")
        page.get_by_role("button",name="Share shipment scenario",exact=True).click()
        scenario=page.get_by_role("textbox",name="Link to these shipment assumptions").input_value()
        assert "from=" in scenario and "stop=100" in scenario
        page.get_by_role("button",name="Reset",exact=True).click()
        assert loss.input_value()=="30"
        page.goto(scenario)
        page.wait_for_function("document.querySelector('input[type=range]')?.value==='100'")
        page.get_by_role("slider",name="Duration",exact=False).press("Home")
        page.get_by_text("Both responses begin immediately",exact=False).wait_for(timeout=10000)
        assert "months=1" in page.url
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 4")
        print(width, "country comparison, weather, unavailable feeds and scenario link passed")
        page.goto(URL+"#/briefs?commodity=rice&geo=BGD",wait_until="domcontentloaded")
        page.get_by_role("heading",name="Milled rice in Bangladesh",exact=True).wait_for(timeout=30000)
        page.get_by_role("button",name="Download country brief").wait_for(timeout=30000)
        with page.expect_download() as download:
            page.get_by_role("button",name="Download country brief").click()
        assert download.value.suggested_filename.startswith("gfso-brief-BGD-rice-")
        page.get_by_text("Household budgets and affordability",exact=True).click()
        page.get_by_role("heading",name="How much room is there in a household budget?",exact=True).wait_for(timeout=15000)
        page.get_by_role("link",name="Compare imports and stocks across foods in Bangladesh",exact=False).click()
        page.get_by_role("heading",name="Imports and stocks in Bangladesh",exact=True).wait_for(timeout=30000)
        assert page.get_by_role("combobox",name="Commodity",exact=True).input_value()=="all"
        page.goto(URL+"#/replay")
        page.get_by_role("button",name="Next release",exact=False).click()
        assert "on=" in page.url
        page.get_by_role("button",name="Previous release",exact=True).click()
        assert "on=" not in page.url
        if any(f["name"]=="monitor.json" for f in page.request.get(URL+"data/manifest.json").json()["files"]):
            page.get_by_text("How often did a price signal precede a rise?",exact=True).click()
            page.locator(".audit-panel[open]").first.wait_for(timeout=8000)
            print(width,"Price controls",page.locator(".audit-panel").first.inner_text()[:240])
            page.get_by_role("combobox",name="Evaluation period",exact=True).select_option("all",timeout=10000)
            page.get_by_role("combobox",name="Starting months",exact=True).select_option("month")
            page.locator(".obs-score td").first.wait_for()
            print(width,"Historical counts",page.locator(".obs-score tbody").inner_text()[:100])
            page.goto(URL+"#/stress?commodity=wheat&geo=BGD&from=CAN")
            page.get_by_text("How long could a buyer wait?",exact=True).click()
            page.locator(".audit-panel .obs-bars button").first.click()
            assert page.locator(".audit-panel .obs-bars button").first.get_attribute("aria-pressed")=="true"
            for section in ("local","supply","climate","gaps"):
                page.goto(URL+"#/watch?geo=BGD&commodity=wheat&section="+section)
                page.locator(".obs .obs-box h2").first.wait_for(timeout=20000)
                print(width,"Checking",section)
                for item in page.locator(".obs details.fold > summary").all():
                    item.click()
                if section=="local":
                    page.get_by_role("heading",name="Domestic retail food prices").first.wait_for(timeout=15000)
                    print(width,"Local price evidence",page.locator(".obs").inner_text()[:280])
                if section=="supply":
                    print(width,"Supply evidence",page.locator(".obs").inner_text()[:300])
                if section=="gaps":
                    assert page.locator(".obs-status").count()>=9
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 4"),f"Horizontal overflow {width} {section}"
            print(width,"Market evidence, maps, trade panels, delay choices and retrospective test passed")
        assert not errors,errors
        page.close()
    browser.close()
