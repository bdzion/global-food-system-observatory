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

def diagnostics(key):
    try:
        if key=="IPC":
            p=get(IPC)["result"]
            org=p.get("organization") or {}
            print("Source check",repr((key,org.get("name"),p.get("license_id"),p.get("license_title"),p.get("metadata_modified"),[(r.get("name"),r.get("id"),r.get("format")) for r in p.get("resources",[])][:8])),flush=True)
            for r in p["resources"][:3]:
                if r["url"].startswith("https://data.humdata.org") and r["format"].upper() in ("CSV","XLSX"):
                    import httpx
                    with httpx.stream("GET",r["url"],follow_redirects=True,timeout=35) as v:
                        if r["format"].upper()=="CSV":return key,next(v.iter_bytes())[:1050]
                        import openpyxl
                        book=openpyxl.load_workbook(io.BytesIO(v.read()),read_only=True)
                        return key,book.sheetnames,[list(next(sheet.values))[:34] for sheet in book.worksheets[:2]]
        if key=="IPCK":
            p=get(IPC.split("?")[0],{"id":"kenya-acute-food-insecurity-classification"})["result"]
            org=p.get("organization") or {}
            res=[(r.get("name"),r.get("id"),r.get("format"),r.get("url")) for r in p.get("resources",[])][:10]
            print("Source check",repr((key,org.get("name"),p.get("license_id"),res))[:1850],flush=True)
            for r in p["resources"]:
                if r["url"].startswith("https://data.humdata.org") and r["format"].upper()=="CSV":
                    import httpx
                    with httpx.stream("GET",r["url"],follow_redirects=True,timeout=30) as v:
                        return key,next(v.iter_bytes())[:940]
        if key=="Canada":
            rows=list(csv_rows(raw(GRAIN+"csv/exports.csv")))
            return key,set(r["Grain"] for r in rows),rows[-1],sorted(set(r["Destination"] for r in rows if r["Year"]=="2026"))
        if key=="WTO":
            doc=BeautifulSoup(raw(WTO+"qrs"),"html.parser")
            return key,[[c.get_text(" ",strip=True)[:90] for c in r.select("td,th")][:10] for r in doc.select("tr")[:6]]
        if key=="ASIS":
            rows=get(ASI_IMG+"/query",{"where":"Year >= 2025","outFields":"Name,Year,Year_Dekad,Season,Land_Type,Dekad,OBJECTID","returnGeometry":"false","f":"json"})
            return key,rows.keys(),[r["attributes"] for r in rows["features"][-4:]]
        if key=="map":
            d=BeautifulSoup(raw(ASIS+"asis/index_1.jsp?lang=en"),"html.parser")
            return key,[(n.get("id"),n.get("src")) for n in d.select("img") if "ASI/ot" in n.get("src","")][:5],[(i.get("id"),[(o.get("value"),o.get_text(strip=True)) for o in i.select("option[selected]")][:2]) for i in d.select("select")[:5]]
        if key=="JRC":
            s=raw(JRC+"public/ows",{"service":"WFS","request":"GetCapabilities"}).decode()
            return key,re.findall(r"<Name>([^<]+)</Name>",s)[:20]
        if key=="JRC2":
            s=raw(JRC+"download.php").decode()
            return key,[l[:330] for l in s.splitlines() if "warnings_ts" in l or "wfs_warning" in l]
        if key=="JRC3":
            s=raw("https://data.jrc.ec.europa.eu/api/1.0/datasets/jrc-10112-10001").decode()
            return key,s[:600]
        if key=="GDACS":
            s=raw("https://www.gdacs.org/xml/rss.xml").decode()
            return key,re.findall(r"<gdacs:[^>]+>[^<]*",s)[:22]
        if key=="FX":
            d=fx()
            return key,len(d),[r for r in d if r["iso"]=="BGD"][:1]
        if key=="IMF":
            d=portwatch()
            return key,len(d),[(r["label"],r["value"]) for r in d][:15]
    except Exception as e:
        return key,type(e).__name__,str(e)[:95]

def smoke():
    with ThreadPoolExecutor(max_workers=6) as ex:
        for result in ex.map(diagnostics,["IPC","IPCK","Canada","WTO","ASIS","map","JRC","JRC2","JRC3","GDACS","FX","IMF"]):
            print("Source check",repr(result)[:1860],flush=True)
