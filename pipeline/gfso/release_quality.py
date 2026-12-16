"""Additive release-level consistency gates for new evidence payloads."""
import math

def finite(x):
    return isinstance(x,(int,float)) and not isinstance(x,bool) and math.isfinite(x)

def checks(release):
    errors=[]
    s=release.get("spatial-evidence",{})
    if s.get("status")=="available":
        lat=s.get("latitude",[]);lon=s.get("longitude",[])
        if len(lat)!=72 or len(lon)!=144:errors.append("Invalid global spatial dimensions")
        for key in ("anomaly_mm","anomaly_pct"):
            grid=s.get(key,[])
            if len(grid)!=len(lat) or any(len(r)!=len(lon) for r in grid):errors.append("Invalid grid shape: "+key)
            if any(x is not None and not finite(x) for r in grid for x in r):errors.append("Non-finite grid: "+key)
        if s.get("valid_cells")!=sum(finite(x) for r in s.get("anomaly_mm",[]) for x in r):errors.append("Spatial valid-cell count mismatch")
        for iso,c in s.get("countries",{}).items():
            if c["cells"]<3 or c["valid_cells"]>c["cells"] or not .8<=c["coverage"]<=1:errors.append("Invalid country spatial coverage: "+iso)
            if not all(finite(c[k]) for k in ("total_mm","normal_mm","anomaly_mm")) or abs(c["total_mm"]-c["normal_mm"]-c["anomaly_mm"])>.21:errors.append("Invalid country precipitation arithmetic: "+iso)
    v=release.get("scientific-validation",{})
    for r in v.get("rows",[]):
        if "origins" in r:
            from .validation import score
            origins=r["origins"]
            months=[o["month"] for o in origins]
            if len(months)!=len(set(months)) or months!=sorted(months):
                errors.append("Duplicate or unordered evaluation months: "+r["id"])
            def month_id(label):return int(label[:4])*12+int(label[5:])
            for o in origins:
                if (month_id(o["end"])-month_id(o["month"])!=3 or not finite(o["value"])
                        or o["value"]<=0 or not finite(o["later"]) or o["later"]<=0):
                    errors.append("Invalid evaluation window: "+r["id"])
                    break
                pct=(o["later"]/o["value"]-1)*100
                if abs(pct-o["change"])>.000051 or o["outcome"]!=(pct>=10-1e-9):
                    errors.append("Incorrect three-month outcome: "+r["id"])
                    break
            for method,flag in (("screen","flag"),("persistence","prior_flag"),("no_alert",None)):
                if score([(bool(flag and o[flag]),o["outcome"]) for o in origins])!=r[method]:
                    errors.append("Evaluation count disagrees with individual months: "+r["id"])
        for method in ("screen","persistence","no_alert"):
            a=r[method];counts=[a[k] for k in ("tp","fp","fn","tn")]
            if any(not isinstance(n,int) or n<0 for n in counts) or sum(counts)!=a["n"] or a["n"]!=r["screen"]["n"]:errors.append("Invalid evaluation counts: "+r["id"])
            for k,num,den in (("precision",a["tp"],a["tp"]+a["fp"]),("recall",a["tp"],a["tp"]+a["fn"]),("false_positive_rate",a["fp"],a["fp"]+a["tn"])):
                x=a[k]
                if (den==0 and x is not None) or (den>0 and (not finite(x) or abs(x-num/den)>.0001)):errors.append("Invalid evaluation metric: "+r["id"]+" "+k)
    for c in release.get("api-evidence",{}).get("domestic",{}).get("countries",[]):
        for r in c.get("series",[]):
            points=r["points"];periods=[p["period"] for p in points]
            if periods!=sorted(set(periods)) or len(points)<3 or not r["currency"] or not r["unit"] or any(not finite(p["value"]) or p["value"]<=0 for p in points):errors.append("Invalid retail series: "+c["iso3"])
    a=release.get("authenticated-evidence",{})
    for key in ("usda","hapi"):
        d=a.get(key,{})
        if d.get("status")!="available" and d.get("records"):errors.append("Unapproved authenticated records: "+key)
    if "monitor" in release:
        from .monitor import SOURCES
        feeds=release["monitor"]["sources"]
        if set(feeds)!=set(SOURCES):errors.append("Missing provider status")
        for key,f in feeds.items():
            rows=f["rows"]
            if (f.get("status") in {"available","retained"})!=bool(rows) or not f.get("terms") or not f.get("credit"):
                errors.append("Invalid evidence status or attribution: "+key)
            if rows and (not f.get("retrieved") or f["latest"]!=max(r["period"] for r in rows)):
                errors.append("Evidence dates inconsistent: "+key)
            for r in rows:
                if key=="ipc" and not (0<=r["value"]<=r["assessed"] and r["assessed"]>0 and r["start"]<=r["end"]):
                    errors.append("Invalid IPC coverage")
                if key in {"grain","ports","fews","rates"}:
                    series=r["series"]
                    if (not series or max(series)!=r["period"] or
                            any(not finite(v) or v<0 or (key!="ports" and not v) for v in series.values())):
                        errors.append("Invalid series: "+key)
                    if key=="ports":
                        from datetime import date
                        days=sorted(series)
                        if (len(days)!=28 or (date.fromisoformat(days[-1])-date.fromisoformat(days[0])).days!=27
                            or sum(series[d] for d in days[:14])!=r["previous"] or sum(series[d] for d in days[14:])!=r["value"]):
                            errors.append("PortWatch window mismatch")
                if key=="fertilizer":
                    shares=[x["share"] for x in r["suppliers"]]
                    if not shares or min(shares)<0 or sum(shares)>100.03 or r["partners"]<len(shares) or r["value"]<=0:
                        errors.append("Invalid nutrient shares")
                if key=="asis" and "image" in r and not r["image"].startswith("https://eo.apps.fao.org/asis/data/nrt/ASI/"):
                    errors.append("Unrecognised map source")
                if key=="policy" and not r["url"].startswith("https://qr.wto.org/en/qrs/"):
                    errors.append("Unrecognised notification link")
    return errors
