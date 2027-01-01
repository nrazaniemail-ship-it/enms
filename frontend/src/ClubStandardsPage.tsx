import { ArrowLeftOutlined, BookOutlined, CheckCircleOutlined, CompassOutlined } from "@ant-design/icons";
import { PageContainer, ProCard } from "@ant-design/pro-components";
import { Alert, Button, Card, Col, Empty, Row, Spin, Steps, Tag, Typography, message } from "antd";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { api } from "./api";

type Step = { code: string; phase: string; phase_title: string; title: string; summary: string; clause: string | null; route: string | null; depends_on: string[] };
type Standard = { slug: string; code: string; edition: string; title_fa: string; role_fa: string; kind: string; certifiable: boolean; verified: boolean; verified_on: string | null; source: string; path_available: boolean; path: null | { version: number; steps: Step[] } };
const PRIORITY = ["iso-50006", "iso-50001"];
const PRIORITY_NOTE: Record<string, string> = {
  "iso-50006": "زیرساخت داده و سنجش عملکرد انرژی: مرزها، جریان‌ها، متغیرها، EnPI، خط مبنا و اثبات بهبود.",
  "iso-50001": "استقرار سیستم مدیریت انرژی: رهبری، برنامه‌ریزی، پشتیبانی، عملیات، ارزیابی و بهبود مستمر."
};
const KIND: Record<string, string> = { requirements: "الزام‌دار", audit: "ممیزی انرژی", certification_body: "نهاد گواهی‌دهنده", guidance: "راهنما", assessment: "سنجش بلوغ", mv: "اندازه‌گیری و راستی‌آزمایی" };

export function ClubStandardsPage() {
  const { slug } = useParams();
  const [standards, setStandards] = useState<Standard[]>([]);
  const [detail, setDetail] = useState<Standard | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    let active = true;
    api("/v1/standards").then(async r => {
      if (!r.ok) throw new Error(String(r.status));
      return await r.json() as Standard[];
    }).then(data => { if (active) setStandards(data); })
      .catch(() => { if (active) message.error("دریافت کاتالوگ استانداردها ناموفق بود"); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!slug) { setDetail(null); return; }
    let active = true;
    setDetailLoading(true);
    api(`/v1/standards/${encodeURIComponent(slug)}`).then(async r => {
      if (!r.ok) throw new Error(String(r.status));
      return await r.json() as Standard;
    }).then(data => { if (active) setDetail(data); })
      .catch(() => { if (active) { setDetail(null); message.error("جزئیات استاندارد دریافت نشد"); } })
      .finally(() => { if (active) setDetailLoading(false); });
    return () => { active = false; };
  }, [slug]);

  if (slug) return <PageContainer title={detail ? `${detail.code} | مسیر پیاده‌سازی` : "مسیر پیاده‌سازی استاندارد"}
    subTitle={detail?.edition} extra={[<Button key="back" icon={<ArrowLeftOutlined />}><Link to="/club/standards">بازگشت به استانداردها</Link></Button>]}>
    {detailLoading ? <Spin /> : !detail ? <Empty description="استاندارد یا مسیر اجرایی پیدا نشد" /> : <>
      <Alert showIcon type="info" message={detail.title_fa} description={detail.role_fa} />
      {!detail.path ? <Alert style={{ marginTop: 16 }} type="warning" message="مسیر اجرایی گام‌به‌گام این استاندارد هنوز در نمو تعریف نشده است." /> : <>
        <ProCard bordered style={{ marginTop: 16 }} title="مشخصات مسیر اجرایی" extra={<Tag color="blue">نسخه مسیر {detail.path.version.toLocaleString("fa-IR")}</Tag>}>
          <Typography.Paragraph>این مسیر راهنمای اجرایی نمو است و جایگزین متن رسمی استاندارد نیست. شماره بندها فقط برای ارجاع به نسخه دارای مجوز درج شده‌اند.</Typography.Paragraph>
          <Steps direction="vertical" current={-1} items={detail.path.steps.map((step, i) => ({
            title: <span>{step.title} {step.clause && <Tag><span dir="ltr">بند {step.clause}</span></Tag>}</span>,
            description: <div style={{ paddingBottom: 12 }}>
              <Tag color="processing">{step.phase_title}</Tag>
              <Typography.Paragraph style={{ marginTop: 8 }}>{step.summary}</Typography.Paragraph>
              {step.depends_on.length > 0 && <Typography.Text type="secondary">پیش‌نیاز: {step.depends_on.join("، ")}</Typography.Text>}
              {step.route && <div style={{ marginTop: 8 }}><Button size="small" type="link" icon={<CompassOutlined />}><Link to={step.route}>رفتن به ابزار مرتبط در نمو</Link></Button></div>}
            </div>,
            status: "wait" as const,
            icon: <span>{(i + 1).toLocaleString("fa-IR")}</span>
          }))} />
        </ProCard>
        <Alert style={{ marginTop: 16 }} type="warning" showIcon message="وضعیت فعلی: مشاهده مسیر آزاد است؛ ثبت پروژه، شواهد و تأیید گام‌ها به اتصال مجاز Backend نیاز دارد." />
      </>}
      <div style={{ marginTop: 16 }}><a href={detail.source} target="_blank" rel="noreferrer">صفحه مرجع رسمی استاندارد در ISO</a></div>
    </>}
  </PageContainer>;

  const sorted = [...standards].sort((a, b) => {
    const ai = PRIORITY.indexOf(a.slug), bi = PRIORITY.indexOf(b.slug);
    return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
  });
  return <PageContainer title="استانداردهای انرژی" subTitle="کاتالوگ خانواده ISO 50000 و مسیرهای اجرایی پیاده‌سازی در سازمان">
    <Alert showIcon type="info" message="اولویت پیاده‌سازی باشگاه انرژی"
      description="ابتدا زیرساخت سنجش و ارزیابی عملکرد انرژی بر پایه ISO 50006 و سپس استقرار یکپارچه سیستم مدیریت انرژی بر پایه ISO 50001 توسعه می‌یابد." />
    {loading ? <Spin style={{ display: "block", margin: 32 }} /> : <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
      {sorted.map(s => {
        const priority = PRIORITY.includes(s.slug);
        return <Col xs={24} sm={12} xl={8} key={s.slug}>
          <Card hoverable bordered style={{ height: "100%" }} title={<span><BookOutlined /> <span dir="ltr">{s.code}</span></span>}
            extra={priority ? <Tag color="blue">اولویت توسعه</Tag> : <Tag>{KIND[s.kind] ?? s.kind}</Tag>}>
            <Typography.Title level={5}>{s.title_fa}</Typography.Title>
            <Typography.Paragraph type="secondary">{s.role_fa}</Typography.Paragraph>
            {priority && <Typography.Paragraph>{PRIORITY_NOTE[s.slug]}</Typography.Paragraph>}
            <Row justify="space-between" align="middle">
              <Tag color={s.path_available ? "success" : "default"}>{s.path_available ? "دارای مسیر اجرایی" : "در نقشه راه"}</Tag>
              <Typography.Text type="secondary" dir="ltr">{s.edition}</Typography.Text>
            </Row>
            <Button block type="primary" ghost style={{ marginTop: 16 }} disabled={!s.path_available}>
              <Link to={`/club/standards/${s.slug}`}>مشاهده گام‌های پیاده‌سازی</Link>
            </Button>
          </Card>
        </Col>;
      })}
    </Row>}
  </PageContainer>;
}
