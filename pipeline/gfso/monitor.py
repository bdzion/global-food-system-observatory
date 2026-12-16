"""Bounded provider checks for public agricultural indicators."""
import re
from concurrent.futures import ThreadPoolExecutor
import httpx
from . import core
from .connectors import faostat

GRAIN="https://www.grainscanada.gc.ca/en/grain-research/statistics/exports-grain-licensed-facilities/"
BIS="https://stats.bis.org/api/v1/data/WS_XRU/M...A"
PORT="https://services9.arcgis.com/weJ1QsnbMYJlCHdG/arcgis/rest/services/Daily_Chokepoints_Data/FeatureServer/0/query"
JRC="https://agricultural-production-hotspots.ec.europa.eu/"
ASIS="https://eo.apps.fao.org/"
IPC="https://data.humdata.org/api/3/action/package_show?id=global-acute-food-insecurity-country-data"
FEWS="https://fdw.fews.net/api/marketpricefacts.csv"
WTO="https://qr.wto.org/en/"
CHECKS={
    "Canada":GRAIN+"csv/exports.csv",
    "BIS":BIS+"?format=csv&startPeriod=2025-01",
    "IMF":PORT+"?where=1%3D1&outFields=date,portname,n_dry_bulk,portid&orderByFields=date%20DESC&resultRecordCount=3&f=json",
    "JRC":JRC+"download.php",
    "OWS":JRC+"public/ows?service=WFS&request=GetCapabilities&version=2.0.0",
    "FAO":ASIS+"access.jsp",
    "FAO-map":ASIS+"asis/index_1.jsp?lang=en",
    "IPC":IPC,
    "FEWS":FEWS+"?country_code=KE&start_date=2026-01-01&limit=5",
    "WTO":WTO+"notifications",
    "FAOSTAT":faostat.CATALOGUE,
    "FPI":"https://www.fao.org/media/docs/worldfoodsituationlibraries/wfs-library/food_price_indices_data.csv?download=true",
    "GDACS":"https://www.gdacs.org/xml/rss.xml",
    "FAO-Arc":"https://www.arcgis.com/sharing/rest/search?q=title%3A%22Agricultural%20Stress%20Index%22%20AND%20FAO&f=json&num=30"
}

def inspect_source(item):
    name,url=item
    try:
        r=httpx.get(url,timeout=45,follow_redirects=True)
        s=r.text
        sample=s[:620]
        if name=="IPC" and r.is_success:
            p=r.json()["result"]
            sample=[p["organization"]["name"],p["license_id"],p["license_url"],[(a["name"],a["format"],a["id"]) for a in p["resources"][:12]]]
        if name=="FAOSTAT":
            sample=[(e["DatasetCode"],e["FileLocation"]) for e in r.json()["Datasets"]["Dataset"] if "fertili" in str(e["FileLocation"]).lower()]
        if name=="FAO-Arc":
            sample=[(e["title"],e["owner"],e.get("url")) for e in r.json()["results"] if e.get("url")][:10]
        if name in ("FAO","FAO-map","WTO","JRC","OWS"):
            sample=[line.strip()[:225] for line in s.splitlines() if re.search(r"(warnings_|ows:Name|<Name>|ASI_|open_WMS|\.js[\x22\x27]|\.csv|\.zip|download\.|[Hh]ref=.*/notif|wfs_|dataset_id=ASI|arcgis|geoserver)",line,re.I)][:36]
        return name,r.status_code,len(r.content),str(sample)[:4300]
    except Exception as e:
        return name,type(e).__name__

def smoke():
    with ThreadPoolExecutor(max_workers=4) as pool:
        for result in pool.map(inspect_source,CHECKS.items()):
            print("Source check",repr(result),flush=True)
