"""Gregorian -> Jalali (Solar Hijri) date conversion, arithmetic algorithm (valid for the modern era)."""
from datetime import date

_G = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]
_FA = str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹")


def to_jalali(d: date) -> tuple[int, int, int]:
    gy, gm, gd = d.year, d.month, d.day
    gy2 = gy + 1 if gm > 2 else gy
    days = 355666 + 365 * gy + (gy2 + 3) // 4 - (gy2 + 99) // 100 + (gy2 + 399) // 400 + gd + _G[gm - 1]
    jy = -1595 + 33 * (days // 12053)
    days %= 12053
    jy += 4 * (days // 1461)
    days %= 1461
    if days > 365:
        jy += (days - 1) // 365
        days = (days - 1) % 365
    if days < 186:
        return jy, 1 + days // 31, 1 + days % 31
    return jy, 7 + (days - 186) // 30, 1 + (days - 186) % 30


def jalali_str(d: date, persian_digits: bool = True) -> str:
    s = "%04d/%02d/%02d" % to_jalali(d)
    return s.translate(_FA) if persian_digits else s


def fa_digits(value) -> str:
    return str(value).translate(_FA)
