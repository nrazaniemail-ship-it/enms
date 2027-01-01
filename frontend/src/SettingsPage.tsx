import { PageContainer, ProCard, ProTable } from "@ant-design/pro-components";
import type { ActionType } from "@ant-design/pro-components";
import { Alert, Button, Form, Input, Switch, message } from "antd";
import { useEffect, useRef, useState } from "react";
import { api } from "./api";

type Hist = { id: number; segregation_of_duties: boolean; previous_value: boolean; reason: string | null; changed_by: string; changed_at: string };
type Policy = { segregation_of_duties: boolean; source: string; reason: string | null; updated_by: string | null; updated_at: string | null };
const jalali = (iso: string) => new Intl.DateTimeFormat("fa-IR-u-ca-persian", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso + "Z"));

export function SettingsPage() {
  const hist = useRef<ActionType | undefined>(undefined);
  const [p, setP] = useState<Policy>();
  const [on, setOn] = useState(true);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const load = () => api("/v1/policy").then((r) => (r.ok ? r.json() : undefined)).then((d: Policy | undefined) => { setP(d); if (d) setOn(d.segregation_of_duties); });
  useEffect(() => { void load(); }, []);

  const save = async () => {
    setBusy(true);
    const res = await api("/v1/policy", { method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ segregation_of_duties: on, reason: on ? null : reason }) });
    setBusy(false);
    if (res.status === 422) message.error("برای خاموش‌کردن، دلیل (حداقل ۱۰ نویسه) لازم است");
    else if (res.status === 403) message.error("فقط مدیر سامانه می‌تواند سیاست را تغییر دهد");
    else if (!res.ok) message.error("ذخیره نشد");
    else { message.success("سیاست ذخیره و در لاگ امنیتی ثبت شد"); setReason(""); await load(); hist.current?.reload(); }
  };

  return (
    <PageContainer title="تنظیمات سازمان">
      <ProCard title="جداسازی وظایف" style={{ maxWidth: 680 }}>
        <Form layout="vertical" onFinish={save}>
          <Form.Item label="کسی که چیزی را ساخته نمی‌تواند همان را تأیید کند"
            extra="خط مبنا: سازنده ≠ تأییدکننده. دفتر ارزش: ثبت‌کنندهٔ برآورد یا سازندهٔ گزارش پایش نمی‌تواند آن را تأیید یا محقق کند.">
            <Switch checked={on} onChange={setOn} checkedChildren="روشن" unCheckedChildren="خاموش" />
          </Form.Item>
          {!on && (
            <>
              <Alert type="warning" showIcon style={{ marginBottom: 12 }} message="خاموش‌کردن ریسک ممیزی دارد"
                description="کارخانهٔ دارای یک مدیر انرژی ممکن است ناچار باشد، ولی ممیز دلیل و زمان این تصمیم را می‌خواهد. تغییر در لاگ امنیتی ثبت می‌شود." />
              <Form.Item label="دلیل (الزامی)"><Input.TextArea value={reason} onChange={(e) => setReason(e.target.value)} autoSize={{ minRows: 2 }} /></Form.Item>
            </>
          )}
          <Button type="primary" htmlType="submit" loading={busy} disabled={p?.segregation_of_duties === on && on}>ذخیره</Button>
        </Form>
        {p && <p style={{ marginTop: 16 }}>
          {p.source === "default" ? "این سازمان هنوز سیاست اختصاصی ندارد و از پیش‌فرض استقرار پیروی می‌کند."
            : `آخرین تغییر: ${p.updated_by} در ${p.updated_at ? jalali(p.updated_at) : ""}${p.reason ? ` — دلیل: ${p.reason}` : ""}`}</p>}
      </ProCard>
      <ProTable<Hist> actionRef={hist} headerTitle="تاریخچهٔ تغییر سیاست (فقط‌افزودنی)" style={{ marginTop: 16 }} rowKey="id"
        search={false} options={false} pagination={false} scroll={{ x: true }} locale={{ emptyText: "تغییری ثبت نشده" }}
        request={async () => {
          const res = await api("/v1/policy/history");
          return { data: res.ok ? await res.json() : [], success: res.ok };
        }}
        columns={[
          { title: "زمان", render: (_, h) => jalali(h.changed_at) },
          { title: "توسط", dataIndex: "changed_by" },
          { title: "تغییر", render: (_, h) => `${h.previous_value ? "روشن" : "خاموش"} ← ${h.segregation_of_duties ? "روشن" : "خاموش"}` },
          { title: "دلیل", dataIndex: "reason", render: (_, h) => h.reason ?? "—" },
        ]} />
    </PageContainer>
  );
}
