import { InboxOutlined } from "@ant-design/icons";
import { PageContainer, ProCard, ProTable, StatisticCard } from "@ant-design/pro-components";
import { Alert, Button, Form, Input, Select, Tag, Upload } from "antd";
import type { UploadFile } from "antd";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { api } from "./api";

type Baseline = { id: number; enpi_id: number; version: number; status: string; target: string };
type Alert_ = { kind: string; direction: string; start: string; end: string; days: number; energy: number; cost_impact_irr: number };
type Result = {
  period: [string, string]; days: number; skipped_rows: number; computed_by: string;
  totals: { saving: number; saving_low: number; saving_high: number; saving_pct: number | null; verdict: string;
    saving_irr: number; saving_irr_low: number; saving_irr_high: number };
  alerts: Alert_[]; series: { date: string; cusum: number }[]; events: { status: string }[];
  assumptions: { non_routine_events_applied: boolean; non_routine_events_pending: number; price_irr_per_unit: string; excludes: string[]; cusum_k: number; cusum_h: number; interval: string };
  baseline: { id: number; version: number; target: string; approved_by: string };
};
const fa = (v: number, d = 0) => v.toLocaleString("fa-IR", { maximumFractionDigits: d });
const rial = (v: number) => `${fa(v)} ریال`;
const jalali = (iso: string) => new Intl.DateTimeFormat("fa-IR-u-ca-persian", { timeZone: "UTC" }).format(new Date(iso));
const VERDICT: Record<string, [string, string]> = {
  saving: ["صرفه‌جویی معنی‌دار", "green"], overuse: ["مصرف بیش از مدل", "red"],
  indeterminate: ["تفاوت از نویز مدل قابل تشخیص نیست", "default"] };

function Cusum({ series }: { series: Result["series"] }) {
  const w = 640, h = 180, pad = 8, ys = series.map((s) => s.cusum), lo = Math.min(0, ...ys), hi = Math.max(0, ...ys);
  const x = (i: number) => pad + (i * (w - 2 * pad)) / Math.max(series.length - 1, 1);
  const y = (v: number) => h - pad - ((v - lo) * (h - 2 * pad)) / (hi - lo || 1);
  return (
    <div dir="ltr">
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" role="img" aria-label="نمودار مجموع تجمعی صرفه‌جویی (CUSUM)">
      <line x1={pad} x2={w - pad} y1={y(0)} y2={y(0)} stroke="currentColor" strokeOpacity={0.3} strokeDasharray="4 4" />
      <polyline fill="none" stroke="#2f4a63" strokeWidth={2} points={series.map((s, i) => `${x(i)},${y(s.cusum)}`).join(" ")} />
    </svg>
    </div>
  );
}

export function MonitoringPage() {
  const [bases, setBases] = useState<Baseline[]>([]);
  const [baseId, setBaseId] = useState<number>();
  const [price, setPrice] = useState("");
  const [file, setFile] = useState<UploadFile>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [res, setRes] = useState<Result>();
  const [savedId, setSavedId] = useState<number>();
  useEffect(() => {
    api("/v1/enpi/baselines").then((r) => (r.ok ? r.json() : [])).then((all: Baseline[]) => {
      const ok = all.filter((b) => b.status === "approved");
      setBases(ok); if (ok.length === 1) setBaseId(ok[0].id);
    });
  }, []);

  const run = async () => {
    if (!file?.originFileObj || !baseId) return;
    setBusy(true); setError(undefined); setRes(undefined); setSavedId(undefined);
    const body = new FormData();
    body.append("file", file.originFileObj); body.append("baseline_id", String(baseId)); body.append("price_irr_per_unit", price);
    try {
      const r = await api("/v1/enpi/monitoring", { method: "POST", body });
      if (r.status === 401) window.location.assign("/login");
      else if (r.status === 403) setError("نقش شما اجازهٔ این کار را ندارد");
      else if (r.status === 422) {
        const d = (await r.json()).detail;
        setError(typeof d === "string" ? "قیمت باید عددی بزرگ‌تر از صفر باشد"
          : `فایل برای این خط مبنا داده کافی ندارد. ستون‌ها: ${(d.columns ?? []).join("، ")}`);
      } else if (!r.ok) setError("محاسبه انجام نشد");
      else setRes(await r.json());
    } catch { setError("اتصال به سرور برقرار نشد"); } finally { setBusy(false); }
  };

  const save = async () => {
    if (!file?.originFileObj || !baseId) return;
    const body = new FormData();
    body.append("file", file.originFileObj); body.append("baseline_id", String(baseId)); body.append("price_irr_per_unit", price);
    const r = await api("/v1/enpi/monitoring/reports", { method: "POST", body });
    if (r.ok) setSavedId((await r.json()).id); else setError("گزارش ذخیره نشد");
  };

  return (
    <PageContainer title="پایش در برابر خط مبنا">
      <ProCard direction="column" gutter={[0, 16]} ghost>
        {bases.length === 0
          ? <Alert type="warning" showIcon message="خط مبنای تأییدشده‌ای وجود ندارد" description="پایش فقط با نسخهٔ تأییدشده انجام می‌شود. ابتدا در «نسخه‌های خط مبنا» یک نسخه را تأیید کنید." />
          : <ProCard>
            <Form layout="vertical" style={{ maxWidth: 560 }} onFinish={run}>
              <Form.Item label="خط مبنای تأییدشده" required>
                <Select value={baseId} onChange={setBaseId} placeholder="انتخاب"
                  options={bases.map((b) => ({ value: b.id, label: `EnPI ${b.enpi_id} · نسخه ${b.version} · ${b.target}` }))} />
              </Form.Item>
              <Form.Item label="قیمت هر واحد انرژی (ریال)" required
                extra="فرض شماست؛ مثلاً ریال به‌ازای هر kWh یا m³. در نتیجه ثبت می‌شود. جریمه و دیماند را شامل نمی‌شود.">
                <Input dir="ltr" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
              </Form.Item>
              <Form.Item label="فایل دادهٔ دورهٔ گزارش (xlsx)" required>
                <Upload.Dragger accept=".xlsx" maxCount={1} fileList={file ? [file] : []} beforeUpload={() => false}
                  onChange={(i) => setFile(i.fileList[0])} onRemove={() => setFile(undefined)}>
                  <p><InboxOutlined style={{ fontSize: 28 }} /></p><p>فایل را اینجا رها کنید</p>
                </Upload.Dragger>
              </Form.Item>
              <Button type="primary" htmlType="submit" loading={busy} disabled={!file || !baseId || !price}>محاسبهٔ انحراف</Button>
            </Form>
          </ProCard>}
        {error && <Alert type="error" showIcon message={error} />}
        {res && (<>
          <Alert showIcon type={res.totals.verdict === "saving" ? "success" : res.totals.verdict === "overuse" ? "error" : "info"}
            message={VERDICT[res.totals.verdict][0]}
            action={savedId ? <Link to="/org/value">گزارش {fa(savedId)} ذخیره شد؛ دفتر ارزش</Link> : <Button size="small" onClick={save}>ذخیرهٔ گزارش</Button>}
            description={`${fa(res.days)} روز از ${jalali(res.period[0])} تا ${jalali(res.period[1])} با نسخهٔ ${fa(res.baseline.version)} (تأییدشده توسط ${res.baseline.approved_by}). ${res.skipped_rows ? `${fa(res.skipped_rows)} ردیف ناقص کنار گذاشته شد. ` : ""}${savedId ? "گزارش ذخیره شده و تغییرناپذیر است." : "تا ذخیره نکنید چیزی ثبت نمی‌شود."}`} />
          <StatisticCard.Group>
            <StatisticCard statistic={{ title: "صرفه‌جویی (مثبت) یا اتلاف (منفی)", value: fa(res.totals.saving), description: `بازه: ${fa(res.totals.saving_low)} تا ${fa(res.totals.saving_high)}` }} />
            <StatisticCard statistic={{ title: "معادل ریالی", value: rial(res.totals.saving_irr), description: `بازه: ${rial(res.totals.saving_irr_low)} تا ${rial(res.totals.saving_irr_high)}` }} />
            <StatisticCard statistic={{ title: "درصد نسبت به مدل", value: res.totals.saving_pct == null ? "—" : `${fa(res.totals.saving_pct * 100, 1)}٪` }} />
          </StatisticCard.Group>
          <ProCard title="مجموع تجمعی صرفه‌جویی (CUSUM)"><Cusum series={res.series} /></ProCard>
          <ProTable<Alert_> headerTitle="هشدارها" search={false} options={false} pagination={false} rowKey={(a) => `${a.kind}${a.start}`}
            dataSource={res.alerts} scroll={{ x: true }} locale={{ emptyText: "هشداری نیست" }}
            columns={[
              { title: "نوع", render: (_, a) => <Tag color={a.direction === "over" ? "red" : "green"}>{a.kind === "persistent" ? "انحراف پایدار" : "خارج از کنترل"}</Tag> },
              { title: "از", render: (_, a) => jalali(a.start) }, { title: "تا", render: (_, a) => jalali(a.end) },
              { title: "روز", render: (_, a) => fa(a.days) },
              { title: "اثر ریالی", render: (_, a) => (a.cost_impact_irr > 0 ? `هزینهٔ اضافه ${rial(a.cost_impact_irr)}` : `صرفه ${rial(-a.cost_impact_irr)}`) },
            ]} />
          <Alert type="info" message="فرض‌ها" description={<ul style={{ margin: 0, paddingInlineStart: 20 }}>
            <li>قیمت: {res.assumptions.price_irr_per_unit} ریال به‌ازای هر واحد.</li>
            <li>بازه: ۱٫۹۶ × RMSE × √روز؛ خطاهای روزانه مستقل فرض شده‌اند.</li>
            <li>انحراف پایدار: CUSUM جدولی با k={fa(res.assumptions.cusum_k, 1)} و h={fa(res.assumptions.cusum_h, 1)} برابر RMSE.</li>
            <li>شامل نیست: {res.assumptions.excludes.join("، ")}.</li>
            <li>رویدادهای غیرروتین: {res.assumptions.non_routine_events_applied ? `${fa(res.events.filter((e) => e.status === "applied").length)} رویداد تأییدشده اعمال شد` : "هیچ رویداد تأییدشده‌ای اعمال نشد"}{res.assumptions.non_routine_events_pending ? ` — ${fa(res.assumptions.non_routine_events_pending)} رویداد منتظر تأیید است و اعمال نشد` : ""}.</li></ul>} />
        </>)}
      </ProCard>
    </PageContainer>
  );
}
