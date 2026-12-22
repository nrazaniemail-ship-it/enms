import hashlib
import logging
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query, Response, UploadFile
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth.core import reader, tenant
from app.config import get_settings
from app.db import get_session
from app.models import (Bill, BillDocument, BillLine, BillRecommendation, BillValidationResult,
                        UtilityAccount)
from app.schemas import BillIn, BillOut
from app.services import recommendations as reco
from app.services import validation as val

log = logging.getLogger("bills")
router = APIRouter(prefix="/v1/bills", tags=["bills"])


@router.post("/documents")
async def upload_document(file: UploadFile, tenant_id: int = Depends(tenant),
                          db: Session = Depends(get_session)):
    """Idempotent upload: same file bytes for the same tenant return the existing record."""
    limit = get_settings().max_upload_mb * 1024 * 1024
    data = await file.read(limit + 1)
    if len(data) > limit:
        raise HTTPException(413, "file too large")
    sha = hashlib.sha256(data).hexdigest()
    existing = db.scalar(select(BillDocument).where(BillDocument.tenant_id == tenant_id,
                                                    BillDocument.file_sha256 == sha))
    if existing:
        return {"id": existing.id, "status": existing.status, "duplicate": True}
    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in {".pdf", ".png", ".jpg", ".jpeg"}:
        raise HTTPException(415, "Only PDF, PNG or JPG bills are accepted")
    folder = Path(get_settings().storage_dir) / str(tenant_id)
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / f"{sha}{suffix}"
    path.write_bytes(data)
    source = "pdf_scan" if suffix == ".pdf" else "photo"  # refined when text-layer detection exists
    doc = BillDocument(tenant_id=tenant_id, file_sha256=sha, storage_uri=str(path), source_type=source)
    db.add(doc)
    db.commit()
    log.info("bill document stored", extra={"ctx": {"doc_id": doc.id, "tenant_id": tenant_id}})
    return {"id": doc.id, "status": doc.status, "duplicate": False}


@router.post("", response_model=BillOut, status_code=201)
def create_bill(body: BillIn, tenant_id: int = Depends(tenant), db: Session = Depends(get_session)):
    """Register a structured bill (manual entry now, OCR output later), validate, recommend."""
    if body.period_end < body.period_start:
        raise HTTPException(422, "period_end before period_start")
    if body.document_id is not None:
        doc = db.get(BillDocument, body.document_id)
        if doc is None or doc.tenant_id != tenant_id:
            raise HTTPException(404, "document not found")
    acct = db.scalar(select(UtilityAccount).where(
        UtilityAccount.tenant_id == tenant_id, UtilityAccount.carrier == body.carrier,
        UtilityAccount.subscriber_id == body.subscriber_id))
    if acct is None:
        acct = UtilityAccount(tenant_id=tenant_id, carrier=body.carrier, subscriber_id=body.subscriber_id,
                              issuer=body.issuer, tariff_group=body.tariff_group,
                              contract_demand_kw=body.contract_demand_kw)
        db.add(acct)
        db.flush()
    bill = Bill(tenant_id=tenant_id, document_id=body.document_id, account_id=acct.id,
                period_start=body.period_start, period_end=body.period_end,
                period_start_jalali=body.period_start_jalali, period_end_jalali=body.period_end_jalali,
                reading_type=body.reading_type, consumption_qty=body.consumption_qty,
                consumption_unit=body.consumption_unit, total_irr=body.total_irr,
                arrears_irr=body.arrears_irr, pipeline_version=get_settings().pipeline_version)
    bill.lines = [BillLine(tenant_id=tenant_id, **l.model_dump()) for l in body.lines]
    lines = [val.LineData(**l.model_dump(exclude={"unit"})) for l in body.lines]
    results = val.validate_bill(lines, body.total_irr, body.arrears_irr, body.consumption_qty,
                                bill.billing_days, body.meter_rollover)
    bill.validations = [BillValidationResult(tenant_id=tenant_id, rule_code=r.rule_code, passed=r.passed,
                                             expected=r.expected, actual=r.actual, tolerance=r.tolerance,
                                             severity=r.severity) for r in results]
    blocked = val.has_blocking_failure(results)
    bill.status = "needs_review" if blocked else "approved"
    # Recommendations only from trusted (non-blocked) electricity bills.
    if not blocked and body.carrier == "electricity":
        recs = reco.electricity_recommendations(lines, bill.billing_days, body.reading_type,
                                                acct.contract_demand_kw or body.contract_demand_kw,
                                                body.max_demand_kw, total_kwh=body.consumption_qty)
        bill.recommendations = [BillRecommendation(tenant_id=tenant_id, rule_code=r.rule_code, title=r.title,
                                                   rationale=r.rationale, est_saving_irr_month=r.est_saving_irr_month,
                                                   confidence=r.confidence, assumptions=r.assumptions)
                                for r in recs]
    db.add(bill)
    db.commit()
    log.info("bill registered", extra={"ctx": {"bill_id": bill.id, "status": bill.status}})
    return _out(bill)


@router.get("")
def list_bills(response: Response, offset: int = Query(0, ge=0), limit: int = Query(20, ge=1, le=100),
               tenant_id: int = Depends(reader), db: Session = Depends(get_session)):
    """Newest period first. Subscriber ids are masked; saving is the sum of that bill's own estimates."""
    base = select(Bill).where(Bill.tenant_id == tenant_id)
    total = db.scalar(select(func.count()).select_from(base.subquery()))
    rows = db.scalars(base.order_by(Bill.period_end.desc(), Bill.id.desc()).offset(offset).limit(limit)).all()
    accounts = {a.id: a for a in db.scalars(select(UtilityAccount).where(
        UtilityAccount.id.in_({b.account_id for b in rows})))}
    response.headers["X-Total-Count"] = str(total)
    return [dict(id=b.id, carrier=accounts[b.account_id].carrier,
                 subscriber=f"••••{accounts[b.account_id].subscriber_id[-4:]}",
                 period_start=b.period_start, period_end=b.period_end, total_irr=b.total_irr,
                 status=b.status, billing_days=b.billing_days,
                 est_saving_irr_month=sum((r.est_saving_irr_month or 0 for r in b.recommendations), 0))
            for b in rows]


@router.get("/{bill_id}", response_model=BillOut)
def get_bill(bill_id: int, tenant_id: int = Depends(reader), db: Session = Depends(get_session)):
    bill = db.scalar(select(Bill).where(Bill.id == bill_id, Bill.tenant_id == tenant_id))
    if bill is None:
        raise HTTPException(404, "bill not found")
    return _out(bill)


def _out(b: Bill) -> BillOut:
    return BillOut(id=b.id, status=b.status, billing_days=b.billing_days,
                   validations=[dict(rule_code=v.rule_code, passed=v.passed, expected=v.expected,
                                     actual=v.actual, severity=v.severity) for v in b.validations],
                   recommendations=[dict(rule_code=r.rule_code, title=r.title, rationale=r.rationale,
                                         est_saving_irr_month=r.est_saving_irr_month, confidence=r.confidence,
                                         assumptions=r.assumptions) for r in b.recommendations])
