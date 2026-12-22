"""Standard-driven projects: a project is bound to one standard edition and carries a step-by-step path."""
from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.core import Ctx, approver, reader, writer
from app.auth.models import utcnow
from app.db import get_session
from app.enpi.models import EnergyBaseline, EnergyBoundary, EnpiDefinition
from app.projects.models import OrgProject, ProjectStep
from app.standards import catalog, paths

router = APIRouter(tags=["projects"])
STATUSES = {"todo", "doing", "done", "blocked", "not_applicable"}
CLOSED = {"done", "not_applicable"}


class NewProject(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    standard: str
    goal: str = Field(pattern="^(implementation|certification)$")
    target_date: date | None = None


class StepPatch(BaseModel):
    status: str | None = None
    note: str | None = Field(default=None, max_length=2000)


@router.get("/v1/standards")
def list_standards(_: int = Depends(reader)):
    return catalog.CATALOG


@router.get("/v1/standards/{slug}")
def standard_detail(slug: str, _: int = Depends(reader)):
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
            "baseline_approved": exists(EnergyBaseline, EnergyBaseline.status == "approved")}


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
                   template_version=path["version"], goal=body.goal, target_date=body.target_date,
                   created_by=ctx.user.username)
    db.add(p)
    db.flush()
    db.add_all(ProjectStep(tenant_id=tenant_id, project_id=p.id, **{k: v for k, v in s.items() if k != "only_goal"})
               for s in path["steps"] if s["only_goal"] in (None, body.goal))
    db.commit()
    return {"id": p.id}


@router.get("/v1/projects")
def list_projects(tenant_id: int = Depends(reader), db: Session = Depends(get_session)):
    rows = db.scalars(select(OrgProject).where(OrgProject.tenant_id == tenant_id).order_by(OrgProject.id.desc())).all()
    return [dict(id=p.id, name=p.name, standard=p.standard, edition=p.edition, goal=p.goal, target_date=p.target_date,
                 progress=_progress(_steps(db, p.id))) for p in rows]


@router.get("/v1/projects/{project_id}")
def get_project(project_id: int, tenant_id: int = Depends(reader), db: Session = Depends(get_session)):
    p = _own(db, project_id, tenant_id)
    steps, sig = _steps(db, p.id), _signals(db, tenant_id)
    refs = {s.ref_standard for s in steps if s.ref_standard}
    linked = {}  # standard -> oldest project of this tenant that carries its detailed path
    for q in db.scalars(select(OrgProject).where(OrgProject.tenant_id == tenant_id, OrgProject.standard.in_(refs))
                        .order_by(OrgProject.id.desc())):
        linked[q.standard] = q.id
    return dict(id=p.id, name=p.name, standard=p.standard, edition=p.edition, goal=p.goal, target_date=p.target_date,
                template_version=p.template_version, created_by=p.created_by, progress=_progress(steps),
                steps=[dict(code=s.code, phase=s.phase, phase_title=s.phase_title, clause=s.clause, title=s.title,
                            summary=s.summary, depends_on=s.depends_on, route=s.route, ref_standard=s.ref_standard,
                            ref_project_id=linked.get(s.ref_standard), status=s.status, note=s.note,
                            updated_by=s.updated_by, suggested_done=bool(s.check and sig.get(s.check) and s.status not in CLOSED))
                       for s in steps])


@router.patch("/v1/projects/{project_id}/steps/{code}")
def update_step(project_id: int, code: str, body: StepPatch, ctx: Ctx = Depends(writer),
                db: Session = Depends(get_session)):
    p = _own(db, project_id, ctx.session.tenant_id)
    steps = {s.code: s for s in _steps(db, p.id)}
    step = steps.get(code)
    if step is None:
        raise HTTPException(404, "not found")
    if body.status is not None:
        if body.status not in STATUSES:
            raise HTTPException(422, f"status must be one of {sorted(STATUSES)}")
        if body.status == "done":
            unmet = [d for d in step.depends_on if steps[d].status not in CLOSED]
            if unmet:
                raise HTTPException(409, {"message": "prerequisite steps are not finished", "unmet": unmet})
        step.status = body.status
    if body.note is not None:
        step.note = body.note
    step.updated_by, step.updated_at = ctx.user.username, utcnow()
    db.commit()
    return {"code": step.code, "status": step.status}
