import { PlusOutlined } from "@ant-design/icons";
import { ModalForm, PageContainer, ProFormDatePicker, ProFormSelect, ProFormText, ProTable } from "@ant-design/pro-components";
import type { ActionType } from "@ant-design/pro-components";
import { Button, Progress, Tag, message } from "antd";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { api } from "./api";

export type Standard = { slug: string; code: string; edition: string; title_fa: string; status: string; kind: string;
  certifiable: boolean; verified: boolean; verified_on: string | null; source: string; role_fa: string; path_available: boolean };
type Row = { id: number; name: string; edition: string; goal: string; target_date: string | null; progress: { done: number; total: number } };
const JSON_H = { "Content-Type": "application/json" };

export function ProjectsPage() {
  const table = useRef<ActionType>();
  const [stds, setStds] = useState<Standard[]>([]);
  const [slug, setSlug] = useState<string>();
  useEffect(() => { api("/v1/standards").then((r) => (r.ok ? r.json() : [])).then(setStds); }, []);
  const chosen = stds.find((s) => s.slug === slug);

  return (
    <PageContainer title="پروژه‌ها" subTitle="هر پروژه به یک استاندارد خانوادهٔ ISO 50000 وصل است">
      <ProTable<Row> actionRef={table} rowKey="id" search={false} options={false} pagination={false} scroll={{ x: true }}
        request={async () => {
          const res = await api("/v1/projects");
          if (res.status === 401) window.location.assign("/login");
          return { data: res.ok ? await res.json() : [], success: res.ok };
        }}
        toolBarRender={() => [
          <ModalForm<{ name: string; standard: string; goal: string; target_date?: string }> key="new" title="پروژهٔ جدید"
            trigger={<Button type="primary" icon={<PlusOutlined />}>پروژهٔ جدید</Button>} modalProps={{ destroyOnClose: true }}
            initialValues={{ goal: "implementation" }}
            onFinish={async (v) => {
              const res = await api("/v1/projects", { method: "POST", headers: JSON_H, body: JSON.stringify({ ...v, target_date: v.target_date || null }) });
              if (res.status === 403) { message.error("فقط مدیر سامانه یا مدیر انرژی می‌تواند پروژه بسازد"); return false; }
              if (!res.ok) { message.error("پروژه ساخته نشد"); return false; }
              message.success("پروژه ساخته شد"); table.current?.reload(); return true;
            }}>
            <ProFormText name="name" label="نام پروژه" rules={[{ required: true, min: 2 }]} />
            <ProFormSelect name="standard" label="استاندارد هدف" rules={[{ required: true }]}
              fieldProps={{ onChange: (v: string) => setSlug(v), showSearch: true }}
              options={stds.map((s) => ({ value: s.slug, disabled: !s.path_available,
                label: `${s.edition}${s.path_available ? "" : " (مسیر اجرا هنوز تعریف نشده)"}` }))} />
            <ProFormSelect name="goal" label="هدف" rules={[{ required: true }]}
              extra={chosen && !chosen.certifiable ? "این استاندارد گواهی‌پذیر نیست؛ فقط پیاده‌سازی." : undefined}
              options={[{ value: "implementation", label: "پیاده‌سازی" },
                { value: "certification", label: "پیاده‌سازی و اخذ گواهینامه", disabled: !chosen?.certifiable }]} />
            <ProFormDatePicker name="target_date" label="تاریخ هدف (میلادی)" />
          </ModalForm>,
        ]}
        columns={[
          { title: "پروژه", dataIndex: "name", render: (_, r) => <Link to={`/org/projects/${r.id}`}>{r.name}</Link> },
          { title: "استاندارد", dataIndex: "edition", render: (_, r) => <span dir="ltr">{r.edition}</span> },
          { title: "هدف", dataIndex: "goal", render: (_, r) => <Tag>{r.goal === "certification" ? "گواهینامه" : "پیاده‌سازی"}</Tag> },
          { title: "پیشرفت", render: (_, r) => <Progress style={{ minWidth: 140 }} percent={Math.round((100 * r.progress.done) / r.progress.total)} size="small" /> },
        ]} />
    </PageContainer>
  );
}
