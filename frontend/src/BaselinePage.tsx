import { InboxOutlined } from "@ant-design/icons";
import { PageContainer, ProCard, ProTable, StatisticCard } from "@ant-design/pro-components";
import { Alert, Button, Checkbox, Form, Select, Tag, Upload } from "antd";
import type { UploadFile } from "antd";
import { useState } from "react";
import { api } from "./api";
import { EnpiSave } from "./EnpiSave";

type Check = { code: string; passed: boolean; value: number | null; limit: number | string | null; severity: string };
type Report = { target: string; drivers: string[]; n_train: number; n_holdout: number; period_start: string; period_end: string;
  accepted: boolean; checks: Check[];
  metrics: { r2: number; adj_r2: number; cv_rmse: number; nmbe: number; vif: Record<string, number> };
  coefficients: Record<string, { coef: number; std_err: number; p: number }>;
  quality: { column: string; completeness: number; negatives: number; flatline_max_run: number; passed: boolean }[] };

// Column codes come from the daily Excel template (template_spec.py).
const TARGETS = { elec_kwh: "برق مصرفی (kWh)", gas_m3: "گاز مصرفی (m³)" };
const DRIVERS = { slab_t: "تناژ تختال شارژشده", plate_t: "تناژ ورق تولیدی", hold_h: "ساعت نگه‌داشت کوره",
  mill_idle_h: "ساعت توقف نورد", mill_run_h: "ساعت کار نورد", charge_temp_c: "دمای شارژ تختال",
  passes_avg: "میانگین تعداد پاس", thickness_mm_avg: "میانگین ضخامت" };
const num = (v: number | null | undefined, d = 3) => (v == null ? "—" : v.toLocaleString("fa-IR", { maximumFractionDigits: d }));
const pct = (v: number) => `${num(v * 100, 2)}٪`;

export function BaselinePage() {
  const [file, setFile] = useState<UploadFile>();
  const [target, setTarget] = useState("elec_kwh");
  const [drivers, setDrivers] = useState<string[]>(["slab_t"]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [report, setReport] = useState<Report>();

  const run = async () => {
    if (!file?.originFileObj || !drivers.length) return;
    setBusy(true); setError(undefined); setReport(undefined);
    const body = new FormData();
    body.append("file", file.originFileObj);
    body.append("target", target);
    body.append("drivers", drivers.join(","));
    body.append("granularity", "daily");
    try {
      const res = await api("/v1/enpi/baselines/fit", { method: "POST", body });
      if (res.status === 401) window.location.assign("/login");
      else if (res.status === 403) setError("نقش شما اجازهٔ این کار را ندارد");
      else if (res.status === 422) {
        const d = (await res.json()).detail;
        setError(d?.columns?.length ? `ستون‌های بدون داده: ${d.columns.join("، ")}. این متغیرها را کنار بگذارید یا داده را کامل کنید.`
          : "ستون‌های لازم در فایل نیست یا ردیف کامل کافی نیست. ابتدا فایل را در «ورود داده» بررسی کنید.");
      }
      else if (!res.ok) setError("مدل برازش نشد");
      else setReport((await res.json()).report);
    } catch { setError("اتصال به سرور برقرار نشد"); }
    finally { setBusy(false); }
  };

  return (
    <PageContainer title="برازش خط مبنا">
      <ProCard direction="column" gutter={[0, 16]} ghost>
        <ProCard>
          <Form layout="vertical" style={{ maxWidth: 640 }} onFinish={run}>
            <Form.Item label="فایل دادهٔ روزانه (xlsx)" required>
              <Upload.Dragger accept=".xlsx" maxCount={1} fileList={file ? [file] : []}
                beforeUpload={() => false} onChange={(i) => setFile(i.fileList[0])} onRemove={() => setFile(undefined)}>
                <p><InboxOutlined style={{ fontSize: 28 }} /></p><p>فایل را اینجا رها کنید</p>
              </Upload.Dragger>
            </Form.Item>
            <Form.Item label="مصرف هدف"><Select value={target} onChange={setTarget}
              options={Object.entries(TARGETS).map(([value, label]) => ({ value, label }))} /></Form.Item>
            <Form.Item label="متغیرهای مؤثر (فرضیه؛ معنی‌داری آماری آزموده می‌شود)">
              <Checkbox.Group value={drivers} onChange={(v) => setDrivers(v as string[])}
                options={Object.entries(DRIVERS).map(([value, label]) => ({ value, label }))} />
            </Form.Item>
            <Button type="primary" htmlType="submit" disabled={!file || !drivers.length} loading={busy}>
              برازش مدل
            </Button>
          </Form>
        </ProCard>
        {error && <Alert type="error" showIcon message={error} />}
        {report && (
          <>
            <Alert showIcon type={report.accepted ? "success" : "warning"}
              message={report.accepted ? "مدل معیارهای پذیرش را دارد" : "مدل پذیرفته نشد؛ ردیف‌های ناموفق را ببینید"}
              description={`دورهٔ آموزش ${report.period_start} تا ${report.period_end} · ${num(report.n_train, 0)} مشاهده، ${num(report.n_holdout, 0)} مشاهدهٔ آزمون. چیزی ذخیره نشد؛ آستانه‌ها مقدار راهنما هستند و تأیید رسمی با مهندس واحد است.`} />
            {file?.originFileObj && (
              <ProCard title="ذخیرهٔ نسخه">
                <EnpiSave file={file.originFileObj} target={report.target} drivers={report.drivers} accepted={report.accepted} />
              </ProCard>
            )}
            <StatisticCard.Group>
              <StatisticCard statistic={{ title: "R² تعدیل‌شده", value: num(report.metrics.adj_r2) }} />
              <StatisticCard statistic={{ title: "CV(RMSE)", value: pct(report.metrics.cv_rmse) }} />
              <StatisticCard statistic={{ title: "NMBE", value: pct(report.metrics.nmbe) }} />
            </StatisticCard.Group>
            <ProTable search={false} options={false} pagination={false} headerTitle="ضرایب مدل" rowKey="name" scroll={{ x: true }}
              dataSource={Object.entries(report.coefficients).map(([name, c]) => ({ name, ...c, vif: report.metrics.vif[name] }))}
              columns={[
                { title: "متغیر", dataIndex: "name", render: (_, r) => (DRIVERS as Record<string, string>)[r.name] ?? r.name },
                { title: "ضریب", dataIndex: "coef", render: (_, r) => num(r.coef) },
                { title: "خطای معیار", dataIndex: "std_err", render: (_, r) => num(r.std_err) },
                { title: "p", dataIndex: "p", render: (_, r) => (r.p < 0.001 ? "< ۰٫۰۰۱" : num(r.p)) },
                { title: "VIF", dataIndex: "vif", render: (_, r) => num(r.vif, 2) },
              ]} />
            <ProTable<Check> search={false} options={false} pagination={false} headerTitle="معیارهای پذیرش" rowKey="code" scroll={{ x: true }}
              dataSource={report.checks}
              columns={[
                { title: "معیار", dataIndex: "code", render: (_, c) => <span dir="ltr">{c.code}</span> },
                { title: "مقدار", render: (_, c) => num(c.value) },
                { title: "حد", render: (_, c) => (typeof c.limit === "number" ? num(c.limit) : (c.limit ?? "—")) },
                { title: "نتیجه", render: (_, c) => <Tag color={c.passed ? "green" : c.severity === "block" ? "red" : "orange"}>
                  {c.passed ? "موفق" : c.severity === "block" ? "ناموفق (مانع)" : "هشدار"}</Tag> },
              ]} />
            <ProTable search={false} options={false} pagination={false} headerTitle="کیفیت داده" rowKey="column" scroll={{ x: true }}
              dataSource={report.quality}
              columns={[
                { title: "ستون", dataIndex: "column", render: (_, q) => <span dir="ltr">{q.column}</span> },
                { title: "کامل بودن", render: (_, q) => pct(q.completeness) },
                { title: "مقدار منفی", render: (_, q) => num(q.negatives, 0) },
                { title: "بیشترین تکرار ثابت", render: (_, q) => num(q.flatline_max_run, 0) },
                { title: "وضعیت", render: (_, q) => <Tag color={q.passed ? "green" : "red"}>{q.passed ? "قابل قبول" : "مشکل‌دار"}</Tag> },
              ]} />
          </>
        )}
      </ProCard>
    </PageContainer>
  );
}
