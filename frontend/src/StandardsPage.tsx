import { PageContainer, ProTable } from "@ant-design/pro-components";
import { useList } from "@refinedev/core";
import { Alert, Button, Descriptions, Modal, Space, Spin, Tag, message } from "antd";
import { useState } from "react";
import { api } from "./api";
import type { Standard } from "./ProjectsPage";

const KIND: Record<string, string> = { requirements: "الزام‌دار", audit: "ممیزی انرژی", certification_body: "نهاد گواهی",
  guidance: "راهنما", assessment: "سنجش بلوغ", mv: "اندازه‌گیری و راستی‌آزمایی" };

type StandardDetail = Standard & { path: null | { version: number; kind: "detailed" | "starter"; steps: Array<{ code: string; phase_title: string; title: string; summary: string; clause: string | null }> } };

export function StandardsPage() {
  const [detail, setDetail] = useState<StandardDetail>();
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const showDetail = async (slug: string) => {
    setOpen(true); setLoading(true); setDetail(undefined);
    try {
      const response = await api(`/v1/standards/${slug}`);
      if (!response.ok) throw new Error(String(response.status));
      setDetail(await response.json() as StandardDetail);
    } catch {
      message.error("دریافت جزئیات استاندارد ناموفق بود");
      setOpen(false);
    } finally { setLoading(false); }
  };
  return (
    <PageContainer title="خانوادهٔ استانداردهای ISO 50000"
      subTitle="فقط شماره، عنوان، نسخه و وضعیت؛ متن استانداردها در سامانه نیست">
      <StandardsTable onDetails={showDetail} />
      <Modal title={detail ? `${detail.code} — جزئیات و مسیر اجرایی` : "جزئیات استاندارد"}
        open={open} onCancel={() => setOpen(false)} footer={null} width={760}>
        {loading ? <Spin /> : detail && <>
          <Descriptions size="small" column={2}>
            <Descriptions.Item label="ویرایش"><span dir="ltr">{detail.edition}</span></Descriptions.Item>
            <Descriptions.Item label="نوع سند">{KIND[detail.kind] ?? detail.kind}</Descriptions.Item>
            <Descriptions.Item label="نقش در نمو" span={2}>{detail.role_fa}</Descriptions.Item>
            <Descriptions.Item label="گواهی‌پذیری">{detail.certifiable ? "بله، برای سیستم مدیریت انرژی" : "خیر"}</Descriptions.Item>
            <Descriptions.Item label="نسخه مسیر">{detail.path ? (detail.path.kind === "starter" ? "بسته آغازین نمو" : detail.path.version.toLocaleString("fa-IR")) : "هنوز تعریف نشده"}</Descriptions.Item>
          </Descriptions>
          {detail.path?.kind === "starter" && <Alert style={{ marginTop: 16 }} type="warning" showIcon
            message="بسته آغازین عمومی نمو"
            description="این بسته برای شروع پرونده و سازمان‌دهی کار است؛ جایگزین بسته تفصیلی منطبق با تمام بندهای استاندارد یا متن مجاز آن نیست." />}
          {detail.path && <div style={{ marginTop: 16 }}>
            <strong>فعالیت‌های مسیر اجرایی</strong>
            {detail.path.steps.map(step => <div key={step.code} style={{ padding: "12px 0", borderBottom: "1px solid #eee" }}>
              <Space wrap><Tag color="blue">{step.code}</Tag><Tag>{step.phase_title}</Tag><strong>{step.title}</strong>
                {step.clause && <Tag><span dir="ltr">§ {step.clause}</span></Tag>}</Space>
              <div style={{ marginTop: 6 }}>{step.summary}</div>
            </div>)}
          </div>}
          <div style={{ marginTop: 16 }}><a href={detail.source} target="_blank" rel="noreferrer">مرجع رسمی / صفحه کمیته ISO</a></div>
        </>}
      </Modal>
    </PageContainer>
  );
}

function StandardsTable({ onDetails }: { onDetails: (slug: string) => void }) {
  const { result, query } = useList<Standard>({ resource: "standards", pagination: { mode: "off" } });
  return (
      <ProTable<Standard> rowKey="slug" dataSource={result.data ?? []} loading={query.isLoading}
        search={false} options={false} pagination={false} scroll={{ x: true }}
        columns={[
          { title: "شناسه", dataIndex: "code", render: (_, s) => <span dir="ltr">{s.code}</span> },
          { title: "نسخهٔ جاری", dataIndex: "edition", render: (_, s) => <span dir="ltr">{s.edition}</span> },
          { title: "موضوع", dataIndex: "title_fa" },
          { title: "نوع", render: (_, s) => <Tag>{KIND[s.kind] ?? s.kind}</Tag> },
          { title: "گواهی‌پذیر", render: (_, s) => (s.certifiable ? <Tag color="green">بله</Tag> : "خیر") },
          { title: "نقش در سامانه", dataIndex: "role_fa" },
          { title: "بستهٔ اجرایی", render: (_, s) => <Space wrap>
            {s.path_available ? <><Tag color="blue">{s.path_level === "starter" ? "بسته آغازین" : "بسته تفصیلی"}</Tag><Button size="small" type="link" onClick={() => { window.location.href = `/org/projects?standard=${s.slug}`; }}>ایجاد پرونده</Button></>
              : <Tag>{s.kind === "certification_body" ? "مرجع مرکز انرژی" : s.status === "under_development" ? "پیش‌نویس" : "خارج از دامنه پروژه باشگاه"}</Tag>}
            <Button size="small" type="link" onClick={() => onDetails(s.slug)}>جزئیات</Button>
          </Space> },
          { title: "وضعیت بررسی", render: (_, s) => s.verified
            ? <a href={s.source} target="_blank" rel="noreferrer">تأییدشده {s.verified_on}</a>
            : <Tag color="orange">شماره یا سال باید تأیید شود</Tag> },
        ]} />
  );
}
