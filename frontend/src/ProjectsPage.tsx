import { PlusOutlined } from "@ant-design/icons";
import { ModalForm, PageContainer, ProFormDatePicker, ProFormSelect, ProFormText, ProTable } from "@ant-design/pro-components";
import { useCreate, useList } from "@refinedev/core";
import { Button, Progress, Tag, message } from "antd";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";

export type Standard = { slug: string; code: string; edition: string; title_fa: string; status: string; kind: string;
  certifiable: boolean; verified: boolean; verified_on: string | null; source: string; role_fa: string; path_available: boolean };
type Row = { id: number; name: string; edition: string; goal: string; target_date: string | null; progress: { done: number; total: number } };

export function ProjectsPage() {
  const [searchParams] = useSearchParams();
  const [slug, setSlug] = useState<string | undefined>(() => searchParams.get("standard") ?? undefined);
  const { result: standardsResult } = useList<Standard>({ resource: "standards", pagination: { mode: "off" } });
  const { result: projectsResult, query: projectsQuery } = useList<Row>({ resource: "projects", pagination: { mode: "off" } });
  const { mutation: createProject } = useCreate<Row>();
  const stds = standardsResult.data ?? [];
  const chosen = stds.find((s) => s.slug === slug);

  return (
    <PageContainer title="پروژه‌ها" subTitle="هر پروژه به یک استاندارد خانوادهٔ ISO 50000 وصل است">
      <ProTable<Row> rowKey="id" dataSource={projectsResult.data ?? []} loading={projectsQuery.isLoading} search={false} options={false} pagination={false} scroll={{ x: true }}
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
