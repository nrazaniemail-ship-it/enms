import { ProCard } from "@ant-design/pro-components";
import { useGetIdentity } from "@refinedev/core";
import { Alert, Button, Space, Table, Tag, message } from "antd";
import { useCallback, useEffect, useState } from "react";
import { api } from "./api";

type Pack = { id: number; digest: string; integrity_ok: boolean; signature_status: string; created_by: string; created_at: string;
  findings: { major: number; warning: number; info: number } };
const SIG: Record<string, [string, string]> = { valid: ["امضای معتبر", "green"], unsigned: ["امضا نشده", "default"],
  invalid: ["امضا نامعتبر", "red"], unknown_key: ["کلید ناشناس", "orange"] };
const fa = (n: number) => n.toLocaleString("fa-IR");
const when = (iso: string) => new Intl.DateTimeFormat("fa-IR-u-ca-persian", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso + "Z"));

export function AuditPacks({ projectId }: { projectId: number }) {
  const { data: me } = useGetIdentity<{ role: string }>();
  const canMake = me?.role === "admin" || me?.role === "energy_manager";
  const [rows, setRows] = useState<Pack[]>([]);
  const [busy, setBusy] = useState(false);
  const [keyOk, setKeyOk] = useState(true);
  const load = useCallback(() => { api(`/v1/projects/${projectId}/audit-packs`).then((r) => (r.ok ? r.json() : [])).then(setRows); }, [projectId]);
  useEffect(load, [load]);
  useEffect(() => { api("/v1/signing-key").then((r) => (r.ok ? r.json() : undefined)).then((d) => d && setKeyOk(d.configured)); }, []);

  const make = async () => {
    setBusy(true);
    const res = await api(`/v1/projects/${projectId}/audit-packs`, { method: "POST" });
    setBusy(false);
    if (res.status === 403) message.error("فقط مدیر انرژی یا مدیر سامانه می‌تواند بسته بسازد");
    else if (!res.ok) message.error("بسته ساخته نشد");
    else { message.success("بسته ساخته و با هش مهر شد"); load(); window.open(`/v1/audit-packs/${(await res.json()).id}/html`, "_blank"); }
  };

  return (
    <ProCard title="بستهٔ آمادگی ممیزی" headerBordered extra={canMake && <Button type="primary" loading={busy} onClick={make}>ساخت بستهٔ جدید</Button>}>
      <p style={{ marginTop: 0 }}>هر بسته عکس تغییرناپذیرِ سوابق این پروژه در همان لحظه است (گام‌ها، شواهد، کارکننده و بسته‌کننده، سیاست جداسازی وظایف، نسخه‌های خط مبنا)
        و با هش مهر می‌شود. برای PDF، بسته را باز و از مرورگر «ذخیره به‌صورت PDF» را بزنید. بسته فقط ثبت‌ها را گزارش می‌کند و بیانیهٔ انطباق نیست.</p>
      {!keyOk && <Alert type="warning" showIcon style={{ marginBottom: 12 }} message="کلید امضا تنظیم نشده؛ بسته‌ها بدون امضا ساخته می‌شوند"
        description="هش فقط نشان می‌دهد محتوا تغییر نکرده؛ کسی که به پایگاه داده دسترسی دارد می‌تواند محتوا و هش را با هم عوض کند. برای مقاومت در برابر آن، EMP_SIGNING_KEY را در Secret استقرار بگذارید." />}
      <Table<Pack> size="small" rowKey="id" pagination={false} dataSource={rows} locale={{ emptyText: "هنوز بسته‌ای ساخته نشده" }} scroll={{ x: true }}
        columns={[
          { title: "شماره", dataIndex: "id", render: (v) => fa(v) },
          { title: "زمان", render: (_, r) => when(r.created_at) },
          { title: "تهیه‌کننده", dataIndex: "created_by" },
          { title: "یافته‌ها", render: (_, r) => (
            <Space size={4}><Tag color="red">مهم {fa(r.findings.major)}</Tag><Tag color="orange">هشدار {fa(r.findings.warning)}</Tag><Tag>اطلاع {fa(r.findings.info)}</Tag></Space>) },
          { title: "مهر", render: (_, r) => (r.integrity_ok ? <Tag color="green"><span dir="ltr">{r.digest.slice(0, 12)}</span></Tag> : <Tag color="red">دستکاری‌شده</Tag>) },
          { title: "امضا", render: (_, r) => <Tag color={SIG[r.signature_status]?.[1]}>{SIG[r.signature_status]?.[0] ?? r.signature_status}</Tag> },
          { title: "", render: (_, r) => <Space><a href={`/v1/audit-packs/${r.id}/html`} target="_blank" rel="noreferrer">باز کردن و چاپ</a>
            <a href={`/v1/audit-packs/${r.id}/export`}>بستهٔ امضاشده (JSON)</a></Space> },
        ]} />
    </ProCard>
  );
}
