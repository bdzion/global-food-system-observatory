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
import csv,io
from collections import Counter
from . import api_evidence
ASI_IMG="https://asis-esri.fao.org/image/rest/services/ASI_D/ImageServer"
CHECKS={
 "RFM":faostat.CATALOGUE, "Canada":GRAIN+"csv/exports.csv",
 "FEWS":FEWS+"?country_code=KE&country_code=SO&start_date=2026-07-01",
 "IPC":IPC,"ASIS":ASI_IMG+"/query?where=1%3D1&outFields=*&returnGeometry=false&orderByFields=OBJECTID%20DESC&resultRecordCount=3&f=json",
 "FAO-map":ASIS+"asis/index_1.jsp?lang=en",
 "WTO":WTO+"qrs","WO":WTO+"notifications","JRC":JRC+"download.php",
 "WFS":JRC+"public/ows?service=WFS&request=GetFeature&typeNames=asap:warning_crop&outputFormat=application/json&count=1",
 "IMF":PORT+"?where=1%3D1&outFields=date,portname,n_dry_bulk,portid&orderByFields=date%20DESC&resultRecordCount=3&f=json",
 "IPCS":"https://data.humdata.org/api/3/action/package_search?q=title%3A%22Acute%20Food%20Insecurity%22&rows=6",
 "ASISM":ASI_IMG+"?f=json",
 "GDACS":"https://www.gdacs.org/xml/rss.xml",
 "RW":"https://reliefweb.int/updates/rss.xml?search=theme.name%3A%22Food+and+Nutrition%22",
 "RELIEF":"https://reliefweb.int/updates/rss.xml",
 "JRC-info":"https://data.jrc.ec.europa.eu/api/1.0/datasets/jrc-10112-10001",
 "FAS":"https://www.fas.usda.gov/data",
}
def inspect_source(item):
    name,url=item
    try:
        if name=="RFM":
            it=faostat.rows(name)
            row=next(it)
            return name,row,list({(r.get('Element'),r.get('Item'),r.get('Unit')) for _,r in zip(range(35000),it)})[:60]
        with core.client(32) as c:r=c.get(url)
        s=r.text
        sample=s[:1350]
        if name=="IPC" and r.is_success:
            p=r.json()['result']
            sample=[(p.get('organization') or {}).get("name"),p.get("license_id"),p.get("license_url"),p.get("metadata_modified"),[(a.get("name"),a.get("format"),a.get("id"),a.get("url")) for a in p.get("resources",[])[:9]]]
            for a in p.get("resources",[])[:3]:
                if a.get("format","").lower()=="csv" and a["url"].startswith("https://data.humdata.org/"):
                    with httpx.stream("GET",a["url"],follow_redirects=True,timeout=30) as v: sample.append(next(v.iter_bytes())[:980])
        if name=="IPCS" and r.is_success:
            sample=[(d["name"],d.get("license_id")) for d in r.json()["result"]["results"]]
        if name in ("Canada","FEWS"):
            lines=list(csv.DictReader(io.StringIO(s)))
            if name=="FEWS":
                sample=[Counter(x["source_organization"] for x in lines).most_common(9),Counter(x["product"] for x in lines).most_common(20),[{k:v for k,v in x.items() if k in ("period_date","value","unit","country_code","market","product","source_organization","collection_status","status","price_type","currency","cpcv2")} for x in lines if "FEWS" in x["source_organization"]][:2]]
            else:sample=[set(x["Grain"] for x in lines),lines[-1],sorted(set(x["Destination"] for x in lines if x["Year"]=="2026"))]
        if name in ("WTO","WO"):
            sample=[line.strip()[:290] for line in s.splitlines() if re.search(r'browse|href=.*(qrs|notifications)|ajax|action=|\.xlsx|[Dd]ownload|[A-Za-z]+\s*:\s*https:|livewire|api/|[Dd]atatable|fetch\(|<script src=',line)][:30]
        if name=="FAO-map":
            sample=[line.strip()[:240] for line in s.splitlines() if re.search(r'nrt_dekad|data/nrt/ASI/ot|<option.*2026.*selected',line)][:16]
        if name=="ASISM":sample=[r.json().get("timeInfo"),[f["name"] for f in r.json().get("fields",[])]]
        if name=="GDACS":sample=re.findall(r"<gdacs:[^>]+>[^<]*",s)[:21]
        return name,r.status_code,len(r.content),str(sample)[:3800]
    except Exception as e:
        return name,type(e).__name__,str(e)[:120]

def smoke():
    with ThreadPoolExecutor(max_workers=5) as pool:
        for result in pool.map(inspect_source,CHECKS.items()):
            print("Source check",repr(result),flush=True)
