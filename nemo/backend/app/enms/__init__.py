"""EnMS phased implementation plan as data: phases -> ISO 50001 clauses -> platform modules -> evidence."""
from pathlib import Path

import yaml
from pydantic import BaseModel

# Leaf clause IDs of ISO 50001:2018 (clauses 4-10) that need coverage by a phase.
ISO_50001_CLAUSES = [
    "4.1", "4.2", "4.3", "4.4", "5.1", "5.2", "5.3", "6.1", "6.2", "6.3", "6.4", "6.5", "6.6",
    "7.1", "7.2", "7.3", "7.4", "7.5", "8.1", "8.2", "8.3", "9.1.1", "9.1.2", "9.2", "9.3", "10.1", "10.2",
]


class Phase(BaseModel):
    id: str
    name_fa: str
    months: list[int]
    iso50005_level_hint: str
    clauses: list[str]
    platform: list[str]
    evidence: list[str]
    exit_gate: list[str]
    economic_hook: str
    owner_roles: list[str]


class Plan(BaseModel):
    version: str
    standard: str
    phases: list[Phase]


def load_plan() -> Plan:
    return Plan(**yaml.safe_load((Path(__file__).parent / "phases.yaml").read_text(encoding="utf-8")))
