"""Arithmetic/consistency checks on a bill. Pure functions, no DB.

Trust before beauty: a bill with any 'block' failure never reaches analytics.
Tolerances are explicit parameters (assumptions), not buried constants.
Units: quantities in the bill's native unit (kWh, m3); money in IRR.
"""
from dataclasses import dataclass
from decimal import Decimal
from typing import Iterable, Sequence

ZERO = Decimal(0)


@dataclass(frozen=True)
class LineData:
    line_code: str
    quantity: Decimal | None = None
    unit_price_irr: Decimal | None = None
    amount_irr: Decimal | None = None
    reading_prev: Decimal | None = None
    reading_curr: Decimal | None = None
    multiplier: Decimal | None = None


@dataclass(frozen=True)
class RuleResult:
    rule_code: str
    passed: bool
    expected: Decimal | None
    actual: Decimal | None
    tolerance: Decimal
    severity: str  # info | warn | block


def _close(a: Decimal, b: Decimal, rel: Decimal, abs_: Decimal) -> bool:
    """|a-b| <= max(abs_, rel*max(|a|,|b|)); handles Iranian-bill rounding to whole Rial/kWh."""
    return abs(a - b) <= max(abs_, rel * max(abs(a), abs(b)))


def lines_sum_eq_total(lines: Sequence[LineData], total_irr: Decimal,
                       arrears_irr: Decimal | None, rel: Decimal = Decimal("0.001"),
                       abs_irr: Decimal = Decimal("10")) -> RuleResult:
    """Sum of line amounts must equal total minus arrears (arrears are billed separately)."""
    actual = sum((l.amount_irr or ZERO for l in lines), ZERO)
    expected = total_irr - (arrears_irr or ZERO)
    return RuleResult("LINES_SUM_EQ_TOTAL", _close(actual, expected, rel, abs_irr),
                      expected, actual, rel, "block")


def reading_diff_eq_qty(lines: Iterable[LineData], rollover: Decimal | None = None,
                        rel: Decimal = Decimal("0.001"), abs_qty: Decimal = Decimal("1")) -> list[RuleResult]:
    """(curr - prev) * multiplier == quantity. If curr < prev and a meter rollover value is
    known, the counter wrapped; otherwise a negative delta is flagged (meter replaced/misread)."""
    out = []
    for l in lines:
        if l.reading_prev is None or l.reading_curr is None or l.quantity is None:
            continue
        delta = l.reading_curr - l.reading_prev
        if delta < 0 and rollover is not None:
            delta += rollover
        expected = delta * (l.multiplier if l.multiplier is not None else Decimal(1))
        out.append(RuleResult(f"READING_DIFF_EQ_QTY:{l.line_code}", delta >= 0 and _close(expected, l.quantity, rel, abs_qty),
                              expected, l.quantity, rel, "block"))
    return out


def qty_x_price_eq_amount(lines: Iterable[LineData], rel: Decimal = Decimal("0.001"),
                          abs_irr: Decimal = Decimal("10")) -> list[RuleResult]:
    out = []
    for l in lines:
        if None in (l.quantity, l.unit_price_irr, l.amount_irr):
            continue
        expected = l.quantity * l.unit_price_irr
        out.append(RuleResult(f"QTY_X_PRICE_EQ_AMOUNT:{l.line_code}",
                              _close(expected, l.amount_irr, rel, abs_irr), expected, l.amount_irr, rel, "warn"))
    return out


def tou_sum_eq_consumption(lines: Iterable[LineData], consumption_qty: Decimal | None,
                           rel: Decimal = Decimal("0.001"), abs_qty: Decimal = Decimal("1")) -> RuleResult | None:
    """Sum of time-of-use energy lines (ENERGY_*) must equal total consumption."""
    tou = [l.quantity for l in lines if l.line_code.startswith("ENERGY_") and l.quantity is not None]
    if not tou or consumption_qty is None:
        return None
    s = sum(tou, ZERO)
    return RuleResult("TOU_SUM_EQ_QTY", _close(s, consumption_qty, rel, abs_qty), consumption_qty, s, rel, "block")


def period_days_sane(days: int, min_days: int = 20, max_days: int = 70) -> RuleResult:
    """Billing period length sanity (monthly vs bi-monthly bills); range is a configurable assumption."""
    return RuleResult("PERIOD_DAYS_SANE", min_days <= days <= max_days, Decimal(min_days), Decimal(days),
                      Decimal(max_days), "warn")


def validate_bill(lines: Sequence[LineData], total_irr: Decimal, arrears_irr: Decimal | None,
                  consumption_qty: Decimal | None, billing_days: int,
                  rollover: Decimal | None = None) -> list[RuleResult]:
    results = [lines_sum_eq_total(lines, total_irr, arrears_irr), period_days_sane(billing_days)]
    results += reading_diff_eq_qty(lines, rollover)
    results += qty_x_price_eq_amount(lines)
    tou = tou_sum_eq_consumption(lines, consumption_qty)
    if tou:
        results.append(tou)
    return results


def has_blocking_failure(results: Iterable[RuleResult]) -> bool:
    return any((not r.passed) and r.severity == "block" for r in results)
