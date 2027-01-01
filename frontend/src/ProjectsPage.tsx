import { PlusOutlined } from "@ant-design/icons";
import { ModalForm, PageContainer, ProFormDatePicker, ProFormSelect, ProFormText, ProTable } from "@ant-design/pro-components";
import { useCreate, useList } from "@refinedev/core";
import { Button, Progress, Tag, message } from "antd";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";

export type Standard = { slug: string; code: string; edition: string; title_fa: string; status: string; kind: string;
  certifiable: boolean; verified: boolean; verified_on: string | null; source: string; role_fa: string; path_available: boolean; path_level: "detailed" | "starter" | "unavailable" };
type Row = { id: number; name: string; standard: string; edition: string; goal: string; target_date: string | null; progress: { done: number; total: number } };

export function ProjectsPage() {
  const [searchParams] = useSearchParams();
  const [slug, setSlug] = useState<string | undefined>(() => searchParams.get("standard") ?? undefined);
  const { result: standardsResult } = useList<Standard>({ resource: "standards", pagination: { mode: "off" } });
  const { result: projectsResult, query: projectsQuery } = useList<Row>({ resource: "projects", pagination: { mode: "off" } });
  const { mutation: createProject } = useCreate<Row>();
  const stds = standardsResult.data ?? [];
  const chosen = stds.find((s) => s.slug === slug);
  const standardName = (value: string) => stds.find((s) => s.slug === value)?.code ?? value.toUpperCase().replaceAll("-", " ");

  return (
    <PageContainer title="پروژه‌ها" subTitle="هر پروژه به یک استاندارد خانوادهٔ ISO 50000 وصل است">
      <ProTable<Row> rowKey="id" dataSource={projectsResult.data ?? []} loading={projectsQuery.isLoading} search={{ labelWidth: "auto" }} options={false} pagination={{ pageSize: 10, showSizeChanger: true }} scroll={{ x: true }}
        toolBarRender={() => [
          <ModalForm<{ name: string; standard: string; goal: string; target_date?: string }> key="new" title="پروژهٔ جدید"
            trigger={<Button type="primary" icon={<PlusOutlined />}>پروژهٔ جدید</Button>} modalProps={{ destroyOnClose: true }}
            initialValues={{ goal: "implementation", standard: searchParams.get("standard") ?? undefined }}
            onFinish={async (v) => {
              try {
                await createProject.mutateAsync({
                  resource: "projects",
                  values: { ...v, target_date: v.target_date || null },
                });
                message.success("پروژه ساخته شد");
                await projectsQuery.refetch();
                return true;
              } catch (error) {
                const status = (error as { statusCode?: number }).statusCode;
                message.error(status === 403
                  ? "فقط مدیر سامانه یا مدیر انرژی می‌تواند پروژه بسازد"
                  : "پروژه ساخته نشد");
                return false;
              }
            }}>
            <ProFormText name="name" label="نام پروژه" rules={[{ required: true, min: 2 }]} />
            <ProFormSelect name="standard" label="استاندارد هدف" rules={[{ required: true }]}
              extra="استانداردهای دارای بسته تفصیلی یا بسته آغازین قابل انتخاب‌اند؛ اسناد مرجع/پیش‌نویس خارج از دامنه پروژه اجرایی غیرفعال‌اند."
              fieldProps={{ onChange: (v: string) => setSlug(v), showSearch: true }}
              options={stds.map((s) => ({ value: s.slug, disabled: !s.path_available,
                label: `${s.code} — ${s.edition}${s.path_level === "starter" ? " · بسته آغازین" : s.path_level === "detailed" ? " · بسته تفصیلی" : " · خارج از دامنه اجرای باشگاه"}` }))} />
            <ProFormSelect name="goal" label="هدف" rules={[{ required: true }]}
              extra={chosen && !chosen.certifiable ? "این استاندارد گواهی‌پذیر نیست؛ فقط پیاده‌سازی." : undefined}
              options={[{ value: "implementation", label: "پیاده‌سازی" },
                { value: "certification", label: "پیاده‌سازی و اخذ گواهینامه", disabled: !chosen?.certifiable }]} />
            <ProFormDatePicker name="target_date" label="تاریخ هدف (میلادی)" />
          </ModalForm>,
        ]}
        columns={[
          { title: "پروژه", dataIndex: "name", render: (_, r) => <Link to={`/org/projects/${r.id}`}>{r.name}</Link> },
          { title: "استاندارد هدف", dataIndex: "standard", valueType: "select",
            valueEnum: Object.fromEntries(stds.map((s) => [s.slug, { text: s.code }])),
            render: (_, r) => <span dir="ltr" title={r.edition}>{standardName(r.standard)}</span> },
          { title: "هدف", dataIndex: "goal", render: (_, r) => <Tag>{r.goal === "certification" ? "گواهینامه" : "پیاده‌سازی"}</Tag> },
          { title: "پیشرفت فعالیت‌ها", render: (_, r) => <Progress style={{ minWidth: 140 }}
            percent={r.progress.total ? Math.round((100 * r.progress.done) / r.progress.total) : 0}
            format={() => `${r.progress.done.toLocaleString("fa-IR")} از ${r.progress.total.toLocaleString("fa-IR")}`} size="small" /> },
          { title: "موعد هدف", dataIndex: "target_date", render: (_, r) => r.target_date ?? "—" },
        ]} />
    </PageContainer>
  );
}
