"""Audit-readiness pack: an immutable, hash-sealed snapshot of a project's compliance record.

It reports what the system recorded. It is NOT a statement of conformity: findings are descriptive facts for the
auditor and the organisation to judge."""
import hashlib
import html
import json
from datetime import date, datetime

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import HTMLResponse, JSONResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.core import Ctx, approver, reader
from app.auth.models import utcnow
from app.auth.policy import TenantPolicyHistory, sod_enabled
from app.db import get_session
from app.enpi import events as events_mod
from app.enpi.models import EnergyBaseline, NonRoutineEventRow
from app.projects.jalali import fa_digits, jalali_str
from app.projects import signing
from app.projects.models import AuditPack, OrgProject, ProjectEvidence, ProjectStep

router = APIRouter(tags=["audit"])
CLOSED = {"done", "not_applicable"}
STATUS_FA = {"todo": "انجام نشده", "doing": "در حال انجام", "done": "انجام شد", "blocked": "متوقف", "not_applicable": "قابل اجرا نیست"}
SEV_FA = {"major": "مهم", "warning": "هشدار", "info": "اطلاع"}
KIND_FA = {"document": "سند", "record": "سابقه", "link": "لینک", "system": "سامانه"}


def digest_of(content: dict) -> str:
    return hashlib.sha256(json.dumps(content, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode()).hexdigest()


def build_content(db: Session, tenant_id: int, project: OrgProject, actor: str) -> dict:
    steps = db.scalars(select(ProjectStep).where(ProjectStep.project_id == project.id).order_by(ProjectStep.position)).all()
    evid: dict[str, list] = {}
    for ev in db.scalars(select(ProjectEvidence).where(ProjectEvidence.project_id == project.id).order_by(ProjectEvidence.id)):
        evid.setdefault(ev.step_code, []).append(dict(kind=ev.kind, title=ev.title, reference=ev.reference, added_by=ev.added_by,
                                                       added_at=ev.added_at.isoformat(), voided=ev.voided_at is not None,
                                                       void_reason=ev.void_reason))
    out_steps, findings = [], []
    for s in steps:
        ev = evid.get(s.code, [])
        closed_by = s.updated_by if s.status in CLOSED else None
        out_steps.append(dict(code=s.code, phase_title=s.phase_title, clause=s.clause, title=s.title, status=s.status, note=s.note,
                              worked_by=s.worked_by, closed_by=closed_by, evidence=ev))
    done = [s for s in out_steps if s["status"] == "done"]
    na = [s for s in out_steps if s["status"] == "not_applicable"]
    no_ev = [s["code"] for s in done if not [e for e in s["evidence"] if not e["voided"]]]
    selfc = [s["code"] for s in out_steps if s["status"] in CLOSED and s["worked_by"] and s["worked_by"] == s["closed_by"]]
    open_n = sum(s["status"] not in CLOSED for s in out_steps)
    baselines = [dict(id=b.id, enpi_id=b.enpi_id, version=b.version, status=b.status, target=b.target_code,
                      period_start=str(b.period_start), period_end=str(b.period_end), adj_r2=(b.metrics or {}).get("adj_r2"),
                      cv_rmse=(b.metrics or {}).get("cv_rmse"), created_by=b.created_by, approved_by=b.approved_by)
                 for b in db.scalars(select(EnergyBaseline).where(EnergyBaseline.tenant_id == tenant_id).order_by(EnergyBaseline.id.desc()).limit(20))]
    self_appr = [b["id"] for b in baselines if b["status"] == "approved" and b["created_by"] and b["created_by"] == b["approved_by"]]
    hist = [dict(changed_at=h.changed_at.isoformat(), changed_by=h.changed_by, previous_value=h.previous_value,
                 segregation_of_duties=h.segregation_of_duties, reason=h.reason)
            for h in db.scalars(select(TenantPolicyHistory).where(TenantPolicyHistory.tenant_id == tenant_id)
                                .order_by(TenantPolicyHistory.id.desc()).limit(10))]
    sod = sod_enabled(db, tenant_id)
    evs = [dict(id=e.id, boundary_id=e.boundary_id, kind=e.kind, start_date=str(e.start_date), end_date=str(e.end_date), handling=e.handling,
                adjustment=float(e.adjustment) if e.adjustment is not None else None, status=events_mod.status_of(e), note=e.note,
                created_by=e.created_by, approved_by=e.approved_by, reject_reason=e.reject_reason)
           for e in db.scalars(select(NonRoutineEventRow).where(NonRoutineEventRow.tenant_id == tenant_id).order_by(NonRoutineEventRow.id).limit(100))]
    self_ev = [str(e["id"]) for e in evs if e["status"] == "approved" and e["created_by"] and e["created_by"] == e["approved_by"]]
    pend_ev = [str(e["id"]) for e in evs if e["status"] == "pending"]
    adj_ev = [str(e["id"]) for e in evs if e["status"] == "approved"]

    def add(code, sev, text, refs=()):
        findings.append(dict(code=code, severity=sev, text=text, refs=list(refs)))
    if no_ev:
        add("CLOSED_WITHOUT_EVIDENCE", "major", "گام بسته‌شده بدون شاهد فعال (احتمالاً پیش از الزام شواهد)", no_ev)
    if selfc:
        add("SELF_CLOSED", "major", "گامی که کارکننده‌اش خودش آن را بسته است (جداسازی وظایف رعایت نشده)", selfc)
    if self_appr:
        add("SELF_APPROVED_BASELINE", "major", "خط مبنای تأییدشده توسط سازندهٔ همان نسخه", [str(i) for i in self_appr])
    if self_ev:
        add("SELF_APPROVED_EVENT", "major", "رویداد غیرروتین تأییدشده توسط ثبت‌کنندهٔ همان رویداد (داده‌ها با تأیید مستقل تعدیل نشده‌اند)", self_ev)
    if pend_ev:
        add("PENDING_EVENTS", "warning", "رویداد غیرروتین منتظر تأیید؛ روی هیچ محاسبه‌ای اعمال نشده است", pend_ev)
    if adj_ev:
        add("NON_ROUTINE_EVENTS_APPLIED", "info", "رویدادهای غیرروتین تأییدشده که روی خط مبنا و پایش اعمال می‌شوند (فهرست کامل در بخش رویدادها)", adj_ev)
    if not sod:
        add("SEPARATION_OF_DUTIES_OFF", "warning", "جداسازی وظایف در حال حاضر برای این سازمان خاموش است")
    elif any(not h["segregation_of_duties"] for h in hist):
        add("SEPARATION_OF_DUTIES_WAS_OFF", "warning", "در تاریخچهٔ سیاست دوره‌ای با جداسازی وظایف خاموش ثبت شده است")
    if na:
        add("NOT_APPLICABLE_STEPS", "info", "گام‌های «قابل اجرا نیست»؛ دلیل هرکدام در یادداشت گام آمده", [s["code"] for s in na])
    voided = [s["code"] for s in out_steps if any(e["voided"] for e in s["evidence"])]
    if voided:
        add("VOIDED_EVIDENCE", "info", "گام‌هایی که شاهد ابطال‌شده دارند (سابقه حفظ شده است)", voided)
    if open_n:
        add("OPEN_STEPS", "info", f"{open_n} گام هنوز باز است")
    return dict(schema=1, generated_at=utcnow().isoformat(), generated_by=actor,
                project=dict(id=project.id, name=project.name, standard=project.standard, edition=project.edition, goal=project.goal,
                             target_date=str(project.target_date) if project.target_date else None,
                             template_version=project.template_version, created_by=project.created_by),
                progress=dict(done=len(done) + len(na), total=len(out_steps)),
                policy=dict(segregation_of_duties=sod, history=hist), steps=out_steps, baselines=baselines, events=evs, findings=findings)


def _d(iso: str | None) -> str:
    return jalali_str(date.fromisoformat(iso[:10])) if iso else "—"


def _dt(iso: str) -> str:
    return f"{_d(iso)} {fa_digits(iso[11:16])} UTC"


SIG_FA = {"valid": ("امضای دیجیتال معتبر", ""), "unsigned": ("امضا نشده", "bad"), "invalid": ("امضا نامعتبر است؛ این بسته قابل اعتماد نیست", "bad"),
          "unknown_key": ("کلید امضا ناشناس است (کلید قدیمی در پیکربندی نیست)", "bad")}


def render_html(pack_id: int, digest: str, integrity_ok: bool, c: dict, sig_status: str = "unsigned", kid: str | None = None) -> str:
    e = html.escape
    p, rows = c["project"], []
    for s in c["steps"]:
        ev = "".join(f"<div class='{'v' if x['voided'] else ''}'>[{e(KIND_FA.get(x['kind'], x['kind']))}] {e(x['title'])} — "
                     f"<span dir='ltr'>{e(x['reference'])}</span> <small>({e(x['added_by'])}"
                     f"{' · ابطال: ' + e(x['void_reason'] or '') if x['voided'] else ''})</small></div>" for x in s["evidence"]) or "<small>—</small>"
        rows.append(f"<tr><td dir='ltr'>{e(s['code'])}</td><td dir='ltr'>{e(s['clause'] or '')}</td><td>{e(s['title'])}"
                    f"{'<br><small>' + e(s['note']) + '</small>' if s['note'] else ''}</td><td>{e(STATUS_FA.get(s['status'], s['status']))}</td>"
                    f"<td>{e(s['worked_by'] or '—')}</td><td>{e(s['closed_by'] or '—')}</td><td>{ev}</td></tr>")
    fnd = "".join(f"<li class='sev-{e(f['severity'])}'><b>{e(SEV_FA[f['severity']])}</b> — {e(f['text'])}"
                  f"{' <span dir=ltr>(' + e(', '.join(f['refs'])) + ')</span>' if f['refs'] else ''}</li>" for f in c["findings"]) or "<li>مورد ثبت‌شده‌ای نیست</li>"
    bl = "".join(f"<tr><td>{fa_digits(b['id'])}</td><td>{fa_digits(b['version'])}</td><td dir='ltr'>{e(b['target'])}</td><td>{_d(b['period_start'])} تا {_d(b['period_end'])}</td>"
                 f"<td>{e(b['status'])}</td><td>{e(b['created_by'] or '—')}</td><td>{e(b['approved_by'] or '—')}</td></tr>" for b in c["baselines"])
    ph = "".join(f"<tr><td>{_dt(h['changed_at'])}</td><td>{e(h['changed_by'])}</td><td>{'روشن' if h['previous_value'] else 'خاموش'} ← "
                 f"{'روشن' if h['segregation_of_duties'] else 'خاموش'}</td><td>{e(h['reason'] or '—')}</td></tr>" for h in c["policy"]["history"]) or "<tr><td colspan=4>تغییری ثبت نشده</td></tr>"
    evrows = "".join(f"<tr><td>{fa_digits(x['id'])}</td><td>{e(x['kind'])}</td><td>{_d(x['start_date'])} تا {_d(x['end_date'])}</td>"
                     f"<td>{'حذف روزها' if x['handling'] == 'exclude' else 'تعدیل ' + e(str(x['adjustment'])) + ' در روز'}</td>"
                     f"<td>{e(x['status'])}</td><td>{e(x['created_by'] or '—')}</td><td>{e(x['approved_by'] or '—')}</td><td>{e(x['note'] or '')}</td></tr>"
                     for x in c.get("events", [])) or "<tr><td colspan=8>رویدادی ثبت نشده</td></tr>"
    return f"""<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><title>بستهٔ آمادگی ممیزی — {e(p['name'])}</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{{font:14px/1.8 Vazirmatn,Tahoma,sans-serif;margin:24px;color:#1d2733}}h1{{font-size:20px}}h2{{font-size:16px;margin-top:24px;border-bottom:1px solid #ccd}}
table{{border-collapse:collapse;width:100%}}th,td{{border:1px solid #ccd;padding:4px 8px;vertical-align:top;text-align:right}}th{{background:#eef2f6}}
.v{{text-decoration:line-through;opacity:.6}}.sev-major{{color:#b3261e}}.sev-warning{{color:#8a5a00}}.box{{border:1px solid #ccd;padding:8px 12px;background:#fafbfc}}
.bad{{color:#b3261e;font-weight:700}}tr{{page-break-inside:avoid}}@media print{{body{{margin:0}}}}</style></head><body>
<h1>بستهٔ آمادگی ممیزی — {e(p['name'])}</h1>
<div class="box"><div>استاندارد: <b dir="ltr">{e(p['edition'])}</b> · هدف: {'گواهینامه' if p['goal'] == 'certification' else 'پیاده‌سازی'} · نسخهٔ مسیر اجرا: {fa_digits(p['template_version'])}</div>
<div>پیشرفت: {fa_digits(c['progress']['done'])} از {fa_digits(c['progress']['total'])} گام · تاریخ هدف: {_d(p['target_date'])}</div>
<div>شمارهٔ بسته: {fa_digits(pack_id)} · تهیه‌کننده: {e(c['generated_by'])} · زمان: {_dt(c['generated_at'])}</div>
<div>امضا: <span class="{SIG_FA[sig_status][1]}">{SIG_FA[sig_status][0]}</span>{' · کلید <code dir="ltr">' + html.escape(kid) + '</code>' if kid else ''}</div>
<div>هش SHA-256: <code dir="ltr">{e(digest)}</code> {'' if integrity_ok else '<span class="bad">— هش با محتوای ذخیره‌شده نمی‌خواند؛ این بسته دستکاری شده است</span>'}</div></div>
<p><small>این سند فقط آنچه را سامانه ثبت کرده گزارش می‌کند و بیانیهٔ انطباق نیست؛ داوری با ممیز و سازمان است. شمارهٔ بندها اشاره‌ای به متن استاندارد است؛ متن استاندارد در سامانه نیست. تاریخ‌ها شمسی و ساعت‌ها UTC است.</small></p>
<h2>یافته‌های توصیفی</h2><ul>{fnd}</ul>
<h2>سیاست جداسازی وظایف: {'روشن' if c['policy']['segregation_of_duties'] else '<span class="bad">خاموش</span>'}</h2>
<table><tr><th>زمان</th><th>توسط</th><th>تغییر</th><th>دلیل</th></tr>{ph}</table>
<h2>گام‌ها و شواهد</h2><div style="overflow-x:auto"><table><tr><th>گام</th><th>بند</th><th>عنوان و یادداشت</th><th>وضعیت</th><th>کارکننده</th><th>بسته‌کننده</th><th>شواهد</th></tr>{''.join(rows)}</table></div>
<h2>رویدادهای غیرروتین (دخالت‌های ثبت‌شده در داده)</h2><table><tr><th>شناسه</th><th>نوع</th><th>دوره</th><th>اعمال</th><th>وضعیت</th><th>ثبت‌کننده</th><th>تأییدکننده</th><th>توجیه</th></tr>{evrows}</table>
<h2>نسخه‌های خط مبنا (۲۰ نسخهٔ آخر سازمان)</h2><table><tr><th>شناسه</th><th>نسخه</th><th>هدف</th><th>دورهٔ مبنا</th><th>وضعیت</th><th>سازنده</th><th>تأییدکننده</th></tr>{bl or '<tr><td colspan=7>—</td></tr>'}</table>
</body></html>"""


def _sig_status(r: AuditPack) -> str:
    return signing.verify(r.tenant_id, r.project_id, r.id, r.digest, r.signature, r.key_id)


def _pack(db: Session, tenant_id: int, pack_id: int) -> AuditPack:
    row = db.get(AuditPack, pack_id)
    if row is None or row.tenant_id != tenant_id:
        raise HTTPException(404, "not found")
    return row


@router.post("/v1/projects/{project_id}/audit-packs", status_code=201)
def create_pack(project_id: int, ctx: Ctx = Depends(approver), db: Session = Depends(get_session)):
    tid = ctx.session.tenant_id
    project = db.get(OrgProject, project_id)
    if project is None or project.tenant_id != tid:
        raise HTTPException(404, "not found")
    content = build_content(db, tid, project, ctx.user.username)
    row = AuditPack(tenant_id=tid, project_id=project.id, digest=digest_of(content), content=content, created_by=ctx.user.username)
    db.add(row)
    db.flush()                                            # the pack id is part of what is signed
    if (sig := signing.sign(tid, project.id, row.id, row.digest)) is not None:
        row.signature, row.key_id, row.signed_at = sig[0], sig[1], utcnow()
    db.commit()
    return dict(id=row.id, digest=row.digest, signed=row.signature is not None, key_id=row.key_id, created_at=row.created_at.isoformat())


@router.get("/v1/projects/{project_id}/audit-packs")
def list_packs(project_id: int, tenant_id: int = Depends(reader), db: Session = Depends(get_session)):
    rows = db.scalars(select(AuditPack).where(AuditPack.tenant_id == tenant_id, AuditPack.project_id == project_id).order_by(AuditPack.id.desc()))
    return [dict(id=r.id, digest=r.digest, integrity_ok=digest_of(r.content) == r.digest, signature_status=_sig_status(r), created_by=r.created_by, created_at=r.created_at.isoformat(),
                 findings={s: sum(f["severity"] == s for f in r.content["findings"]) for s in SEV_FA}) for r in rows]


@router.get("/v1/audit-packs/{pack_id}")
def get_pack(pack_id: int, tenant_id: int = Depends(reader), db: Session = Depends(get_session)):
    r = _pack(db, tenant_id, pack_id)
    return dict(id=r.id, digest=r.digest, integrity_ok=digest_of(r.content) == r.digest, signature_status=_sig_status(r),
                key_id=r.key_id, created_by=r.created_by, created_at=r.created_at.isoformat(), content=r.content)


@router.get("/v1/audit-packs/{pack_id}/html", response_class=HTMLResponse)
def pack_html(pack_id: int, tenant_id: int = Depends(reader), db: Session = Depends(get_session)):
    r = _pack(db, tenant_id, pack_id)
    return HTMLResponse(render_html(r.id, r.digest, digest_of(r.content) == r.digest, r.content, _sig_status(r), r.key_id),
                        headers={"Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'", "X-Content-Type-Options": "nosniff",
                                 "Cache-Control": "no-store"})


@router.get("/v1/audit-packs/{pack_id}/export")
def export_pack(pack_id: int, tenant_id: int = Depends(reader), db: Session = Depends(get_session)):
    """Self-contained bundle for offline verification with tools/verify_pack.py."""
    r = _pack(db, tenant_id, pack_id)
    return JSONResponse(dict(format="nemo-audit-pack/v1", pack_id=r.id, tenant_id=r.tenant_id, project_id=r.project_id, digest=r.digest,
                             signature=r.signature, key_id=r.key_id, content=r.content),
                        headers={"Content-Disposition": f'attachment; filename="audit-pack-{r.id}.json"'})


@router.get("/v1/signing-key")
def signing_key(_: int = Depends(reader)):
    """Public half only. Auditors must obtain it through a channel independent of this server and compare the key id."""
    kid = signing.current_key_id()
    pub = signing.keyring().get(kid) if kid else None
    return dict(configured=kid is not None, key_id=kid, public_key=signing.public_b64(pub) if pub else None, algorithm="Ed25519")
