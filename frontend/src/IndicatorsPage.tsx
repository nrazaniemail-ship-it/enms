import { InboxOutlined } from "@ant-design/icons";
import { PageContainer, ProCard, ProTable, StatisticCard } from "@ant-design/pro-components";
import { Alert, Button, Form, Select, Tag, Upload } from "antd";
import type { UploadFile } from "antd";
import { useEffect, useState } from "react";
import { api } from "./api";

type Baseline = { id: number; enpi_id: number; version: number; status: string; target: string };
type Row = { period: string; start: string; end: string; days: number; partial: boolean; actual: number; expected: number; denominator: number;
  simple_ratio: number | null; expected_ratio: number | null; performance_index: number | null };
type Result = { target: string; denominator: string; days: number; skipped_rows: number; rows: Row[]; notes: string[]; events: { status: string }[];
  totals: { simple_ratio: number | null; expected_ratio: number | null; performance_index: number | null } };
const DENOM = { slab_t: "تناژ تختال شارژشده (t)", plate_t: "تناژ ورق تولیدی (t)", mill_run_h: "ساعت کار نورد (h)", hold_h: "ساعت نگه‌داشت کوره (h)" };
const fa = (v: number | null, d = 2) => (v == null ? "—" : v.toLocaleString("fa-IR", { maximumFractionDigits: d }));
const jalali = (iso: string) => new Intl.DateTimeFormat("fa-IR-u-ca-persian", { timeZone: "UTC" }).format(new Date(iso));
const idx = (v: number | null) => (v == null ? <span>—</span> : <Tag color={v < 0.98 ? "green" : v > 1.02 ? "red" : "default"}>{fa(v, 3)}</Tag>);

export function IndicatorsPage() {
  const [bases, setBases] = useState<Baseline[]>([]);
  const [baseId, setBaseId] = useState<number>();
  const [denom, setDenom] = useState("slab_t");
  const [period, setPeriod] = useState("month");
  const [file, setFile] = useState<UploadFile>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [res, setRes] = useState<Result>();
  useEffect(() => {
    api("/v1/enpi/baselines").then((r) => (r.ok ? r.json() : [])).then((all: Baseline[]) => {
      const ok = all.filter((b) => b.status === "approved"); setBases(ok); if (ok.length === 1) setBaseId(ok[0].id);
    });
  }, []);

  const run = async () => {
    if (!file?.originFileObj || !baseId) return;
    setBusy(true); setError(undefined); setRes(undefined);
    const body = new FormData();
    body.append("file", file.originFileObj); body.append("baseline_id", String(baseId)); body.append("denominator", denom); body.append("period", period);
    try {
      const r = await api("/v1/enpi/indicators", { method: "POST", body });
      if (r.status === 401) window.location.assign("/login");
      else if (r.status === 422) {
        const d = (await r.json()).detail;
        setError(d?.columns?.length ? `ستون‌های بدون داده یا ناموجود: ${d.columns.join("، ")}` : "مقدارها را کنترل کنید (مخرج نباید خودِ مصرف هدف باشد)");
      } else if (!r.ok) setError("محاسبه انجام نشد");
      else setRes(await r.json());
    } catch { setError("اتصال به سرور برقرار نشد"); } finally { setBusy(false); }
  };

  return (
    <PageContainer title="شاخص‌های عملکرد انرژی (سه شکل)">
      <ProCard direction="column" gutter={[0, 16]} ghost>
        {bases.length === 0
          ? <Alert type="warning" showIcon message="خط مبنای تأییدشده‌ای وجود ندارد" description="ابتدا در «نسخه‌های خط مبنا» یک نسخه را تأیید کنید." />
          : <ProCard>
            <Form layout="vertical" style={{ maxWidth: 560 }} onFinish={run}>
              <Form.Item label="خط مبنای تأییدشده" required><Select value={baseId} onChange={setBaseId} placeholder="انتخاب"
                options={bases.map((b) => ({ value: b.id, label: `EnPI ${b.enpi_id} · نسخه ${b.version} · ${b.target}` }))} /></Form.Item>
              <Form.Item label="مخرج نسبت (مثلاً تناژ تولید)" required><Select value={denom} onChange={setDenom}
                options={Object.entries(DENOM).map(([value, label]) => ({ value, label }))} /></Form.Item>
              <Form.Item label="دوره"><Select value={period} onChange={setPeriod} options={[{ value: "month", label: "ماهانه (ماه میلادی)" }, { value: "week", label: "هفتگی (دوشنبه تا یکشنبه)" }]} /></Form.Item>
              <Form.Item label="فایل دادهٔ روزانه (xlsx)" required>
                <Upload.Dragger accept=".xlsx" maxCount={1} fileList={file ? [file] : []} beforeUpload={() => false} onChange={(i) => setFile(i.fileList[0])} onRemove={() => setFile(undefined)}>
                  <p><InboxOutlined style={{ fontSize: 28 }} /></p><p>فایل را اینجا رها کنید</p></Upload.Dragger>
              </Form.Item>
              <Button type="primary" htmlType="submit" loading={busy} disabled={!file || !baseId}>محاسبه</Button>
            </Form>
          </ProCard>}
        {error && <Alert type="error" showIcon message={error} />}
        {res && (<>
          <Alert type="info" showIcon message="کدام عدد را به چه کسی نشان دهیم؟"
            description="نسبت ساده برای ارتباط است ولی با تغییر بار تولید، حتی بدون تغییر کارایی، بالا و پایین می‌رود. «شاخص عملکرد» (واقعی ÷ مورد انتظار مدل) معیار تعدیل‌شده برای قضاوت است: کمتر از ۱ یعنی کمتر از انتظار مدل مصرف شده." />
          <StatisticCard.Group>
            <StatisticCard statistic={{ title: `نسبت ساده (${res.target} ÷ ${res.denominator})`, value: fa(res.totals.simple_ratio, 3) }} />
            <StatisticCard statistic={{ title: "نسبت مورد انتظار مدل", value: fa(res.totals.expected_ratio, 3) }} />
            <StatisticCard statistic={{ title: "شاخص عملکرد (واقعی ÷ مورد انتظار)", value: fa(res.totals.performance_index, 3) }} />
          </StatisticCard.Group>
          <ProTable<Row> headerTitle={`${fa(res.days, 0)} روز؛ ${fa(res.skipped_rows, 0)} ردیف ناقص کنار گذاشته شد؛ ${fa(res.events.filter((e) => e.status === "applied").length, 0)} رویداد تأییدشده اعمال شد`}
            search={false} options={false} pagination={false} rowKey="period" dataSource={res.rows} scroll={{ x: true }}
            columns={[
              { title: "دوره", render: (_, r) => <>{jalali(r.start)} تا {jalali(r.end)} {r.partial && <Tag color="orange">ناقص</Tag>}</> },
              { title: "روز", render: (_, r) => fa(r.days, 0) }, { title: "مصرف واقعی", render: (_, r) => fa(r.actual, 0) },
              { title: "مورد انتظار", render: (_, r) => fa(r.expected, 0) }, { title: "مخرج", render: (_, r) => fa(r.denominator, 0) },
              { title: "نسبت ساده", render: (_, r) => fa(r.simple_ratio, 3) }, { title: "نسبت مورد انتظار", render: (_, r) => fa(r.expected_ratio, 3) },
              { title: "شاخص عملکرد", render: (_, r) => idx(r.performance_index) }]} />
          <Alert type="info" message="روش محاسبه" description={<ul style={{ margin: 0, paddingInlineStart: 20 }}>{res.notes.map((n) => <li key={n}>{n}</li>)}</ul>} />
        </>)}
      </ProCard>
    </PageContainer>
  );
}
