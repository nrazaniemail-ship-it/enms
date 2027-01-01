import { PlusOutlined } from "@ant-design/icons";
import { ModalForm, PageContainer, ProFormDigit, ProFormSelect, ProFormText, ProFormTextArea, ProTable, StatisticCard } from "@ant-design/pro-components";
import type { ActionType } from "@ant-design/pro-components";
import { useGetIdentity } from "@refinedev/core";
import { Alert, Button, Popconfirm, Space, Tag, message } from "antd";
import { useEffect, useRef, useState } from "react";
import { api } from "./api";

type Entry = { id: number; title: string; basis: string; status: string; amount_irr_month: number; realized_irr: number | null;
  realized_best_irr: number | null; realized_days: number | null; created_by: string; validated_by: string | null; realized_by: string | null };
type Bucket = { count: number; estimate_irr_month: number; realized_irr: number; realized_best_irr: number };
type Summary = { identified: Bucket; validated: Bucket; realized: Bucket };
type Report = { id: number; verdict: string; period_start: string; period_end: string; days: number; saving_irr_low: number; saving_irr: number };
const fa = (v: number) => v.toLocaleString("fa-IR");
const rial = (v: number | null) => (v == null ? "—" : `${fa(v)} ریال`);
const jalali = (iso: string) => new Intl.DateTimeFormat("fa-IR-u-ca-persian", { timeZone: "UTC" }).format(new Date(iso));
const ST: Record<string, [string, string]> = { identified: ["شناسایی‌شده", "default"], validated: ["تأییدشده", "blue"], realized: ["محقق‌شده", "green"] };
const JSON_H = { "Content-Type": "application/json" };

export function ValuePage() {
  const table = useRef<ActionType | undefined>(undefined);
  const { data: me } = useGetIdentity<{ role: string }>();
  const canApprove = me?.role === "admin" || me?.role === "energy_manager";
  const [sum, setSum] = useState<Summary>();
  const [reports, setReports] = useState<Report[]>([]);
  const load = () => {
    api("/v1/value/summary").then((r) => (r.ok ? r.json() : undefined)).then(setSum);
    api("/v1/enpi/monitoring/reports").then((r) => (r.ok ? r.json() : [])).then((all: Report[]) => setReports(all.filter((x) => x.verdict === "saving")));
    table.current?.reload();
  };
  useEffect(load, []);

  const act = async (path: string, body?: object) => {
    const res = await api(path, { method: "POST", headers: JSON_H, body: body ? JSON.stringify(body) : undefined });
    if (res.status === 409) message.error((await res.json()).detail?.includes("overlap") ? "دورهٔ این گزارش با صرفه‌جویی محقق‌شدهٔ دیگری روی همین خط مبنا هم‌پوشانی دارد؛ دوبار شمرده می‌شد" : "این تغییر وضعیت مجاز نیست");
    else if (res.status === 422) message.error("فقط صرفه‌جویی معنی‌دار از نظر آماری قابل ثبت به‌عنوان محقق‌شده است");
    else if (res.status === 403) message.error((await res.json()).detail === "separation_of_duties"
      ? "جداسازی وظایف: ثبت‌کنندهٔ برآورد یا سازندهٔ گزارش نمی‌تواند همان را تأیید یا محقق کند"
      : "فقط مدیر انرژی یا مدیر سامانه");
    else if (!res.ok) message.error("انجام نشد");
    else { message.success("ثبت شد"); load(); return true; }
    return false;
  };

  return (
    <PageContainer title="دفتر ارزش">
      <Alert type="info" showIcon style={{ marginBottom: 16 }} message="محقق‌شده کران پایین بازهٔ ۹۵٪ است، نه بهترین برآورد"
        description="برآوردهای ماهانه ممکن است هم‌پوشانی داشته باشند و جمع نهایی نیستند. یک گزارش یا دورهٔ هم‌پوشان فقط یک‌بار محقق‌شده حساب می‌شود." />
      {sum && (
        <StatisticCard.Group style={{ marginBottom: 16 }}>
          <StatisticCard statistic={{ title: "شناسایی‌شده (ماهانه)", value: rial(sum.identified.estimate_irr_month), description: `${fa(sum.identified.count)} مورد` }} />
          <StatisticCard statistic={{ title: "تأییدشده (ماهانه)", value: rial(sum.validated.estimate_irr_month), description: `${fa(sum.validated.count)} مورد` }} />
          <StatisticCard statistic={{ title: "محقق‌شده (کران پایین)", value: rial(sum.realized.realized_irr), description: `بهترین برآورد ${rial(sum.realized.realized_best_irr)} · ${fa(sum.realized.count)} مورد` }} />
        </StatisticCard.Group>
      )}
      <ProTable<Entry> actionRef={table} rowKey="id" search={false} options={false} pagination={false} scroll={{ x: true }}
        request={async () => {
          const res = await api("/v1/value/entries");
          if (res.status === 401) window.location.assign("/login");
          return { data: res.ok ? await res.json() : [], success: res.ok };
        }}
        toolBarRender={() => [
          <ModalForm<{ title: string; basis: string; amount_irr_month: number }> key="new" title="برآورد جدید"
            trigger={<Button type="primary" icon={<PlusOutlined />}>برآورد جدید</Button>} modalProps={{ destroyOnClose: true }}
            onFinish={async (v) => (await act("/v1/value/entries", v)) }>
            <ProFormText name="title" label="عنوان" rules={[{ required: true, min: 2 }]} />
            <ProFormTextArea name="basis" label="مبنای برآورد (چگونه محاسبه شد؟)" rules={[{ required: true, min: 10, message: "حداقل ۱۰ نویسه" }]} />
            <ProFormDigit name="amount_irr_month" label="برآورد ماهانه (ریال)" min={1} fieldProps={{ precision: 0, controls: false }} rules={[{ required: true }]} />
          </ModalForm>,
        ]}
        columns={[
          { title: "عنوان", dataIndex: "title" },
          { title: "وضعیت", render: (_, e) => <Tag color={ST[e.status][1]}>{ST[e.status][0]}</Tag> },
          { title: "برآورد ماهانه", render: (_, e) => rial(e.amount_irr_month) },
          { title: "محقق‌شده", render: (_, e) => (e.realized_irr == null ? "—" : `${rial(e.realized_irr)} (${fa(e.realized_days ?? 0)} روز)`) },
          { title: "ثبت / تأیید / تحقق", render: (_, e) => [e.created_by, e.validated_by ?? "—", e.realized_by ?? "—"].join(" / ") },
          { title: "اقدام", render: (_, e) => canApprove && (
            <Space>
              {e.status === "identified" && <Popconfirm title="مبنای این برآورد را تأیید می‌کنید؟" okText="تأیید" cancelText="انصراف"
                onConfirm={() => act(`/v1/value/entries/${e.id}/validate`)}><Button size="small">تأیید برآورد</Button></Popconfirm>}
              {e.status === "validated" && (
                <ModalForm<{ report_id: number }> title="ثبت به‌عنوان محقق‌شده" trigger={<Button size="small" type="primary">اتصال به گزارش پایش</Button>}
                  onFinish={async (v) => act(`/v1/value/entries/${e.id}/realize`, v)}>
                  <ProFormSelect name="report_id" label="گزارش پایش دارای صرفه‌جویی معنی‌دار" rules={[{ required: true }]}
                    extra={reports.length ? undefined : "گزارشی با صرفه‌جویی معنی‌دار نیست. ابتدا در «پایش» گزارش ذخیره کنید."}
                    options={reports.map((r) => ({ value: r.id, label: `${jalali(r.period_start)} تا ${jalali(r.period_end)} · کران پایین ${rial(r.saving_irr_low)}` }))} />
                </ModalForm>)}
            </Space>) },
        ]} />
    </PageContainer>
  );
}
