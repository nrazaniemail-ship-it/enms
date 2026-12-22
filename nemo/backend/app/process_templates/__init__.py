"""Process templates: plant structure as configuration, never hard-coded per plant."""
from pathlib import Path

import yaml
from pydantic import BaseModel

DIR = Path(__file__).parent


class Template(BaseModel):
    id: str
    version: str
    status: str
    name: str
    carriers: list[dict]
    units: list[dict]
    seus: list[dict]
    drivers: list[dict]
    enpis: list[dict]
    boundary: dict | None = None


def load_template(template_id: str) -> Template:
    t = Template(**yaml.safe_load((DIR / f"{template_id}.yaml").read_text(encoding="utf-8")))
    carriers = {c["code"] for c in t.carriers}
    units = {u["code"] for u in t.units}
    drivers = {d["code"] for d in t.drivers}
    for u in t.units:
        assert set(u["carriers"]) <= carriers, f"unit {u['code']}: unknown carrier"
    for s in t.seus:
        assert s["unit"] in units and s["carrier"] in carriers, f"SEU {s['code']}: bad reference"
    for e in t.enpis:
        assert e["carrier"] in carriers, f"EnPI {e['code']}: unknown carrier"
        for d in e.get("drivers", []):
            assert d in drivers, f"EnPI {e['code']}: unknown driver {d}"
    return t
