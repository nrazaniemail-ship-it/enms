from datetime import date, timedelta

from tests.test_enpi_import_api import H, client


def _meter(client):
    b = client.post("/v1/enpi/boundaries", headers=H,
                    data={"code": "DAILY-SITE", "name": "سایت آزمون", "carriers": "electricity"})
    assert b.status_code == 201
    m = client.post("/v1/daily-energy/meters", headers=H, json={
        "boundary_id": b.json()["id"], "code": "MTR-DAILY", "name": "کنتور برق اصلی",
        "carrier": "electricity", "unit": "kWh", "max_daily_value": 1000})
    assert m.status_code == 201
    meter_id = m.json()["id"]
    schedule = client.put(f"/v1/daily-energy/meters/{meter_id}/schedules/day", headers=H, json={
        "shift_code": "day", "due_time": "00:00", "due_after_days": 1,
        "timezone": "UTC", "weekdays": [1, 2, 3, 4, 5, 6, 7]})
    assert schedule.status_code == 200
    return meter_id


def test_daily_reading_and_missing_alert_lifecycle(client):
    meter_id = _meter(client)
    first = client.post("/v1/daily-energy/alerts/evaluate", headers=H)
    assert first.status_code == 200
    assert first.json()["created"] >= 1
    alerts = client.get("/v1/daily-energy/alerts", headers=H).json()

    # The expected date is the previous UTC day because the schedule has a one-day lag.
    reading_date = (date.today() - timedelta(days=1)).isoformat()
    missing_alert = next(a for a in alerts if a["reading_date"] == reading_date and a["code"] == "DAILY_MISSING")
    alert_id = missing_alert["id"]
    reading = client.post("/v1/daily-energy/readings", headers=H, json={
        "meter_id": meter_id, "reading_date": reading_date, "shift_code": "day",
        "value": "1250.50", "unit": "kWh", "source": "manual"})
    assert reading.status_code == 201
    alerts = client.get("/v1/daily-energy/alerts", headers=H).json()
    missing = next(a for a in alerts if a["id"] == alert_id)
    assert missing["status"] == "resolved"
    assert any(a["code"] == "DAILY_LATE" and a["status"] == "open" for a in alerts)
    assert any(a["code"] == "DAILY_SPIKE" and a["severity"] == "critical" for a in alerts)
    assert client.post("/v1/daily-energy/readings", headers=H, json={
        "meter_id": meter_id, "reading_date": reading_date, "shift_code": "day",
        "value": "1250.50", "unit": "kWh"}).status_code == 409


def test_daily_meter_and_reading_are_tenant_isolated(client):
    meter_id = _meter(client)
    other = {"X-Tenant-ID": "2"}
    assert client.get("/v1/daily-energy/meters", headers=other).json() == []
    assert client.post("/v1/daily-energy/readings", headers=other, json={
        "meter_id": meter_id, "reading_date": "2026-12-31", "shift_code": "day",
        "value": 1, "unit": "kWh"}).status_code == 404
