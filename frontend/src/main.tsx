import { unstableSetRender, ConfigProvider, Result, Segmented, Button, Card, Flex, theme } from "antd";
import { AppstoreOutlined, AuditOutlined, BarChartOutlined, BookOutlined, CloudUploadOutlined, DashboardOutlined, DatabaseOutlined, FileTextOutlined, FundOutlined, ProjectOutlined, SafetyCertificateOutlined, SettingOutlined, TeamOutlined, ThunderboltOutlined } from "@ant-design/icons";
import { ProLayout } from "@ant-design/pro-components";
import { Refine } from "@refinedev/core";
import routerProvider from "@refinedev/react-router";
import { QueryClient } from "@tanstack/react-query";
import { createRoot, type Root } from "react-dom/client";
import { useEffect, useState } from "react";
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate } from "react-router";
import faIR from "antd/locale/fa_IR";
import { authProvider } from "./auth";
import dataProvider from "./dataProvider";
import { resources } from "./resources";
import { IndicatorsPage } from "./IndicatorsPage";
import { RegistersPage } from "./RegistersPage";

import { ValuePage } from "./ValuePage";
import { MonitoringPage } from "./MonitoringPage";
import { ProjectPage } from "./ProjectPage";
import { ProjectsPage } from "./ProjectsPage";
import { StandardsPage } from "./StandardsPage";
import { BaselineVersionsPage } from "./BaselineVersionsPage";
import { BaselinePage } from "./BaselinePage";
import { BillFormPage } from "./BillFormPage";
import { BillsPage } from "./BillsPage";
import { UsersPage } from "./UsersPage";
import { ImportPage } from "./ImportPage";
import { DashboardPage } from "./DashboardPage";
import { ClubStandardsPage } from "./ClubStandardsPage";
import { PortalSettingsPage } from "./PortalSettingsPage";

// Ant Design 5's static APIs use the legacy ReactDOM renderer internally.
// Bridge that renderer to React 19's createRoot API.
type ManagedContainer = Element & { __nemoReactRoot?: Root };
unstableSetRender((node, container) => {
  const managed = container as ManagedContainer;
  const root = managed.__nemoReactRoot ?? createRoot(container);
  managed.__nemoReactRoot = root;
  root.render(node);
  return async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    root.unmount();
    delete managed.__nemoReactRoot;
  };
});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
    mutations: { retry: 0 },
  },
});

// Navigation is presentation only. Authorization must always be enforced by the API.
const MENUS = {
  org: [
    { path: "/club", name: "باشگاه انرژی", icon: <ThunderboltOutlined style={{ color: "#d48806" }} /> },
    { path: "/center", name: "مرکز انرژی", icon: <SafetyCertificateOutlined style={{ color: "#1677a8" }} /> },
    { path: "/org/dashboard", name: "داشبورد", icon: <DashboardOutlined /> },
    { path: "/club/standards", name: "استانداردهای انرژی", icon: <BookOutlined /> },
    { path: "/org/projects", name: "پرونده‌های پیاده‌سازی", icon: <ProjectOutlined /> },
    { path: "/org/standards", name: "کاتالوگ استانداردها", icon: <AppstoreOutlined /> },
    { path: "/org/bills", name: "قبض‌ها", icon: <FileTextOutlined /> },
    { path: "/org/bills/new", name: "ثبت قبض", icon: <CloudUploadOutlined /> },
    { path: "/org/import", name: "ورود داده", icon: <DatabaseOutlined /> },
    { path: "/org/baseline", name: "برازش خط مبنا", icon: <FundOutlined /> },
    { path: "/org/registers", name: "ثبت‌های انرژی", icon: <FileTextOutlined /> },
    { path: "/org/baselines", name: "نسخه‌های خط مبنا", icon: <BarChartOutlined /> },
    { path: "/org/monitoring", name: "پایش", icon: <AuditOutlined /> },
    { path: "/org/indicators", name: "شاخص‌ها", icon: <BarChartOutlined /> },
    { path: "/org/value", name: "دفتر ارزش", icon: <FundOutlined /> },
    { path: "/org/users", name: "کاربران", icon: <TeamOutlined /> },
    { path: "/org/settings", name: "تنظیمات باشگاه", icon: <SettingOutlined /> },
  ],
  provider: [
    { path: "/club", name: "باشگاه انرژی", icon: <ThunderboltOutlined /> },
    { path: "/center", name: "مرکز انرژی", icon: <SafetyCertificateOutlined /> },
    { path: "/center/assessments", name: "ارزیابی‌ها", icon: <AuditOutlined /> },
    { path: "/center/users", name: "کاربران مرکز", icon: <TeamOutlined /> },
    { path: "/center/settings", name: "تنظیمات مرکز", icon: <SettingOutlined /> },
  ],
};

function LandingPage() {
  const navigate = useNavigate();
  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, background: "#f5f7fa" }}>
      <div style={{ width: "min(760px, 100%)", textAlign: "center" }}>
        <img src="/nemo-logo.png" alt="نمو" style={{ width: 76, height: 76, objectFit: "contain" }} />
        <h1 style={{ color: "#243b53", margin: "12px 0 8px" }}>نمو | مدیریت انرژی</h1>
        <p style={{ color: "#627d98", marginBottom: 32 }}>برای ورود، محیط مورد نظر خود را انتخاب کنید.</p>
        <Flex gap={20} justify="center" wrap="wrap">
          <Card style={{ width: 320, textAlign: "right" }}>
            <h2>مرکز انرژی</h2>
            <p>ارزیابی استانداردهای انرژی و بررسی اظهارنامه و مستندات سازمان تحت ارزیابی</p>
            <Button type="primary" size="large" block onClick={() => navigate("/center")}>ورود به مرکز انرژی</Button>
          </Card>
          <Card style={{ width: 320, textAlign: "right" }}>
            <h2>باشگاه انرژی</h2>
            <p>محیط پیاده‌سازی و مدیریت استانداردهای انرژی در سازمان</p>
            <Button type="primary" size="large" block onClick={() => navigate("/club")}>ورود به باشگاه انرژی</Button>
          </Card>
        </Flex>
      </div>
    </div>
  );
}

function Shell() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const portal = pathname.startsWith("/center") || pathname.startsWith("/provider") ? "provider" : "org";
  const readPortalPreferences = () => {
    try { return JSON.parse(localStorage.getItem(portal === "provider" ? "nemo:center:settings" : "nemo:club:settings") ?? "{}") as { startCollapsed?: boolean; theme?: string; fontSize?: number; density?: string }; }
    catch { return {}; }
  };
  const [collapsed, setCollapsed] = useState(() => Boolean(readPortalPreferences().startCollapsed));
  const preferences = readPortalPreferences();
  useEffect(() => { setCollapsed(Boolean(readPortalPreferences().startCollapsed)); }, [portal]);

  return (
    <ConfigProvider theme={{
      algorithm: preferences.theme === "dark" || (preferences.theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches) ? theme.darkAlgorithm : theme.defaultAlgorithm,
      token: { fontSize: preferences.fontSize ?? 14, lineHeight: preferences.density === "compact" ? 1.35 : 1.5715 },
    }}>
    <ProLayout
      collapsed={collapsed}
      onCollapse={setCollapsed}
      title={portal === "provider" ? "مرکز انرژی" : "باشگاه انرژی"}
      logo={<img src={`${import.meta.env.BASE_URL}nemo-logo.png`} alt="نمو" style={{ width: 42, height: 42, objectFit: "contain" }} />}
      layout="mix"
      location={{ pathname }}
      route={{ path: "/", routes: [...MENUS[portal], ...(portal === "org"
        ? [{ path: "/org/users", name: "کاربران" }, { path: "/org/settings", name: "تنظیمات" }]
        : [])] }}
      menuItemRender={(item, dom) => <Link to={item.path!}>{dom}</Link>}
      actionsRender={() => [
        <Segmented key="portal" value={portal}
          options={[{ label: "باشگاه انرژی", value: "org" }, { label: "مرکز انرژی", value: "provider" }]}
          onChange={(value) => navigate(value === "org" ? "/club" : "/center")} />,
      ]}
    >
      <Routes>
        <Route path="/org/dashboard" element={<DashboardPage />} />
        <Route path="/club/standards" element={<ClubStandardsPage />} />
        <Route path="/club/standards/:slug" element={<ClubStandardsPage />} />
        <Route path="/org/projects/:id" element={<ProjectPage />} />
        <Route path="/org/projects" element={<ProjectsPage />} />
        <Route path="/org/standards" element={<StandardsPage />} />
        <Route path="/org/bills/new" element={<BillFormPage />} />
        <Route path="/org/bills" element={<BillsPage />} />
        <Route path="/org/users" element={<UsersPage />} />
        <Route path="/org/value" element={<ValuePage />} />
        <Route path="/org/monitoring" element={<MonitoringPage />} />
        <Route path="/org/indicators" element={<IndicatorsPage />} />
        <Route path="/org/registers" element={<RegistersPage />} />
        <Route path="/org/baselines" element={<BaselineVersionsPage />} />
        <Route path="/org/baseline" element={<BaselinePage />} />
        <Route path="/org/settings" element={<PortalSettingsPage portal="club" />} />
        <Route path="/org/import" element={<ImportPage />} />
        <Route path="/center/users" element={<UsersPage portal="center" />} />
        <Route path="/center/settings" element={<PortalSettingsPage portal="center" />} />
        <Route path="/center/assessments" element={<Result title="ارزیابی‌ها" subTitle="مدیریت ارزیابی‌ها و بررسی مستندات سازمان‌های متقاضی" />} />
        <Route path="/center" element={<Result title="مرکز انرژی" subTitle="محیط ارزیابی استانداردهای انرژی و بررسی اظهارنامه و مستندات سازمان‌ها" />} />
        <Route path="/provider" element={<Navigate to="/center" replace />} />
        <Route path="/club" element={<Navigate to="/org/dashboard" replace />} />
        <Route path="*" element={<Navigate to="/org/dashboard" replace />} />
      </Routes>
    </ProLayout>
    </ConfigProvider>
  );
}

createRoot(document.getElementById("root")!).render(
  <BrowserRouter basename={import.meta.env.BASE_URL}>
    <ConfigProvider direction="rtl" locale={faIR}
      theme={{ token: { colorPrimary: "#2f4a63", borderRadius: 4, fontFamily: "Vazirmatn, Tahoma, sans-serif" } }}>
      <Refine
        routerProvider={routerProvider}
        authProvider={authProvider}
        dataProvider={dataProvider}
        resources={resources}
        options={{ reactQuery: { clientConfig: queryClient } }}
      >
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<Navigate to="/" replace />} />
          <Route path="*" element={<Shell />} />
        </Routes>
      </Refine>
    </ConfigProvider>
  </BrowserRouter>,
);
