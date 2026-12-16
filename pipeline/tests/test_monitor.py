from datetime import date,timedelta
import pytest
from gfso import monitor as m, core, release_quality

def test_windows_require_all_days(monkeypatch):
    monkeypatch.setattr(m,"now",lambda:date(2026,2,28))
    rows=[{"attributes":{"date":str(m.now()-timedelta(days=i)),"portname":"Example",
                        "n_dry_bulk":i}} for i in range(1,29)]
    port=m.ports(rows)[0]
    assert port["value"]==105 and port["previous"]==301
    assert m.ports(rows[:-1])==[]
    assert m.ports(rows[:10]+rows[11:])==[]

def test_canadian_source_encoding_and_scale(monkeypatch):
    monkeypatch.setattr(m,"now",lambda:date(2026,3,20))
    monkeypatch.setattr(m.extract,"country_table",lambda:{})
    csv="Year,Month,Grain,Grade,Ktonnes,Destination\n2026,February,Wheat,Québec,2.01,South Korea\n2026,February,Durum,2,1.02,South Korea\n2026,March,Wheat,1,500,South Korea"
    monkeypatch.setattr(core,"fetch",lambda *a,**k:csv.encode("cp1252"))
    assert m.canada()[0]["series"]=={"2026-02":3030}

def test_ipc_separates_validity_and_denominator(monkeypatch):
    monkeypatch.setattr(m,"now",lambda:date(2026,3,20))
    base={"Country":"BGD","From":"2026-02-01","To":"2026-03-31","Date of analysis":"Feb 2026"}
    rows=[dict(base,**{"Validity period":stage,"Phase":ph,"Number":value})
          for stage in ("current","first projection") for ph,value in [("all","200"),("3+","25")]]
    assert [i["value"] for i in m.classification(rows)]==[25,25]
    rows[0]["Number"]="5"
    assert [i["label"] for i in m.classification(rows)]==["first projection"]

def test_reference_rate_rejects_conflicting_points(monkeypatch):
    monkeypatch.setattr(m,"now",lambda:date(2026,3,1))
    r=dict(FREQ="M",COLLECTION="A",UNIT_MULT="0",OBS_STATUS="A",REF_AREA="CA",CURRENCY="CAD")
    rows=[dict(r,TIME_PERIOD=k,OBS_VALUE=v) for k,v in [("2026-01",1.4),("2026-02",1.42),("2026-03",1.5)]]
    assert m.exchange(rows)[0]["period"]=="2026-02"
    with pytest.raises(ValueError):m.exchange(rows+[dict(rows[0],OBS_VALUE=3)])

def test_failed_provider_preserves_dates_and_respects_rights():
    k="grain"
    def broken():raise ValueError
    def revoked():raise PermissionError
    prior=m.source(k,(lambda:[dict(period="2026-02")],*m.SOURCES[k][1:]),{})
    prior["retrieved"]=core.iso(core.utc_now()-timedelta(days=2))
    saved=m.source(k,(broken,*m.SOURCES[k][1:]),{k:prior})
    assert saved["status"]=="retained" and saved["retrieved"]==prior["retrieved"]
    assert not m.source(k,(revoked,*m.SOURCES[k][1:]),{k:prior})["rows"]
    assert release_quality.checks({"monitor":{"sources":{}}})

def test_dekad_and_policy():
    assert m.dekad(2024,6)==date(2024,2,29)
    assert m.dekad(2025,36)==date(2025,12,31)
    sample='<table><tr><td><a href="/en/qrs/22">22</a></td><td>Example</td><td>Wheat quota</td><td>22/10/2026</td><td></td></tr></table>'
    assert m.notices(sample)[0]["period"]=="2026-10-22"
    assert not m.notices(sample.replace("Wheat","Equipment"))

def test_published_evaluation_must_match_its_months():
    from gfso.validation import score
    origin=dict(month="2026M01",end="2026M04",flag=True,prior_flag=False,
                change=10,outcome=True,value=100,later=110)
    quiet=score([(False,True)])
    row=dict(id="wheat",origins=[origin],screen=score([(True,True)]),persistence=quiet,no_alert=quiet)
    release={"scientific-validation":{"rows":[row]}}
    assert not release_quality.checks(release)
    origin["end"]="2026M05"
    assert release_quality.checks(release)
    origin["end"]="2026M04"
    origin["flag"]=False
    assert release_quality.checks(release)
