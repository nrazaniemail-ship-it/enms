import { MinusCircleOutlined, PlusOutlined } from "@ant-design/icons";
import { PageContainer, ProCard } from "@ant-design/pro-components";
import { Alert, AutoComplete, Button, DatePicker, Form, Input, InputNumber, Select, Space, Tag } from "antd";
import type { Dayjs } from "dayjs";
import { useState } from "react";
import { Link } from "react-router";
import { api } from "./api";

type Line = { line_code: string; quantity?: string; unit_price_irr?: string; amount_irr?: string };
type Values = { carrier: string; subscriber_id: string; contract_demand_kw?: string; max_demand_kw?: string;
  period: [Dayjs, Dayjs]; reading_type?: string; consumption_qty?: string; consumption_unit?: string;
  total_irr: string; arrears_irr?: string; lines: Line[] };
type Result = { id: number; status: string; validations: { rule_code: string; passed: boolean; severity: string }[];
  recommendations: { title: string; est_saving_irr_month: string | null }[] };

const CODES = ["ENERGY_PEAK", "ENERGY_LOW", "PF_ADJ", "TAX", "OTHER"].map((value) => ({ value }));
const jalali = (d: Dayjs) => new Intl.DateTimeFormat("fa-IR-u-ca-persian").format(d.toDate());
const money = { stringMode: true, style: { width: "100%" }, controls: false, min: "0" } as const;

export function BillFormPage() {
  const [form] = Form.useForm<Values>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [result, setResult] = useState<Result>();
  const period = Form.useWatch("period", form);

  const submit = async (v: Values) => {
    setBusy(true); setError(undefined); setResult(undefined);
    const [start, end] = v.period;
    const clean = (o: object) => Object.fromEntries(Object.entries(o).filter(([, x]) => x != null && x !== ""));
    const body = clean({
      ...v, period: undefined, period_start: start.format("YYYY-MM-DD"), period_end: end.format("YYYY-MM-DD"),
      period_start_jalali: jalali(start), period_end_jalali: jalali(end),
      lines: (v.lines ?? []).map(clean),
    });
    try {
      const res = await api("/v1/bills", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (res.status === 401) window.location.assign("/login");
      else if (res.status === 403) setError("نقش شما اجازهٔ ثبت قبض ندارد");
      else if (!res.ok) setError("قبض ثبت نشد. مقدارهای واردشده را کنترل کنید.");
      else setResult(await res.json());
    } catch { setError("اتصال به سرور برقرار نشد"); }
    finally { setBusy(false); }
  };

  return (
    <PageContainer title="ثبت قبض">
      <ProCard direction="column" gutter={[0, 16]} ghost>
        {error && <Alert type="error" showIcon message={error} />}
        {result && (
          <Alert showIcon type={result.status === "approved" ? "success" : "warning"}
            message={result.status === "approved" ? "قبض ثبت و تأیید شد" : "قبض ثبت شد، ولی نیازمند بازبینی است"}
            description={<>
              {result.validations.filter((x) => !x.passed).map((x) => <Tag key={x.rule_code} color={x.severity === "block" ? "red" : "orange"}>{x.rule_code}</Tag>)}
              {result.recommendations.length > 0 && <div>{result.recommendations.length.toLocaleString("fa-IR")} پیشنهاد صادر شد.</div>}
              <Link to="/org/bills">مشاهده در فهرست قبض‌ها</Link>
            </>} />
        )}
        <ProCard>
          <Form<Values> form={form} layout="vertical" onFinish={submit} disabled={busy}
            initialValues={{ carrier: "electricity", lines: [{}] }} style={{ maxWidth: 720 }}>
            <Space wrap align="start">
              <Form.Item label="حامل" name="carrier" rules={[{ required: true }]}>
                <Select style={{ width: 120 }} options={[{ value: "electricity", label: "برق" }, { value: "gas", label: "گاز" }, { value: "water", label: "آب" }]} />
              </Form.Item>
              <Form.Item label="شمارهٔ اشتراک" name="subscriber_id" rules={[{ required: true, message: "لازم است" }]}>
                <Input dir="ltr" autoComplete="off" />
              </Form.Item>
              <Form.Item label="دورهٔ قبض (تاریخ میلادی)" name="period" rules={[{ required: true, message: "لازم است" }]}
                extra={period ? `${jalali(period[0])} تا ${jalali(period[1])}` : "معادل شمسی پس از انتخاب نمایش داده می‌شود"}>
                <DatePicker.RangePicker />
              </Form.Item>
            </Space>
            <Space wrap align="start">
              <Form.Item label="قدرت قراردادی (kW)" name="contract_demand_kw"><InputNumber {...money} /></Form.Item>
              <Form.Item label="دیماند ثبت‌شده (kW)" name="max_demand_kw"><InputNumber {...money} /></Form.Item>
              <Form.Item label="نوع قرائت" name="reading_type">
                <Select allowClear style={{ width: 140 }} options={[{ value: "actual", label: "واقعی" }, { value: "estimated", label: "علی‌الحساب" }, { value: "unknown", label: "نامشخص" }]} />
              </Form.Item>
            </Space>
            <Space wrap align="start">
              <Form.Item label="مصرف" name="consumption_qty"><InputNumber {...money} /></Form.Item>
              <Form.Item label="واحد مصرف" name="consumption_unit"><Input dir="ltr" placeholder="kWh" style={{ width: 100 }} /></Form.Item>
              <Form.Item label="مبلغ کل (ریال)" name="total_irr" rules={[{ required: true, message: "لازم است" }]}><InputNumber {...money} /></Form.Item>
              <Form.Item label="بدهی قبلی (ریال)" name="arrears_irr"><InputNumber {...money} /></Form.Item>
            </Space>
            <Form.List name="lines">
              {(fields, { add, remove }) => (
                <>
                  <h4>ردیف‌های قبض</h4>
                  {fields.map((f) => (
                    <Space key={f.key} wrap align="baseline">
                      <Form.Item name={[f.name, "line_code"]} rules={[{ required: true, message: "کد ردیف" }]}>
                        <AutoComplete options={CODES} placeholder="کد ردیف" style={{ width: 150 }} />
                      </Form.Item>
                      <Form.Item name={[f.name, "quantity"]}><InputNumber {...money} placeholder="مقدار" /></Form.Item>
                      <Form.Item name={[f.name, "unit_price_irr"]}><InputNumber {...money} placeholder="نرخ واحد" /></Form.Item>
                      <Form.Item name={[f.name, "amount_irr"]}><InputNumber {...money} placeholder="مبلغ (ریال)" /></Form.Item>
                      <MinusCircleOutlined aria-label="حذف ردیف" onClick={() => remove(f.name)} />
                    </Space>
                  ))}
                  <Button type="dashed" icon={<PlusOutlined />} onClick={() => add({})} block>افزودن ردیف</Button>
                </>
              )}
            </Form.List>
            <Button type="primary" htmlType="submit" loading={busy} style={{ marginTop: 24 }}>ثبت و کنترل قبض</Button>
          </Form>
        </ProCard>
      </ProCard>
    </PageContainer>
  );
}
