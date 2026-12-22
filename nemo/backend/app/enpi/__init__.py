"""ISO 50006:2023 infrastructure: EnPI/EnB statistics, data quality, non-routine adjustments, phase plan."""
from pathlib import Path

import yaml
from pydantic import BaseModel

# Clauses of ISO 50006:2023 that carry guidance to implement (1 Scope and 2 References excluded).
ISO_50006_CLAUSES = ["3", "4", "5.1", "5.2", "5.3", "5.4", "5.5", "5.6", "6", "7", "8", "9", "10"]


class Phase(BaseModel):
    id: str
    name_fa: str
    weeks: list[int]
    clauses: list[str]
    platform: list[str]
    evidence: list[str]
    exit_gate: list[str]
    economic_hook: str


class Plan(BaseModel):
    version: str
    standard: str
    phases: list[Phase]


def load_plan() -> Plan:
    return Plan(**yaml.safe_load((Path(__file__).parent / "phases.yaml").read_text(encoding="utf-8")))
