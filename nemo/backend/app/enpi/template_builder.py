"""Builds the plant data-request workbook (RTL, Persian-first). Input cells yellow, control formulas grey."""
import io

import pandas as pd
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import column_index_from_string, get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

from app.enpi.template_spec import (DAILY_COLUMNS, DAILY_SHEET, EVENT_COLUMNS, EVENT_KINDS, EVENTS_SHEET, GUIDE_SHEET,
                                    METER_COLUMNS, METERS_SHEET, NOTE_COL, SAMPLE_MARK)
from app.services.jalali import jalali_to_date  # noqa: F401  (parsing counterpart used by the importer)

FONT = "Arial"
HDR_FILL = PatternFill("solid", fgColor="2F4A63")
IN_FILL = PatternFill("solid", fgColor="FFF9C4")
CALC_FILL = PatternFill("solid", fgColor="ECEFF1")
THIN = Side(style="thin", color="B0BEC5")
BOX = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)
MAX_ROWS = 800  # about two years of daily rows


def _hdr(ws, row, headers, widths=None):
    for i, h in enumerate(headers, 1):
        c = ws.cell(row=row, column=i, value=h)
        c.font = Font(name=FONT, bold=True, color="FFFFFF")
        c.fill, c.border = HDR_FILL, BOX
        c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        ws.column_dimensions[get_column_letter(i)].width = (widths[i - 1] if widths else 18)
    ws.row_dimensions[row].height = 48


def _jalali_str(ts) -> str:
    import jdatetime
    d = jdatetime.date.fromgregorian(date=ts.date())
    return f"{d.year:04d}/{d.month:02d}/{d.day:02d}"


def create_template(prefill: pd.DataFrame | None = None) -> bytes:
    """prefill (tests/migration): DataFrame indexed by date with code columns; otherwise one sample row is written."""
    wb = Workbook()
    g = wb.active
    g.title = GUIDE_SHEET
    d = wb.create_sheet(DAILY_SHEET)
    ev = wb.create_sheet(EVENTS_SHEET)
    mt = wb.create_sheet(METERS_SHEET)
    for ws in (g, d, ev, mt):
        ws.sheet_view.rightToLeft = True

    # ---- guide
    lines = [
        ("قالب داده‌ی روزانه — نمو (Nemo)", True),
        ("هدف: ساخت خط مبنا و شاخص عملکرد انرژی (EnPI) برای نورد گرم ورق (گاز کوره و برق).", False),
        ("قواعد پر کردن:", True),
        ("• هر ردیف یک روز است. تاریخ شمسی به شکل ۱۴۰۵/۰۷/۱۶ (ارقام فارسی یا انگلیسی هر دو پذیرفته می‌شود).", False),
        ("• خانه‌های زرد ورودی‌اند؛ خانه‌های خاکستری فرمول کنترلی‌اند و دست نخورند.", False),
        ("• نام ستون‌ها را تغییر ندهید و ردیف را ادغام (merge) نکنید.", False),
        ("• ردیف نمونه (علامت «نمونه») را پاک کنید؛ در ورود داده نادیده گرفته می‌شود.", False),
        ("• حداقل ۸ هفته داده‌ی روزانه لازم است؛ ۱۲ ماه ایده‌آل است. بدون ساعت نگه‌داشت و توقف، مدل ساخته نمی‌شود.", False),
        ("• رویدادهای غیرعادی (قطع گاز، تعمیرات، توقف) را در برگه‌ی «رویدادها» بنویسید.", False),
        ("• این فایل داده‌ی محرمانه است؛ طبق توافق‌نامه‌ی دسترسی به داده نگهداری شود.", False),
    ]
    for i, (t, b) in enumerate(lines, 1):
        c = g.cell(row=i, column=1, value=t)
        c.font = Font(name=FONT, bold=b, size=14 if i == 1 else 11)
        c.alignment = Alignment(wrap_text=True, vertical="top")
    g.column_dimensions["A"].width = 110
    r0 = len(lines) + 2
    _hdr(g, r0, ["ستون", "واحد", "الزامی", "توضیح", "چرا لازم است"], [30, 12, 10, 55, 45])
    for i, (code, h, unit, req, desc, why) in enumerate(DAILY_COLUMNS, 1):
        for j, v in enumerate([h, unit, "بله" if req else "خیر", desc, why], 1):
            c = g.cell(row=r0 + i, column=j, value=v)
            c.font, c.border = Font(name=FONT), BOX
            c.alignment = Alignment(wrap_text=True, vertical="top")

    # ---- daily
    headers = [NOTE_COL] + [h for _, h, *_ in DAILY_COLUMNS] + ["گاز بر تن تختال (کنترلی)", "برق بر تن ورق (کنترلی)",
                                                             "سهم نگه‌داشت از ۲۴ ساعت (کنترلی)"]
    _hdr(d, 1, headers, [22, 14, 16, 16, 14, 14, 14, 16, 14, 14, 16, 16, 16, 16, 16])
    n_in = len(DAILY_COLUMNS)
    last_in, k_gas, k_elec = get_column_letter(1 + n_in), get_column_letter(1 + n_in - 1), get_column_letter(1 + n_in)
    cols = {c: get_column_letter(i + 2) for i, (c, *_) in enumerate(DAILY_COLUMNS)}
    for r in range(2, MAX_ROWS + 2):
        for i in range(2, n_in + 2):
            c = d.cell(row=r, column=i)
            c.fill, c.border, c.font = IN_FILL, BOX, Font(name=FONT)
            if i > 2:
                c.number_format = "#,##0.0"
        d.cell(row=r, column=1).font = Font(name=FONT)
        f1 = f'=IF(AND(ISNUMBER({cols["slab_t"]}{r}),{cols["slab_t"]}{r}>0,ISNUMBER({cols["gas_m3"]}{r})),{cols["gas_m3"]}{r}/{cols["slab_t"]}{r},"")'
        f2 = f'=IF(AND(ISNUMBER({cols["plate_t"]}{r}),{cols["plate_t"]}{r}>0,ISNUMBER({cols["elec_kwh"]}{r})),{cols["elec_kwh"]}{r}/{cols["plate_t"]}{r},"")'
        f3 = f'=IF(ISNUMBER({cols["hold_h"]}{r}),{cols["hold_h"]}{r}/24,"")'
        for j, (f, fmt) in enumerate([(f1, "#,##0.0"), (f2, "#,##0.0"), (f3, "0.0%")]):
            c = d.cell(row=r, column=n_in + 2 + j, value=f)
            c.fill, c.border, c.font, c.number_format = CALC_FILL, BOX, Font(name=FONT, color="000000"), fmt
    num_dv = DataValidation(type="decimal", operator="greaterThanOrEqual", formula1="0", allow_blank=True,
                            errorTitle="مقدار نامعتبر", error="عدد بزرگ‌تر یا مساوی صفر وارد کنید")
    d.add_data_validation(num_dv)
    for code, h, *_ in DAILY_COLUMNS:
        if code not in ("date", "charge_temp_c"):
            num_dv.add(f"{cols[code]}2:{cols[code]}{MAX_ROWS + 1}")
    d.freeze_panes = "C2"
    if prefill is not None:
        for r, (ts, row) in enumerate(prefill.iterrows(), 2):
            d.cell(row=r, column=2, value=_jalali_str(ts))
            for code, *_ in DAILY_COLUMNS[1:]:
                if code in row and pd.notna(row[code]):
                    d.cell(row=r, column=column_index_from_string(cols[code]), value=float(row[code]))
    else:
        sample = {"date": "1405/07/16", "slab_t": 2450, "plate_t": 2310, "hold_h": 2.5, "mill_idle_h": 1.5,
                  "mill_run_h": 20.5, "charge_temp_c": 310, "passes_avg": 11, "thickness_mm_avg": 24,
                  "gas_m3": 98500, "elec_kwh": 212000}
        d.cell(row=2, column=1, value=f"{SAMPLE_MARK} — این ردیف را پاک کنید")
        for code, *_ in DAILY_COLUMNS:
            d[f"{cols[code]}2"] = sample[code]

    # ---- events
    _hdr(ev, 1, EVENT_COLUMNS, [20, 20, 26, 50, 22])
    dv = DataValidation(type="list", formula1='"' + ",".join(EVENT_KINDS) + '"', allow_blank=True)
    ev.add_data_validation(dv)
    dv.add("C2:C300")
    for r in range(2, 302):
        for c in range(1, 6):
            ev.cell(row=r, column=c).fill, ev.cell(row=r, column=c).border, ev.cell(row=r, column=c).font = IN_FILL, BOX, Font(name=FONT)
    for c, v in enumerate(["1405/09/10", "1405/09/12", "قطع گاز", f"{SAMPLE_MARK}: افت فشار گاز", "مهندس نمونه"], 1):
        ev.cell(row=2, column=c, value=v)

    # ---- meters
    _hdr(mt, 1, METER_COLUMNS, [18, 14, 40, 14, 22, 12, 24])
    for r in range(2, 52):
        for c in range(1, len(METER_COLUMNS) + 1):
            mt.cell(row=r, column=c).fill, mt.cell(row=r, column=c).border, mt.cell(row=r, column=c).font = IN_FILL, BOX, Font(name=FONT)
    for c, v in enumerate(["M-GAS-01", "گاز طبیعی", f"{SAMPLE_MARK}: ورودی کوره پیش‌گرم", 1, "1405/01/15", "±1٪", "SCADA"], 1):
        mt.cell(row=2, column=c, value=v)

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()
