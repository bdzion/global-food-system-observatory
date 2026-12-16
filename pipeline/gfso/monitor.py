"""Country and route evidence. Each provider fails independently.

Publish small attributed summaries. Group only on exact dates, products, units
and scopes. Retain last verified data with its original retrieval date.
"""
from __future__ import annotations
import csv
import io
import math
import re
import json
import calendar
from collections import defaultdict, Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta, datetime
from pathlib import Path
from urllib.parse import urljoin
import pycountry
from bs4 import BeautifulSoup
from . import core, extract, SCHEMA_VERSION
from .connectors import faostat

GRAIN="https://www.grainscanada.gc.ca/en/grain-research/statistics/exports-grain-licensed-facilities/"
BIS="https://stats.bis.org/api/v1/data/WS_XRU/M...A"
PORT="https://services9.arcgis.com/weJ1QsnbMYJlCHdG/arcgis/rest/services/Daily_Chokepoints_Data/FeatureServer/0/query"
JRC="https://agricultural-production-hotspots.ec.europa.eu/"
ASIS="https://eo.apps.fao.org/"
IPC="https://data.humdata.org/api/3/action/package_show?id=global-acute-food-insecurity-country-data"
FEWS="https://fdw.fews.net/api/marketpricefacts.csv"
WTO="https://qr.wto.org/en/"
ASI_IMG="https://asis-esri.fao.org/image/rest/services/ASI_D/ImageServer"


def now():
    return core.utc_now().date()


def raw(url, params=None):
    return core.fetch(url, params=params, timeout=45, attempts=1)


def get(url, params=None):
    return json.loads(raw(url,params))


def csv_rows(body):
    return csv.DictReader(io.StringIO(body.decode("utf-8-sig")))


def num(x):
    v=float(x)
    if not math.isfinite(v) or v<0:
        raise ValueError("Invalid measurement")
    return v


def alpha3(code):
    c=pycountry.countries.get(alpha_2=code) if code and len(code)==2 else None
    return c.alpha_3 if c else None


def one(series, period, v):
    if period in series and series[period]!=v:
        raise ValueError("Conflicting observations")
    series[period]=v


def month_before(d, count):
    y,m=divmod(d.year*12+d.month-1-count,12)
    return date(y,m+1,1)


def exchange(rows):
    rates=defaultdict(dict)
    for r in rows:
        if (r["FREQ"]!="M" or r["COLLECTION"]!="A" or r["UNIT_MULT"]!="0"
                or r["OBS_STATUS"] not in ("A","P","E") or r.get("OBS_CONF") not in ("F","",None)):
            continue
        iso=alpha3(r["REF_AREA"])
        month=date.fromisoformat(r["TIME_PERIOD"]+"-01")
        if not iso or month>=now().replace(day=1) or not r["OBS_VALUE"]:
            continue
        val=num(r["OBS_VALUE"])
        if val and re.fullmatch("[A-Z]{3}",r["CURRENCY"]):
            one(rates[(iso,r["CURRENCY"])],r["TIME_PERIOD"],val)
    return [dict(iso=iso,label=cur,series=dict(sorted(points.items())[-18:]),period=max(points))
            for (iso,cur),points in rates.items() if len(points)>=2 and max(points)>=month_before(now(),18).isoformat()[:7]]


def fx():
    return exchange(csv_rows(raw(BIS,{"format":"csv","startPeriod":month_before(now(),24).isoformat()[:7]})))

def ports(features):
    counts=defaultdict(dict)
    for f in features:
        r=f["attributes"]
        if r["n_dry_bulk"] is None:
            continue
        day=date.fromisoformat(r["date"])
        count=num(r["n_dry_bulk"])
        if not count.is_integer() or day>=now() or not r["portname"]:
            continue
        one(counts[r["portname"]],day,count)
    out=[]
    for name,days in counts.items():
        end=max(days)
        interval=[days.get(end-timedelta(days=i)) for i in range(28)]
        if None in interval:
            continue
        prior=sum(interval[14:])
        out.append(dict(label=name,period=end.isoformat(),value=sum(interval[:14]),previous=prior,
                        series={k.isoformat():v for k,v in sorted(days.items())[-28:]}))
    return sorted(out,key=lambda r:-r["value"])


def portwatch():
    since=now()-timedelta(days=65)
    payload=get(PORT,{"where":f"date >= DATE '{since}'","outFields":"date,portid,portname,n_dry_bulk",
                      "returnGeometry":"false","f":"json","resultRecordCount":10000})
    if payload.get("exceededTransferLimit"):
        raise ValueError("Truncated vessel counts")
    return ports(payload["features"])

NUTRIENTS={"Nutrient nitrogen N (total)":"Nitrogen (N)",
           "Nutrient phosphate P2O5 (total)":"Phosphate (P₂O₅)",
           "Nutrient potash K2O (total)":"Potash (K₂O)"}


def nutrient_flows(rows):
    table=extract.country_table()
    names={v["iso3"]:v["name"] for v in table.values()}
    groups=defaultdict(dict)
    for r in rows:
        if r["Element Code"]!="5610" or r["Unit"]!="t" or r["Item"] not in NUTRIENTS or not r["Value"]:
            continue
        year=int(r["Year"])
        if not now().year-4<=year<now().year:
            continue
        buyer=extract._iso(table,r["Reporter Country Code (M49)"])
        seller=extract._iso(table,r["Partner Country Code (M49)"])
        if not buyer or not seller or buyer==seller:
            continue
        amount=num(r["Value"])
        if amount>0:
            one(groups[buyer,NUTRIENTS[r["Item"]],year],seller,(amount,r["Flag"]))
    out=[]
    if not groups:return out
    latest=max(k[2] for k in groups)
    for (iso,label,year),values in groups.items():
        if year!=latest:continue
        total=sum(x[0] for x in values.values())
        top=sorted(values,key=lambda k:-values[k][0])[:5]
        out.append(dict(iso=iso,label=label,period=str(year),value=round(total,3),
                        partners=len(values),suppliers=[dict(iso=k,name=names[k],flag=values[k][1],
                        share=round(100*values[k][0]/total,2)) for k in top]))
    return out


def fertilizer():
    return nutrient_flows(faostat.rows("RFM"))


GRAINS={"Wheat":"wheat","Durum":"wheat","Wheat (excluding durum)":"wheat",
        "Barley":"barley","Corn":"maize","Soybeans":"soybeans","Canola":"rapeseed",
        "Lentils":"lentils","Chickpeas":"chickpeas"}
ALIASES={"China P.R.":"CHN","United States":"USA","South Korea":"KOR","Viet Nam":"VNM",
         "Türkiye":"TUR","Turkey":"TUR","Iran":"IRN","Tanzania":"TZA","Egypt":"EGY",
         "Taiwan":"TWN","United Kingdom":"GBR","Russia":"RUS"}


def exports(rows):
    names={v["name"]:v["iso3"] for v in extract.country_table().values()}
    names.update(ALIASES)
    groups=defaultdict(Counter)
    for r in rows:
        product=GRAINS.get(r["Grain"].strip())
        if not product or not r["Ktonnes"]:continue
        month=date(int(r["Year"]),list(calendar.month_name).index(r["Month"].strip()),1)
        if not month_before(now(),36)<=month<now().replace(day=1):continue
        dest=names.get(r["Destination"].strip())
        amount=num(r["Ktonnes"])*1000
        if dest and dest!="CAN" and amount>0:
            groups[dest,product][month.isoformat()[:7]]+=amount
    result=[]
    for (iso,food),months in groups.items():
        series={k:round(v,2) for k,v in sorted(months.items())}
        result.append(dict(iso=iso,food=food,label="Canada",period=max(series),series=series))
    return result


def canada():
    return exports(csv_rows(core.fetch(GRAIN+"csv/exports.csv",timeout=55,attempts=2)))



def fews_prices(rows):
    obs=defaultdict(dict)
    for r in rows:
        if (r["source_organization"]!="FEWS NET" or r["collection_status"]!="Published"
            or r["status"]!="Collected" or r["price_type"]!="Retail" or not r["value"]):
            continue
        iso=alpha3(r["country_code"])
        d=date.fromisoformat(r["period_date"])
        if not iso or d>now() or not all(r[k] for k in ("market","product","unit","currency")):continue
        key=(iso,r["market"],r["product"],r["unit"],r["currency"],r["cpcv2"],r.get("product_source"))
        val=num(r["value"])
        day=d.isoformat()
        if val>0:
            if day in obs[key] and obs[key][day]!=val:
                obs[key][day]=None
            else:
                obs[key][day]=val
    out=[]
    for (iso,market,label,unit,cur,code,origin),values in obs.items():
        recent={k:v for k,v in sorted(values.items()) if v is not None}
        if len(recent)<2:continue
        out.append(dict(iso=iso,label=label,market=market,unit=unit,currency=cur,
                        code=code,origin=origin,period=max(recent),series=dict(list(recent.items())[-12:])))
    return sorted(out,key=lambda r:(r["period"],len(r["series"])),reverse=True)


def fews():
    # Limit to a transparent sample of FEWS NET's own observations per country.
    countries=["KE","ET","UG","SO","SD","NG","ZM","MW","MZ","YE","GT","HT"]
    def collect(code):
        try:
            data=csv_rows(raw(FEWS,{"country_code":code,"start_date":month_before(now(),9).isoformat()}))
            return fews_prices(r for r in data if r.get("country_code")==code)[:20]
        except (core.SourceError,ValueError,KeyError,UnicodeError,csv.Error):
            return None
    with ThreadPoolExecutor(max_workers=2) as pool:
        batches=list(pool.map(collect,countries))
    return {"rows":[r for batch in batches for r in (batch or [])],
            "failed":[code for code,batch in zip(countries,batches) if batch is None]}

# Only national IPC records under the reviewed public resource. Countries using
# Cadre Harmonise have their own terms and are excluded from this extract.
IPC_RESOURCE="6926dff7-658a-49e1-8d61-0ed8a983fbe1"
IPC_COUNTRIES=set("AFG AGO BGD BDI CAF COD DJI SLV SWZ GTM HTI HND KEN LSO MDG MWI MOZ NAM NPL PAK PSE SOM SSD SDN TZA UGA YEM ZMB ZWE".split())


def classification(rows):
    groups=defaultdict(dict)
    for r in rows:
        iso=r["Country"]
        stage=r["Validity period"].strip().lower()
        if (iso not in IPC_COUNTRIES or r["Phase"] not in {"all","3+"} or
                stage not in {"current","first projection","second projection"} or not r["Number"]):
            continue
        start,end=date.fromisoformat(r["From"]),date.fromisoformat(r["To"])
        analysis=datetime.strptime(r["Date of analysis"],"%b %Y").date()
        if start>end or analysis>now() or end<month_before(now(),24):
            continue
        value=num(r["Number"])
        if value.is_integer():
            one(groups[iso,analysis.isoformat()[:7],stage,start.isoformat(),end.isoformat()],r["Phase"],int(value))
    out=[]
    for (iso,period,stage,start,end),v in sorted(groups.items()):
        if "3+" not in v or not v.get("all") or v["3+"]>v["all"]:continue
        out.append(dict(iso=iso,period=period,label=stage,start=start,end=end,
                        value=v["3+"],assessed=v["all"]))
    return out


def ipc():
    pkg=get(IPC)["result"]
    if pkg["organization"]["name"]!="ipc" or pkg.get("license_id") not in {"other-pd-nr","cc-by-nc-sa-igo"}:
        raise PermissionError
    res=next((r for r in pkg["resources"] if r["id"]==IPC_RESOURCE and
              r["name"]=="ipc_global_national_long_latest.csv" and r["format"]=="CSV"),None)
    if not res or not res["url"].startswith("https://data.humdata.org/"):
        raise PermissionError
    updated=date.fromisoformat((res.get("last_modified") or pkg["metadata_modified"])[:10])
    return dict(resource=IPC_RESOURCE,updated=updated.isoformat(),
                rows=classification(csv_rows(raw(res["url"]))))


# Pointer-only index. Screen public listing titles, retain the original link,
# issuing member and dates, never infer a current ban from a notification.
PRODUCTS={"apples":"apples?", "potatoes":"potato(?:es)?", "wheat":"wheat",
          "rice":"rice", "soybeans":"soybeans?", "maize":"maize|corn",
          "barley":"barley","cattle_meat":"beef","chicken":"poultry|chicken",
          "pig_meat":"pork","eggs":"eggs?", "lentils":"lentils?",
          "palm_oil":"palm oil","sugar":"sugar","fertilizer":"fertili[sz]ers?",
          "food":"foodstuffs?|food products?|cereals?|flour|grain|vegetable oils?"}


def notices(html):
    doc=BeautifulSoup(html,"html.parser")
    rows={}
    for tr in doc.select("tr"):
        cells=[c.get_text(" ",strip=True) for c in tr.select("td")]
        a=tr.find("a",href=re.compile(r"/en/qrs/\d+"))
        if len(cells)<5 or not a:continue
        link=urljoin(WTO,a["href"])
        if not re.fullmatch(r"https://qr\.wto\.org/en/qrs/\d+(?:/\d+)?",link):continue
        code,member,title,first,last=cells[:5]
        terms=[k for k,expr in PRODUCTS.items() if re.search(r"\b(?:"+expr+r")\b",title,re.I)]
        if not terms or not member:continue
        start=core.parse_date(first)
        if not start:continue
        end=core.parse_date(last)
        rows[link]=dict(label=member,code=code,topics=terms,url=link,period=start.isoformat(),
                        end=end.isoformat() if end else None,description=title[:175])
    return list(rows.values())


def policy():
    info=raw(WTO+"qrs")
    if b"Reporting member" not in info or b"In force from" not in info:
        raise ValueError("Notification table changed")
    return notices(info)


def dekad(year,number):
    if not 1<=number<=36:raise ValueError("Invalid ten-day interval")
    m,part=divmod(number-1,3)
    return date(year,m+1,[10,20,calendar.monthrange(year,m+1)[1]][part])


def cropland(features):
    out=[]
    for f in features:
        a=f["attributes"]
        if a["Land_Type"]!="Cropland" or a["Season"] not in ("Season 1","Season 2"):continue
        year,d=map(int,a["Year_Dekad"].split("-"))
        day=dekad(year,d)
        if day>now() or day<now()-timedelta(days=62):continue
        if not re.fullmatch(r"ASIS\.ASI-D\.\d{4}-\d{2}-D[123]\.GS[12]\.LC-C",a["Name"]):continue
        out.append(dict(period=day.isoformat(),label=a["Season"],id=int(a["OBJECTID"]),
                        index=d,layer=a["Name"]))
    return sorted(out,key=lambda r:(r["period"],r["label"]),reverse=True)[:8]


def asis():
    payload=get(ASI_IMG+"/query",{"where":f"Year >= {now().year-1}",
        "outFields":"Name,Year,Year_Dekad,Season,Land_Type,Dekad,OBJECTID",
        "returnGeometry":"false","f":"json"})
    layers=cropland(payload["features"])
    return layers

def asap():
    from xml.etree import ElementTree as ET
    url=JRC+"public/ows"
    doc=ET.fromstring(raw(url,{"service":"WFS","request":"GetCapabilities","version":"2.0.0"}))
    names=[n.text for n in doc.iter() if n.tag.endswith("}Name") and
           re.fullmatch(r"[\w-]+:warnings?_crop",n.text or "",re.I)]
    if not names:raise ValueError("No crop warning layer")
    # Keep a limited sample of official regional classifications. Never add
    # ordinal warning classes together or infer a percentage harvest loss.
    data=get(url,{"service":"WFS","version":"2.0.0","request":"GetFeature",
                  "typeNames":names[0],"outputFormat":"application/json","count":5000})
    if str(data.get("numberMatched","")).isdigit() and int(data["numberMatched"])>len(data["features"]):
        raise ValueError("Truncated warning layer")
    out=[]
    for feature in data["features"]:
        p={k.lower():v for k,v in feature["properties"].items()}
        def take(*ids):
            return next((str(p[i]) for i in ids if p.get(i) is not None),"")
        iso=take("iso3","iso3_code","adm0_iso3")
        area=take("name1","adm1_name","gaul1_name","asap1_name","name_1")
        level=take("warning","warning_crop","warn","wcode","w_class")
        d=core.parse_date(take("date","date_end","end_date","dekad_date")[:10])
        if not d or d>now() or not re.fullmatch("[A-Z]{3}",iso) or not area or not level:continue
        out.append(dict(iso=iso,label=area,period=d.isoformat(),classification=level))
    return out


# Retrieval interval in hours controls load on providers. Age in days is a
# display convention for the latest observation, independent of retrieval.
FAO_TERMS="https://www.fao.org/contact-us/terms/db-terms-of-use/en/"
IPC_TERMS="https://creativecommons.org/licenses/by-nc-sa/3.0/igo/"
SOURCES={
    "asis":(asis,"FAO agricultural stress",ASIS+"asis/index_1.jsp?lang=en","Every ten days",18,32,
            "Satellite assessment","FAO ASIS · CC BY 4.0",FAO_TERMS,
            "Cropland conditions by growing season. Affected area cannot be read as an equivalent loss in production."),
    "asap":(asap,"JRC ASAP crop warnings",JRC+"download.php","Every ten days",18,32,
            "Satellite assessment","European Commission JRC · Rembold, 2018","https://commission.europa.eu/legal-notice_en",
            "Regional vegetation anomalies. Local field checks are necessary to interpret a warning."),
    "grain":(canada,"Canadian grain exports",GRAIN,"Monthly",24,100,
            "Reported departures","Canadian Grain Commission · Open Government Licence","https://open.canada.ca/en/open-government-licence-canada",
            "Exports from licensed Canadian facilities to named destinations. Grade and facility volumes are summed and converted from thousands of tonnes. Missing months remain blank. Departures do not confirm arrivals."),
    "ports":(portwatch,"PortWatch", "https://portwatch.imf.org/","Daily observations",12,21,
             "Vessel counts","International Monetary Fund · PortWatch","https://www.imf.org/en/about/copyright-and-terms",
             "Dry-bulk passages over two consecutive 14-day periods. Cargo, origin and destination are unknown. A ship can pass several chokepoints."),
    "fertilizer":(fertilizer,"Fertilizer suppliers","https://www.fao.org/statistics/events/events-detail/detailed-trade-matrix.-july-2026-update/","Annual",120,820,
            "Bilateral trade","FAOSTAT · RFM · CC BY 4.0",FAO_TERMS,
            "Nutrient equivalents from the latest year of positive bilateral imports. Shares refer to the recorded partners. Domestic production and suppliers with missing records are outside this denominator."),
    "rates":(fx,"Exchange rates","https://data.bis.org/topics/XRU","Monthly averages",24,100,
             "Reference rates","Bank for International Settlements · WS_XRU","https://data.bis.org/help/legal",
             "Local currency per US dollar. The local benchmark uses the rate and price for the same month. Contracts, transport, tariffs and retail margins are excluded."),
    "fews":(fews,"FEWS NET market prices","https://fews.net/","Varies by market",24,110,
            "Observed retail prices","FEWS NET","https://help.fews.net/fdp/data-and-information-use-and-attribution-policy",
            "Selected published retail quotes collected by FEWS NET, up to 20 series in each of 12 countries checked. These are individual market and product observations."),
    "ipc":(ipc,"Acute food insecurity","https://www.ipcinfo.org/","On assessment",24,250,
           "IPC assessment","IPC · CC BY-NC-SA 3.0 IGO",IPC_TERMS,
           "IPC Phase 3 or above among the population assessed. The analysis may cover only parts of a country. The provider’s classification and projections refer to distinct periods. Selected national rows from HDX, shared under the same licence."),
    "policy":(policy,"WTO trade notifications",WTO+"qrs","As notified",6,180,
              "Notice links","WTO · Quantitative Restrictions","https://www.wto.org/english/tratop_e/qr_e/qr_e.htm",
              "Food and fertilizer keywords in the first public results page. Dates refer to the reported measure. Confirm products, partners, exceptions and present legal status in the original notification.")
}

def previous(out, filename):
    """Reuse only a verified file from the last release on the data branch."""
    manifest=core.read_json(out/"manifest.json",{})
    info=next((f for f in manifest.get("files",[]) if f["name"]==filename),None)
    path=out/filename
    if (info and path.is_file() and path.stat().st_size==info["bytes"]
        and core.checksum(path)==info["sha256"]):
        payload=core.read_json(path,{})
        if payload.get("schema_version")==SCHEMA_VERSION:return payload
    return {}


def source(key, spec, old):
    fn,label,url,frequency,hours,days,kind,credit,terms,scope=spec
    timestamp=core.utc_now()
    meta=dict(label=label,url=url,frequency=frequency,checked=core.iso(timestamp),
              stale_days=days,kind=kind,credit=credit,terms=terms,scope=scope)
    prior=old.get(key,{})
    age=None
    if prior.get("rows") and prior.get("url")==url and prior.get("terms")==terms:
        try:age=(timestamp-datetime.fromisoformat(prior["retrieved"])).total_seconds()/3600
        except (KeyError,ValueError,TypeError):pass
    if age is not None and 0<=age<hours and prior.get("status")=="available":
        return prior
    try:
        data=fn()
        data=data if isinstance(data,dict) else {"rows":data}
        if not data["rows"]:raise ValueError("No eligible data")
        json.dumps(data,allow_nan=False)
        return {**meta,**data,"retrieved":core.iso(core.utc_now()),"status":"available",
                "latest":max(r["period"] for r in data["rows"])}
    except PermissionError:
        return {**meta,"rows":[],"status":"rights_review"}
    except Exception as exc:
        # Optional upstream failures cannot invalidate core food balances.
        # Only retain a verified snapshot briefly, with its original dates.
        print("Provider check",key,type(exc).__name__,flush=True)
        if age is not None and 0<=age<min(30,days)*24:
            return {**prior,"status":"retained","checked":meta["checked"]}
        return {**meta,"rows":[],"status":"unavailable"}


def gather(out):
    prior=previous(out,"monitor.json").get("sources",{})
    with ThreadPoolExecutor(max_workers=4) as pool:
        results=dict(zip(SOURCES,pool.map(lambda k:source(k,SOURCES[k],prior),SOURCES)))
    for name,item in results.items():
        print("Evidence:",name,item["status"],item.get("latest"),len(item["rows"]),flush=True)
    return {"schema_version":SCHEMA_VERSION,"sources":results}


def smoke():
    with ThreadPoolExecutor(max_workers=5) as pool:
        for key,feed in zip(SOURCES,pool.map(lambda k:source(k,SOURCES[k],{}),SOURCES)):
            print("Source check",key,feed["status"],len(feed["rows"]),feed.get("failed",[]),
                  feed.get("latest"),repr(feed["rows"][:1])[:350],flush=True)

    # Inspect the public map catalogue and provider availability.
    import httpx
    def quick(item):
        name,url=item
        try:
            res=httpx.get(url,timeout=24,follow_redirects=True)
            info=str(res.status_code)
            if name=="CA" and res.is_success:
                r=list(csv_rows(res.content))
                info=(set(x["Grain"] for x in r),r[-1],sum(x["Destination"]=="Bangladesh" for x in r))
            if name=="ASI":
                info=[l.strip()[:130] for l in res.text.splitlines() if re.search(r'(land==|land\s?=|a[1cC]1_s1|dekad_y_s1.*value=)',l)][:9]
            if name=="ASIg":
                info=[(t.get("value"),t.get_text(strip=True)[:17]) for t in BeautifulSoup(res.content,"html.parser").select("#dekad_y_s1 option,#dekad_d_s1 option")][:2]
            if name=="GD":
                info=re.findall(r"<gdacs:[^>]+>[^<]*",res.text)[:18]
            if name in ("ASAP","Previous"):
                info=(res.status_code,[l[:210] for l in res.text.splitlines() if "warnings_ts" in l or "wfs_warning" in l],res.text[:100])
            if name=="sample":
                info=res.text[:480]
            return name,info,len(res.content),res.headers.get("content-type")
        except Exception as e:return name,type(e).__name__
    links={"CA":GRAIN+"csv/exports.csv","GD":"https://www.gdacs.org/xml/rss.xml","ASAP":JRC+"download.php",
           "Previous":"https://mars.jrc.ec.europa.eu/asap/download.php",
           "ASI":ASIS+"asis/index_1.jsp?lang=en","ASIg":ASIS+"asis/index_1.jsp?lang=en",
           "C":ASIS+"asis/data/nrt/ASI/ot2634h_aC1_s1_g2.png",
           "c":ASIS+"asis/data/nrt/ASI/ot2634h_ac1_s1_g2.png",
           "sample":ASI_IMG+"/getSamples?geometry=-80.25%2C43.55&geometryType=esriGeometryPoint&sampleCount=1&outFields=Name&f=json"}
    with ThreadPoolExecutor(max_workers=5) as pool:
        for result in pool.map(quick,links.items()):
            print("Source check",repr(result)[:750],flush=True)
