"""Standard-driven projects: a project is bound to one standard edition and carries a step-by-step path."""
from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.core import Ctx, approver, reader, writer
from app.auth.policy import sod_enabled
from app.auth.models import utcnow
from app.db import get_session
from app.enpi.models import (DataQualityResult, EnergyBaseline, EnergyBoundary, EnpiDefinition, EnergyFlow, EnpiUserNeed,
                             VariableDefinition)
from app.projects.models import OrgProject, ProjectEvidence, ProjectStep
from app.standards import catalog, paths

router = APIRouter(tags=["projects"])
STEEL_CHAIN_POSITIONS = {
    "iron_ore_mining": "استخراج سنگ‌آهن", "beneficiation": "خردایش و فرآوری سنگ‌آهن",
    "concentrate": "تولید کنسانتره", "pelletizing": "گندله‌سازی", "sintering": "آگلومراسیون",
    "coking": "کک‌سازی و کک‌متالورژی", "blast_furnace": "آهن‌سازی کوره بلند",
    "direct_reduction": "احیای مستقیم (گازمحور/زغال‌محور)", "steelmaking": "فولادسازی (واحد ترکیبی/نامشخص)", "eaf": "فولادسازی کوره قوس الکتریکی",
    "bof": "فولادسازی کنورتور اکسیژنی", "secondary_metallurgy": "متالورژی ثانویه و پالایش فولاد",
    "continuous_casting": "ریخته‌گری مداوم", "hot_strip_mill": "نورد گرم تختال و کلاف",
    "plate_mill": "نورد ورق عریض و سنگین", "bar_rod_mill": "نورد میلگرد و مفتول",
    "section_mill": "نورد مقاطع", "cold_rolling": "نورد سرد و اسیدشویی",
    "galvanizing": "گالوانیزه", "color_coating": "رنگی و پوشش‌دهی ورق",
    "pipe_tube": "لوله و پروفیل", "wire_drawing": "کشش مفتول و محصولات سیمی",
    "finishing": "تکمیل، عملیات حرارتی و بسته‌بندی", "steel_service_center": "مرکز خدمات و برشکاری فولاد",
    "scrap_processing": "جمع‌آوری و فرآوری قراضه", "recycling": "بازیافت فولاد",
    "industrial_gases": "تولید و تأمین گازهای صنعتی", "power_plant": "نیروگاه و تولید برق",
    "lime_refractories": "آهک، نسوز و مواد کمکی", "utilities": "تأسیسات و یوتیلیتی",
    "other": "سایر فعالیت‌های زنجیره فولاد",
}
STATUSES = {"todo", "doing", "done", "blocked", "not_applicable"}
CLOSED = {"done", "not_applicable"}
WORK = {"todo", "doing", "blocked"}   # setting one of these (or editing the note) counts as working on the step


class NewProject(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    standard: str
    supply_chain_position: str | None = Field(default=None, min_length=2, max_length=48)
    goal: str = Field(pattern="^(implementation|certification)$")
    target_date: date | None = None


class NewEvidence(BaseModel):
    kind: str = Field(pattern="^(document|record|link)$")
    title: str = Field(min_length=2, max_length=160)
    reference: str = Field(min_length=3, max_length=500)


class VoidEvidence(BaseModel):
    reason: str = Field(min_length=5, max_length=1000)


class StepPatch(BaseModel):
    status: str | None = None
    note: str | None = Field(default=None, max_length=2000)


@router.get("/v1/standards")
def list_standards():
    return catalog.CATALOG


@router.get("/v1/standards/{slug}")
def standard_detail(slug: str):
    entry = catalog.get(slug)
    if entry is None:
        raise HTTPException(404, "not found")
    p = paths.path_for(slug)
    return {**entry, "path": p}


def _signals(db: Session, tenant_id: int) -> dict[str, bool]:
    """Facts the system can see. They only *suggest* a step is done; a person confirms."""
    def exists(model, *conds):
        return db.scalar(select(model.id).where(model.tenant_id == tenant_id, *conds).limit(1)) is not None
    return {"boundary_exists": exists(EnergyBoundary), "enpi_defined": exists(EnpiDefinition),
            "baseline_validated": exists(EnergyBaseline, EnergyBaseline.status.in_(["validated", "approved"])),
            "baseline_approved": exists(EnergyBaseline, EnergyBaseline.status == "approved"),
            "user_needs_defined": exists(EnpiUserNeed),
            "variables_defined": exists(VariableDefinition, VariableDefinition.kind == "relevant_variable"),
            "data_quality_recorded": exists(DataQualityResult),
            "energy_flows_defined": exists(EnergyFlow, EnergyFlow.kind == "use", EnergyFlow.retired_at.is_(None))}


def _own(db, project_id, tenant_id) -> OrgProject:
    p = db.get(OrgProject, project_id)
    if p is None or p.tenant_id != tenant_id:
        raise HTTPException(404, "not found")
    return p


def _steps(db, project_id):
    return db.scalars(select(ProjectStep).where(ProjectStep.project_id == project_id).order_by(ProjectStep.position)).all()


def _progress(steps) -> dict:
    done = sum(s.status in CLOSED for s in steps)
    return {"done": done, "total": len(steps)}


@router.post("/v1/projects", status_code=201)
def create_project(body: NewProject, ctx: Ctx = Depends(approver), db: Session = Depends(get_session)):
    if body.supply_chain_position is not None and body.supply_chain_position not in STEEL_CHAIN_POSITIONS:
        raise HTTPException(422, "unknown steel supply-chain position")
    entry = catalog.get(body.standard)
    if entry is None:
        raise HTTPException(404, "unknown standard")
    path = paths.path_for(body.standard)
    if path is None:
        raise HTTPException(422, "no implementation path is defined for this standard yet")
    if body.goal == "certification" and not entry["certifiable"]:
        raise HTTPException(422, "this standard is not certifiable; choose implementation")
    tenant_id = ctx.session.tenant_id
    p = OrgProject(tenant_id=tenant_id, name=body.name, standard=entry["slug"], edition=entry["edition"],
                   template_version=path["version"], supply_chain_position=body.supply_chain_position,
                   goal=body.goal, target_date=body.target_date,
                   created_by=ctx.user.username)
    db.add(p)
    db.flush()
    db.add_all(ProjectStep(tenant_id=tenant_id, project_id=p.id, **{k: v for k, v in s.items() if k != "only_goal"})
               for s in path["steps"] if s["only_goal"] in (None, body.goal))
    db.commit()
    return {"id": p.id}


def _live_evidence(db: Session, step: ProjectStep) -> list:
    return db.scalars(select(ProjectEvidence).where(ProjectEvidence.project_id == step.project_id, ProjectEvidence.step_code == step.code,
                                                    ProjectEvidence.voided_at.is_(None))).all()


def _open_step(db: Session, ctx: Ctx, project_id: int, code: str) -> ProjectStep:
    p = _own(db, project_id, ctx.session.tenant_id)
    step = db.scalar(select(ProjectStep).where(ProjectStep.project_id == p.id, ProjectStep.code == code))
    if step is None:
        raise HTTPException(404, "not found")
    if step.status in CLOSED:
        raise HTTPException(409, "the step is closed; reopen it before changing its evidence")
    return step


@router.post("/v1/projects/{project_id}/steps/{code}/evidence", status_code=201)
def add_evidence(project_id: int, code: str, body: NewEvidence, ctx: Ctx = Depends(writer), db: Session = Depends(get_session)):
    step = _open_step(db, ctx, project_id, code)
    if body.kind == "link" and not body.reference.startswith(("http://", "https://")):
        raise HTTPException(422, "a link must start with http:// or https://")
    ev = ProjectEvidence(tenant_id=step.tenant_id, project_id=project_id, step_code=code, added_by=ctx.user.username, **body.model_dump())
    step.worked_by = step.updated_by = ctx.user.username        # attaching evidence is work on the step
    step.updated_at = utcnow()
    db.add(ev)
    db.commit()
    return {"id": ev.id}


@router.post("/v1/projects/{project_id}/steps/{code}/evidence/{evidence_id}/void")
def void_evidence(project_id: int, code: str, evidence_id: int, body: VoidEvidence, ctx: Ctx = Depends(writer),
                  db: Session = Depends(get_session)):
    step = _open_step(db, ctx, project_id, code)
    ev = db.get(ProjectEvidence, evidence_id)
    if ev is None or ev.project_id != project_id or ev.step_code != code or ev.tenant_id != step.tenant_id:
        raise HTTPException(404, "not found")
    if ev.voided_at is not None:
        raise HTTPException(409, "already voided")
    ev.voided_by, ev.voided_at, ev.void_reason = ctx.user.username, utcnow(), body.reason
    step.worked_by = step.updated_by = ctx.user.username
    step.updated_at = utcnow()
    db.commit()
    return {"id": ev.id, "voided": True}


@router.get("/v1/projects")
def list_projects(tenant_id: int = Depends(reader), db: Session = Depends(get_session)):
    rows = db.scalars(select(OrgProject).where(OrgProject.tenant_id == tenant_id).order_by(OrgProject.id.desc())).all()
    return [dict(id=p.id, name=p.name, standard=p.standard, edition=p.edition, supply_chain_position=p.supply_chain_position, goal=p.goal, target_date=p.target_date,
                 progress=_progress(_steps(db, p.id))) for p in rows]


@router.get("/v1/projects/{project_id}")
def get_project(project_id: int, tenant_id: int = Depends(reader), db: Session = Depends(get_session)):
    p = _own(db, project_id, tenant_id)
    steps, sig = _steps(db, p.id), _signals(db, tenant_id)
    evid: dict[str, list] = {}
    for ev in db.scalars(select(ProjectEvidence).where(ProjectEvidence.project_id == p.id).order_by(ProjectEvidence.id)):
        evid.setdefault(ev.step_code, []).append(dict(id=ev.id, kind=ev.kind, title=ev.title, reference=ev.reference,
                                                       added_by=ev.added_by, added_at=ev.added_at.isoformat(),
                                                       voided=ev.voided_at is not None, void_reason=ev.void_reason))
    refs = {s.ref_standard for s in steps if s.ref_standard}
    linked = {}  # standard -> oldest project of this tenant that carries its detailed path
    for q in db.scalars(select(OrgProject).where(OrgProject.tenant_id == tenant_id, OrgProject.standard.in_(refs))
                        .order_by(OrgProject.id.desc())):
        linked[q.standard] = q.id
    return dict(id=p.id, name=p.name, standard=p.standard, edition=p.edition, supply_chain_position=p.supply_chain_position, goal=p.goal, target_date=p.target_date,
                template_version=p.template_version, created_by=p.created_by, progress=_progress(steps),
                steps=[dict(code=s.code, phase=s.phase, phase_title=s.phase_title, clause=s.clause, title=s.title,
                            summary=s.summary, depends_on=s.depends_on, route=s.route, ref_standard=s.ref_standard,
                            ref_project_id=linked.get(s.ref_standard), evidence=evid.get(s.code, []), status=s.status, note=s.note,
                            updated_by=s.updated_by, worked_by=s.worked_by, suggested_done=bool(s.check and sig.get(s.check) and s.status not in CLOSED))
                       for s in steps])


@router.patch("/v1/projects/{project_id}/steps/{code}")
def update_step(project_id: int, code: str, body: StepPatch, ctx: Ctx = Depends(writer),
                db: Session = Depends(get_session)):
    p = _own(db, project_id, ctx.session.tenant_id)
    steps = {s.code: s for s in _steps(db, p.id)}
    step = steps.get(code)
    if step is None:
        raise HTTPException(404, "not found")
    actor = ctx.user.username
    system_evidence = None
    if body.status is not None and body.status not in STATUSES:
        raise HTTPException(422, f"status must be one of {sorted(STATUSES)}")
    note_changed = body.note is not None and body.note != (step.note or "")
    works = note_changed or (body.status in WORK and body.status != step.status)
    if body.status in CLOSED and body.status != step.status:
        # Closing a step is a claim of compliance: whoever worked on it (including in this very request) cannot close it.
        worked_by = actor if works else step.worked_by
        if worked_by == actor and sod_enabled(db, ctx.session.tenant_id):
            raise HTTPException(403, "separation_of_duties")
        unmet = [d for d in step.depends_on if steps[d].status not in CLOSED] if body.status == "done" else []
        if unmet:
            raise HTTPException(409, {"message": "prerequisite steps are not finished", "unmet": unmet})
        if body.status == "not_applicable":
            if len(((body.note if body.note is not None else step.note) or "").strip()) < 10:
                raise HTTPException(422, "justification_required")      # an exclusion must say why
        elif not _live_evidence(db, step):
            if not (step.check and _signals(db, ctx.session.tenant_id).get(step.check)):
                raise HTTPException(422, "evidence_required")
            system_evidence = step.check                               # the system itself sees the fact
    if body.status is not None:
        step.status = body.status
    if body.note is not None:
        step.note = body.note
    if works:
        step.worked_by = actor
    if system_evidence:
        db.add(ProjectEvidence(tenant_id=step.tenant_id, project_id=p.id, step_code=step.code, kind="system",
                               title="سامانه این وضعیت را مشاهده کرد", reference=system_evidence, added_by=actor))
    step.updated_by, step.updated_at = ctx.user.username, utcnow()
    db.commit()
    return {"code": step.code, "status": step.status}
