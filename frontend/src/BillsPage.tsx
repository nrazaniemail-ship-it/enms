import { PageContainer, ProTable, StatisticCard } from "@ant-design/pro-components";
import { Button, Descriptions, Drawer, Empty, Spin, Tag } from "antd";
import { useEffect, useState } from "react";
import { api } from "./api";

type Row = { id: number; carrier: string; subscriber: string; period_start: string; period_end: string;
  total_irr: string; status: string; billing_days: number; est_saving_irr_month: string };
type Detail = { validations: { rule_code: string; passed: boolean; severity: string }[];
  recommendations: { title: string; rationale: string; est_saving_irr_month: string | null; confidence: string;
    assumptions: Record<string, unknown> }[] };

const fa = (v: string | number | null) => (v == null ? "—" : Number(v).toLocaleString("fa-IR"));
const rial = (v: string | number | null) => (v == null ? "—" : `${fa(v)} ریال`);
const jalali = (iso: string) => new Intl.DateTimeFormat("fa-IR-u-ca-persian", { timeZone: "UTC" }).format(new Date(iso));
const CARRIER: Record<string, string> = { electricity: "برق", gas: "گاز", water: "آب" };

function BillDetail({ id }: { id: number }) {
  const [d, setD] = useState<Detail>();
  useEffect(() => { setD(undefined); api(`/v1/bills/${id}`).then((r) => r.json()).then(setD); }, [id]);
  if (!d) return <Spin />;
  const failed = d.validations.filter((v) => !v.passed);
  return (
    <>
      <h4>کنترل‌های ناموفق</h4>
      {failed.length ? failed.map((v) => (
        <Tag key={v.rule_code} color={v.severity === "block" ? "red" : "orange"}>{v.rule_code}</Tag>
      )) : <Tag color="green">همهٔ کنترل‌ها موفق</Tag>}
      <h4 style={{ marginTop: 24 }}>پیشنهادها (برآورد، نه قطعی)</h4>
      {d.recommendations.length === 0 && <Empty description="پیشنهادی برای این قبض نیست" />}
      {d.recommendations.map((r) => (
        <Descriptions key={r.title} bordered size="small" column={1} style={{ marginBottom: 16 }} title={r.title}>
          <Descriptions.Item label="صرفه‌جویی ماهانه">{rial(r.est_saving_irr_month)}</Descriptions.Item>
          <Descriptions.Item label="اطمینان">{r.confidence}</Descriptions.Item>
          <Descriptions.Item label="دلیل">{r.rationale}</Descriptions.Item>
          {Object.entries(r.assumptions).map(([k, v]) => (
            <Descriptions.Item key={k} label={`فرض: ${k}`}><span dir="ltr">{String(v)}</span></Descriptions.Item>
          ))}
        </Descriptions>
      ))}
    </>
  );
}

export function BillsPage() {
  const [open, setOpen] = useState<number>();
  const [stats, setStats] = useState({ total: 0, review: 0 });
  return (
    <PageContainer title="قبض‌ها" extra={<Button type="primary" href="/org/bills/new">ثبت قبض</Button>}>
      <StatisticCard.Group style={{ marginBottom: 16 }}>
        <StatisticCard statistic={{ title: "کل قبض‌ها", value: fa(stats.total) }} />
        <StatisticCard statistic={{ title: "نیازمند بازبینی (در این صفحه)", value: fa(stats.review) }} />
      </StatisticCard.Group>
      <ProTable<Row> rowKey="id" search={false} options={false} scroll={{ x: true }}
        request={async ({ current = 1, pageSize = 20 }) => {
          const res = await api(`/v1/bills?offset=${(current - 1) * pageSize}&limit=${pageSize}`);
          if (res.status === 401) window.location.assign("/login");
          const data: Row[] = res.ok ? await res.json() : [];
          setStats({ total: Number(res.headers.get("X-Total-Count") ?? 0), review: data.filter((b) => b.status !== "approved").length });
          return { data, success: res.ok, total: Number(res.headers.get("X-Total-Count") ?? 0) };
        }}
        onRow={(r) => ({ onClick: () => setOpen(r.id), style: { cursor: "pointer" } })}
        columns={[
          { title: "حامل", dataIndex: "carrier", render: (_, r) => CARRIER[r.carrier] ?? r.carrier },
          { title: "اشتراک", dataIndex: "subscriber" },
          { title: "دوره", render: (_, r) => `${jalali(r.period_start)} تا ${jalali(r.period_end)}` },
          { title: "مبلغ", dataIndex: "total_irr", render: (_, r) => rial(r.total_irr) },
          { title: "صرفه‌جویی ماهانه (برآورد)", render: (_, r) => (Number(r.est_saving_irr_month) ? rial(r.est_saving_irr_month) : "—") },
          { title: "وضعیت", dataIndex: "status", render: (_, r) =>
            <Tag color={r.status === "approved" ? "green" : "orange"}>{r.status === "approved" ? "تأییدشده" : "نیازمند بازبینی"}</Tag> },
        ]} />
      <Drawer open={open !== undefined} onClose={() => setOpen(undefined)} width={520} title="جزئیات قبض">
        {open !== undefined && <BillDetail id={open} />}
      </Drawer>
    </PageContainer>
  );
}
