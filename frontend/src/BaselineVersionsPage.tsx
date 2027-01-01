import { PageContainer, ProTable } from "@ant-design/pro-components";
import type { ActionType } from "@ant-design/pro-components";
import { useGetIdentity } from "@refinedev/core";
import { Button, Popconfirm, Tag, message } from "antd";
import { useRef } from "react";
import { api } from "./api";

type Row = { id: number; enpi_id: number; version: number; status: string; target: string; period_start: string;
  period_end: string; n_obs: number; adj_r2: number | null; cv_rmse: number | null; created_by: string | null; approved_by: string | null };
const STATUS: Record<string, [string, string]> = { validated: ["منتظر تأیید", "blue"], approved: ["تأییدشده", "green"],
  superseded: ["جایگزین‌شده", "default"], rejected: ["ردشده", "red"], draft: ["پیش‌نویس", "default"] };
const fa = (v: number | null, d = 3) => (v == null ? "—" : v.toLocaleString("fa-IR", { maximumFractionDigits: d }));
const jalali = (iso: string) => new Intl.DateTimeFormat("fa-IR-u-ca-persian", { timeZone: "UTC" }).format(new Date(iso));

export function BaselineVersionsPage() {
  const table = useRef<ActionType | undefined>(undefined);
  const { data: me } = useGetIdentity<{ role: string; username: string }>();
  const canApprove = me?.role === "admin" || me?.role === "energy_manager";
  const approve = async (id: number) => {
    const res = await api(`/v1/enpi/baselines/${id}/approve`, { method: "POST" });
    if (res.ok) message.success("تأیید شد؛ نسخهٔ تأییدشدهٔ قبلی جایگزین شد");
    else if (res.status === 403) message.error((await res.json()).detail === "separation_of_duties"
      ? "برای جداسازی وظایف، سازندهٔ نسخه نمی‌تواند خودش آن را تأیید کند؛ همکار دیگری باید تأیید کند"
      : "فقط مدیر انرژی یا مدیر سامانه می‌تواند تأیید کند");
    else message.error("تأیید نشد");
    table.current?.reload();
  };
  return (
    <PageContainer title="نسخه‌های خط مبنا">
      <ProTable<Row> actionRef={table} rowKey="id" search={false} options={false} pagination={false} scroll={{ x: true }}
        request={async () => {
          const res = await api("/v1/enpi/baselines");
          if (res.status === 401) window.location.assign("/login");
          return { data: res.ok ? await res.json() : [], success: res.ok };
        }}
        columns={[
          { title: "EnPI", dataIndex: "enpi_id" }, { title: "نسخه", dataIndex: "version", render: (_, r) => fa(r.version, 0) },
          { title: "هدف", dataIndex: "target", render: (_, r) => <span dir="ltr">{r.target}</span> },
          { title: "دورهٔ مبنا", render: (_, r) => `${jalali(r.period_start)} تا ${jalali(r.period_end)}` },
          { title: "مشاهدات", render: (_, r) => fa(r.n_obs, 0) },
          { title: "R² تعدیل‌شده", render: (_, r) => fa(r.adj_r2) },
          { title: "CV(RMSE)", render: (_, r) => (r.cv_rmse == null ? "—" : `${fa(r.cv_rmse * 100, 2)}٪`) },
          { title: "ایجاد / تأیید", render: (_, r) => `${r.created_by ?? "—"} / ${r.approved_by ?? "—"}` },
          { title: "وضعیت", render: (_, r) => <Tag color={STATUS[r.status]?.[1]}>{STATUS[r.status]?.[0] ?? r.status}</Tag> },
          { title: "اقدام", render: (_, r) => r.status === "validated" && canApprove && r.created_by !== me?.username && (
            <Popconfirm title="این نسخه به‌عنوان خط مبنای رسمی تأیید شود؟" okText="تأیید" cancelText="انصراف" onConfirm={() => approve(r.id)}>
              <Button size="small" type="primary">تأیید</Button></Popconfirm>) },
        ]} />
    </PageContainer>
  );
}
