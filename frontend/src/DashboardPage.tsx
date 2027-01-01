import { useEffect, useState } from "react";
import { PageContainer, ProCard } from "@ant-design/pro-components";
import { useList } from "@refinedev/core";
import { Alert, Col, Row, Statistic, Tag, Typography } from "antd";
import { Link } from "react-router";
import type { Standard } from "./ProjectsPage";

type Project = { id: number; name: string; standard: string; goal: string; target_date: string | null; progress: { done: number; total: number } };

export function DashboardPage() {
  const [dashboardStyle, setDashboardStyle] = useState<"cards" | "compact" | "analytics">("cards");
  useEffect(() => {
    const sync = () => {
      try {
        const prefs = JSON.parse(localStorage.getItem("nemo:club:settings") ?? "{}");
        setDashboardStyle(prefs.dashboardStyle === "compact" || prefs.dashboardStyle === "analytics" ? prefs.dashboardStyle : "cards");
      } catch { setDashboardStyle("cards"); }
    };
    sync();
    window.addEventListener("nemo-settings-changed", sync);
    return () => window.removeEventListener("nemo-settings-changed", sync);
  }, []);
  const projects = useList<Project>({ resource: "projects", pagination: { mode: "off" } });
  const standards = useList<Standard>({ resource: "standards", pagination: { mode: "off" } });
  const rows = projects.result.data ?? [];
  const active = rows.filter((p) => p.progress.done < p.progress.total || p.progress.total === 0);
  const complete = rows.length - active.length;
  const due = rows.filter((p) => p.target_date && p.target_date < new Date().toISOString().slice(0, 10) && p.progress.done < p.progress.total);
  const standardCount = standards.result.data?.length ?? 0;
  const readyCount = standards.result.data?.filter((s) => s.path_available).length ?? 0;

  return <PageContainer className={`nemo-dashboard nemo-dashboard--${dashboardStyle}`} title="داشبورد مدیریت انرژی" subTitle="نمای کلی پرونده‌های پیاده‌سازی استانداردهای ISO 50000">
    <Alert showIcon type="info" message="نمای مدیریتی نمو"
      description="این داشبورد وضعیت پرونده‌ها و بسته‌های اجرایی را از داده‌های سامانه نمایش می‌دهد. شاخص‌های انرژی و صرفه‌جویی فقط پس از اتصال داده‌های معتبر و روش اندازه‌گیری گزارش خواهند شد." />
    <Row gutter={dashboardStyle === "compact" ? [8, 8] : dashboardStyle === "analytics" ? [24, 24] : [16, 16]} style={{ marginTop: 16 }}>
      <Col xs={12} md={dashboardStyle === "analytics" ? 12 : 6}><ProCard bordered><Statistic title="کل پرونده‌ها" value={rows.length} /></ProCard></Col>
      <Col xs={12} md={dashboardStyle === "analytics" ? 12 : 6}><ProCard bordered><Statistic title="در حال اجرا" value={active.length} /></ProCard></Col>
      <Col xs={12} md={dashboardStyle === "analytics" ? 12 : 6}><ProCard bordered><Statistic title="تکمیل‌شده" value={complete} /></ProCard></Col>
      <Col xs={12} md={dashboardStyle === "analytics" ? 12 : 6}><ProCard bordered><Statistic title="دارای تأخیر" value={due.length} valueStyle={{ color: due.length ? "#cf1322" : undefined }} /></ProCard></Col>
    </Row>
    <Row gutter={dashboardStyle === "compact" ? [8, 8] : dashboardStyle === "analytics" ? [24, 24] : [16, 16]} style={{ marginTop: 4 }}>
      <Col xs={24} md={12}><ProCard bordered title="خانواده استانداردها">
        <Typography.Paragraph>استانداردهای شناخته‌شده: <strong>{standardCount.toLocaleString("fa-IR")}</strong></Typography.Paragraph>
        <Typography.Paragraph>دارای بسته اجرایی: <strong>{readyCount.toLocaleString("fa-IR")}</strong></Typography.Paragraph>
        <Link to="/org/standards">مشاهده کاتالوگ استانداردها ←</Link>
      </ProCard></Col>
      <Col xs={24} md={12}><ProCard bordered title="دسترسی سریع">
        <Typography.Paragraph><Link to="/org/projects">مدیریت پرونده‌های استاندارد</Link></Typography.Paragraph>
        <Typography.Paragraph><Link to="/org/bills">قبض‌ها و داده‌های انرژی</Link></Typography.Paragraph>
        <Typography.Paragraph><Link to="/org/monitoring">پایش عملکرد انرژی</Link></Typography.Paragraph>
        <Typography.Paragraph><Link to="/org/indicators">شاخص‌های عملکرد انرژی</Link></Typography.Paragraph>
      </ProCard></Col>
    </Row>
    <ProCard bordered title={dashboardStyle === "analytics" ? "تحلیل پرونده‌های نیازمند توجه" : "پرونده‌های نیازمند توجه"} style={{ marginTop: dashboardStyle === "compact" ? 8 : 16 }}>
      {projects.query.isLoading ? "در حال دریافت..." : due.length === 0
        ? <Typography.Text type="secondary">پرونده دارای موعد گذشته ثبت نشده است.</Typography.Text>
        : due.map((p) => <div key={p.id} style={{ padding: "8px 0", borderBottom: "1px solid #f0f0f0" }}>
            <Link to={`/org/projects/${p.id}`}>{p.name}</Link> <Tag color="error">موعد گذشته: {p.target_date}</Tag>
          </div>)}
    </ProCard>
  </PageContainer>;
}
