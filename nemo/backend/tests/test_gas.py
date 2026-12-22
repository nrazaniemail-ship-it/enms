"""Synthetic fixtures (same structure as real bills, invented quantities)."""
import pytest

from app.services.gas import gas_recommendations, validate_continuity, validate_gas_bill
from app.services.jalali import jalali_to_date, normalize_digits


from tests.synthetic import gas_series

B1, B2, B3 = gas_series()


def ok(results, code):
    return next(r for r in results if r.rule_code == code).passed


def test_jalali_and_digits():
    assert str(jalali_to_date("۱۴۰۵/۰۹/۲۴")) == "2026-12-15"
    assert str(jalali_to_date("05/07/01")) == "2026-09-23"
    assert normalize_digits("۱۲۰۴۳۲۸۴۷") == "120432847"


@pytest.mark.parametrize("b", [B1, B2, B3])
def test_reading_and_rates_hold_on_all_samples(b):
    res = validate_gas_bill(b)
    for code in ("READING_DIFF_EQ_M3", "LEVY_RATE", "VAT_GAS_RATE", "VAT_TRANSPORT_RATE", "PERIOD_DAYS_SANE"):
        assert ok(res, code), code


@pytest.mark.parametrize("b", [B2, B3])
def test_total_reconciles_within_thousand_rial(b):
    assert ok(validate_gas_bill(b), "TOTAL_RECONCILES")


def test_bill1_total_does_not_reconcile_needs_human_check():
    # Printed total deliberately off by 15,000 Rial (simulates a misread digit): the review UI exists for this.
    assert not ok(validate_gas_bill(B1), "TOTAL_RECONCILES")


def test_chain_continuity():
    assert all(r.passed for r in validate_continuity(B1, B2) + validate_continuity(B2, B3))
    assert not validate_continuity(B1, B3)[0].passed  # a missing bill is detected


def test_price_increase_and_exposure():
    recs = {r.rule_code: r for r in gas_recommendations(B3, B2)}
    r = recs["GAS_PRICE_INCREASE"]
    assert 1e9 < r.est_saving_irr_month < 3e9  # ~6% price rise on ~1.4M m3/month, Rial
    assert "UNPAID_BALANCE" in recs and "CAPACITY_EXCEEDED" in recs


def test_no_price_alert_when_stable():
    assert "GAS_PRICE_INCREASE" not in {r.rule_code for r in gas_recommendations(B2, B1)}
