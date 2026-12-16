"""CI only. Build temporary preview payloads from public sources without publishing."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"pipeline"))
from gfso import core, monitor, validation, release_quality
from gfso.connectors import worldbank

if __name__=="__main__":
    out=Path("public/data")
    manifest=core.read_json(out/"manifest.json",{})
    evidence={"monitor":monitor.gather(out),"scientific-validation":validation.evaluate(worldbank.pink_sheet())}
    errors=release_quality.checks(evidence)
    if errors:raise ValueError(errors)
    for name,value in evidence.items():
        file=out/(name+".json")
        core.write_json(file,value)
        manifest["files"]=[f for f in manifest["files"] if f["name"]!=file.name]
        manifest["files"].append(dict(name=file.name,bytes=file.stat().st_size,sha256=core.checksum(file)))
    core.write_json(out/"manifest.json",manifest)
