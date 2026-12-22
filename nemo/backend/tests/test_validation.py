from decimal import Decimal as D

from app.services.validation import (LineData, has_blocking_failure, lines_sum_eq_total,
                                     period_days_sane, reading_diff_eq_qty, tou_sum_eq_consumption,
                                     validate_bill)


def test_lines_sum_matches_total_minus_arrears():
    lines = [LineData("ENERGY_PEAK", amount_irr=D(600)), LineData("TAX", amount_irr=D(60))]
    assert lines_sum_eq_total(lines, D(1160), D(500)).passed
    assert not lines_sum_eq_total(lines, D(2000), D(500)).passed


def test_reading_diff_with_multiplier():
    l = LineData("ENERGY_MID", quantity=D(2000), reading_prev=D(1000), reading_curr=D(1100), multiplier=D(20))
    assert reading_diff_eq_qty([l])[0].passed


def test_reading_rollover_is_handled_not_flagged():
    # counter wraps at 10000: 9900 -> 100 means 200 units
    l = LineData("ENERGY_MID", quantity=D(200), reading_prev=D(9900), reading_curr=D(100))
    assert reading_diff_eq_qty([l], rollover=D(10000))[0].passed


def test_negative_delta_without_rollover_is_flagged():
    l = LineData("ENERGY_MID", quantity=D(200), reading_prev=D(9900), reading_curr=D(100))
    assert not reading_diff_eq_qty([l])[0].passed


def test_tou_sum_vs_total_consumption():
    lines = [LineData("ENERGY_PEAK", quantity=D(100)), LineData("ENERGY_LOW", quantity=D(300))]
    assert tou_sum_eq_consumption(lines, D(400)).passed
    assert not tou_sum_eq_consumption(lines, D(500)).passed
    assert tou_sum_eq_consumption([LineData("TAX")], D(1)) is None


def test_period_days():
    assert period_days_sane(30).passed
    assert not period_days_sane(5).passed


def test_blocking_failure_detection():
    lines = [LineData("ENERGY_PEAK", quantity=D(100), amount_irr=D(100))]
    res = validate_bill(lines, D(999), None, D(100), 30)
    assert has_blocking_failure(res)
