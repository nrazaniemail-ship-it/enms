import { PageContainer, ProTable } from "@ant-design/pro-components";
import { useList } from "@refinedev/core";
import { Button, Space, Tag } from "antd";
import type { Standard } from "./ProjectsPage";

const KIND: Record<string, string> = { requirements: "الزام‌دار", audit: "ممیزی انرژی", certification_body: "نهاد گواهی",
  guidance: "راهنما", assessment: "سنجش بلوغ", mv: "اندازه‌گیری و راستی‌آزمایی" };

export function StandardsPage() {
  return (
    <PageContainer title="خانوادهٔ استانداردهای ISO 50000"
      subTitle="فقط شماره، عنوان، نسخه و وضعیت؛ متن استانداردها در سامانه نیست">
      <StandardsTable />
    </PageContainer>
  );
}

function StandardsTable() {
  const { result, query } = useList<Standard>({ resource: "standards", pagination: { mode: "off" } });
  return (
      <ProTable<Standard> rowKey="slug" dataSource={result.data ?? []} loading={query.isLoading}
        search={false} options={false} pagination={false} scroll={{ x: true }}
        columns={[
          { title: "نسخهٔ جاری", dataIndex: "edition", render: (_, s) => <span dir="ltr">{s.edition}</span> },
          { title: "موضوع", dataIndex: "title_fa" },
          { title: "نوع", render: (_, s) => <Tag>{KIND[s.kind] ?? s.kind}</Tag> },
          { title: "گواهی‌پذیر", render: (_, s) => (s.certifiable ? <Tag color="green">بله</Tag> : "خیر") },
          { title: "نقش در سامانه", dataIndex: "role_fa" },
          { title: "بستهٔ پیاده‌سازی", render: (_, s) => (s.path_available ? <Space><Tag color="blue">دارای مسیر اجرایی</Tag><Button size="small" type="link" onClick={() => { window.location.href = `/org/projects?standard=${s.slug}`; }}>انتخاب برای پروژه</Button></Space> : <Tag>در نقشهٔ راه</Tag>) },
          { title: "وضعیت بررسی", render: (_, s) => s.verified
            ? <a href={s.source} target="_blank" rel="noreferrer">تأییدشده {s.verified_on}</a>
            : <Tag color="orange">شماره یا سال باید تأیید شود</Tag> },
        ]} />
  );
}
