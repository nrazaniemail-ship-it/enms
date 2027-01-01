import { expect, test } from "@playwright/test";
import { mockPortalSession } from "./auth-helpers";

test.beforeEach(async ({ page }) => { await mockPortalSession(page); });

test("local-first daily energy lifecycle validates meters, shifts, readings and alerts", async ({ page }) => {
  await page.goto("org/projects");
  const result = await page.evaluate(async () => {
    const local = await import("/enms/src/localFirst.ts");
    const request = async (path: string, method = "GET", body?: unknown) => {
      const response = await local.localFirstFetch(path, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return { status: response.status, data: await response.json() };
    };
    const meter = await request("/v1/daily-energy/meters", "POST", {
      boundary_id: 1, code: "E2E-MAIN", name: "کنتور اصلی برق", carrier: "electricity",
      unit: "kWh", min_daily_value: 10, max_daily_value: 100,
    });
    const duplicateMeter = await request("/v1/daily-energy/meters", "POST", {
      boundary_id: 1, code: "E2E-MAIN", name: "تکراری", carrier: "electricity", unit: "kWh",
    });
    const meterId = meter.data.id;
    const schedule = await request(`/v1/daily-energy/meters/${meterId}/schedules/day`, "PUT", {
      shift_code: "day", due_time: "00:00", due_after_days: 1, timezone: "Asia/Tehran",
      weekdays: [1, 2, 3, 4, 5, 6, 7],
    });
    const reading = await request("/v1/daily-energy/readings", "POST", {
      meter_id: meterId, reading_date: "2026-12-30", shift_code: "day", value: "5", unit: "kWh",
    });
    const duplicateReading = await request("/v1/daily-energy/readings", "POST", {
      meter_id: meterId, reading_date: "2026-12-30", shift_code: "day", value: "6", unit: "kWh",
    });
    const wrongUnit = await request("/v1/daily-energy/readings", "POST", {
      meter_id: meterId, reading_date: "2026-12-31", shift_code: "night", value: "6", unit: "MWh",
    });
    const evaluated = await request("/v1/daily-energy/alerts/evaluate", "POST", {});
    const alerts = await request("/v1/daily-energy/alerts");
    const low = alerts.data.find((a: { code: string }) => a.code === "DAILY_LOW");
    const missing = alerts.data.find((a: { code: string }) => a.code === "DAILY_MISSING");
    const resolved = low ? await request(`/v1/daily-energy/alerts/${low.id}`, "PATCH", { status: "resolved" }) : null;
    return { meter, duplicateMeter, schedule, reading, duplicateReading, wrongUnit, evaluated, alerts, low, missing, resolved };
  });

  expect(result.meter.status).toBe(201);
  expect(result.duplicateMeter.status).toBe(409);
  expect(result.schedule.status).toBe(200);
  expect(result.schedule.data.shift_code).toBe("day");
  expect(result.reading.status).toBe(201);
  expect(result.duplicateReading.status).toBe(409);
  expect(result.wrongUnit.status).toBe(422);
  expect(result.low?.code).toBe("DAILY_LOW");
  expect(result.missing?.code).toBe("DAILY_MISSING");
  expect(result.resolved?.data.status).toBe("resolved");
  expect(result.evaluated.status).toBe(200);
  expect(result.evaluated.data.created).toBeGreaterThanOrEqual(0);
  expect(result.alerts.status).toBe(200);
  expect(result.alerts.data.length).toBeGreaterThanOrEqual(1);
});

test("local backup exports, restores and rejects cross-portal data", async ({ page }) => {
  await page.goto("org/projects");
  const result = await page.evaluate(async () => {
    const local = await import("/enms/src/localFirst.ts");
    const response = await local.localFirstFetch("/v1/daily-energy/meters", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ boundary_id: 1, code: "BACKUP-01", name: "کنتور پشتیبان", carrier: "electricity", unit: "kWh" }),
    });
    const created = await response.json();
    const backup = local.exportLocalBackup("club");
    local.localFirstFetch; // Keep the same module instance while exercising import/export.
    local.importLocalBackup("club", { ...backup, data: { ...backup.data, meters: [] } });
    const restoredEmpty = JSON.parse(localStorage.getItem("nemo:club:local-first:v1") ?? "{}");
    local.importLocalBackup("club", backup);
    const restored = JSON.parse(localStorage.getItem("nemo:club:local-first:v1") ?? "{}");
    let crossPortalRejected = false;
    try { local.importLocalBackup("center", backup); } catch { crossPortalRejected = true; }
    return { created, backup, restoredEmpty, restored, crossPortalRejected };
  });
  expect(result.created.id).toBeTruthy();
  expect(result.backup.portal).toBe("club");
  expect(result.restoredEmpty.meters).toHaveLength(0);
  expect(result.restored.meters).toHaveLength(1);
  expect(result.restored.meters[0].code).toBe("BACKUP-01");
  expect(result.crossPortalRejected).toBe(true);
});
