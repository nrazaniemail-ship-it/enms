import { PageContainer, ProTable } from "@ant-design/pro-components";
import { Tag } from "antd";
import { api } from "./api";
import type { Standard } from "./ProjectsPage";

const KIND: Record<string, string> = { requirements: "الزام‌دار", audit: "ممیزی انرژی", certification_body: "نهاد گواهی",
  guidance: "راهنما", assessment: "سنجش بلوغ", mv: "اندازه‌گیری و راستی‌آزمایی" };

export function StandardsPage() {
  return (
    <PageContainer title="خانوادهٔ استانداردهای ISO 50000"
      subTitle="فقط شماره، عنوان، نسخه و وضعیت؛ متن استانداردها در سامانه نیست">
      <ProTable<Standard> rowKey="slug" search={false} options={false} pagination={false} scroll={{ x: true }}
        request={async () => {
          const res = await api("/v1/standards");
          if (res.status === 401) window.location.assign("/login");
          return { data: res.ok ? await res.json() : [], success: res.ok };
        }}
        columns={[
          { title: "نسخهٔ جاری", dataIndex: "edition", render: (_, s) => <span dir="ltr">{s.edition}</span> },
          { title: "موضوع", dataIndex: "title_fa" },
          { title: "نوع", render: (_, s) => <Tag>{KIND[s.kind] ?? s.kind}</Tag> },
          { title: "گواهی‌پذیر", render: (_, s) => (s.certifiable ? <Tag color="green">بله</Tag> : "خیر") },
          { title: "نقش در سامانه", dataIndex: "role_fa" },
          { title: "مسیر اجرا", render: (_, s) => (s.path_available ? <Tag color="blue">آماده</Tag> : "—") },
          { title: "وضعیت بررسی", render: (_, s) => s.verified
            ? <a href={s.source} target="_blank" rel="noreferrer">تأییدشده {s.verified_on}</a>
            : <Tag color="orange">شماره یا سال باید تأیید شود</Tag> },
        ]} />
    </PageContainer>
  );
}
