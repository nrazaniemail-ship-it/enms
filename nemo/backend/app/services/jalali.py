"""Jalali (Shamsi) date parsing for bills. Gregorian is what we store; Jalali text is kept for audit."""
from datetime import date

import jdatetime

_DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")


def normalize_digits(s: str) -> str:
    """Persian/Arabic-Indic digits -> ASCII."""
    return s.translate(_DIGITS)


def jalali_to_date(text: str) -> date:
    """'1405/07/16' or '05/07/16' -> Gregorian date.

    Assumption: a 2-digit year on a bill means 14yy (e.g. 05 -> 1405); revisit in year 1500.
    """
    y, m, d = (int(x) for x in normalize_digits(text).strip().replace("-", "/").split("/"))
    if y < 100:
        y += 1400
    return jdatetime.date(y, m, d).togregorian()
