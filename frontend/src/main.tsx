import { unstableSetRender, ConfigProvider, Result, Segmented, Button, Space } from "antd";
import { ProLayout } from "@ant-design/pro-components";
import { Authenticated, Refine, useGetIdentity, useLogout } from "@refinedev/core";
import routerProvider from "@refinedev/react-router";
import { QueryClient } from "@tanstack/react-query";
import { createRoot, type Root } from "react-dom/client";
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate } from "react-router";
import faIR from "antd/locale/fa_IR";
import { authProvider } from "./auth";
import dataProvider from "./dataProvider";
import { resources } from "./resources";
import { IndicatorsPage } from "./IndicatorsPage";
import { RegistersPage } from "./RegistersPage";
import { SettingsPage } from "./SettingsPage";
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
import { LoginPage } from "./LoginPage";
import { DashboardPage } from "./DashboardPage";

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
    { path: "/org/dashboard", name: "داشبورد" },
    { path: "/org/projects", name: "پروژه‌ها" },
    { path: "/org/standards", name: "استانداردها" },
    { path: "/org/bills", name: "قبض‌ها" },
    { path: "/org/bills/new", name: "ثبت قبض" },
    { path: "/org/import", name: "ورود داده" },
    { path: "/org/baseline", name: "برازش خط مبنا" },
    { path: "/org/registers", name: "ثبت‌های انرژی" },
    { path: "/org/baselines", name: "نسخه‌های خط مبنا" },
    { path: "/org/monitoring", name: "پایش" },
    { path: "/org/indicators", name: "شاخص‌ها" },
    { path: "/org/value", name: "دفتر ارزش" },
  ],
  provider: [{ path: "/provider", name: "ارزیابی‌ها" }],
};

function Shell() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { data: me } = useGetIdentity<{ username: string; role: string }>();
  const { mutate: logout } = useLogout();
  const portal = pathname.startsWith("/provider") ? "provider" : "org";

  return (
    <ProLayout
      title="نمو"
      logo={<img src={`${import.meta.env.BASE_URL}nemo-logo.png`} alt="نمو" style={{ width: 42, height: 42, objectFit: "contain" }} />}
      layout="mix"
      location={{ pathname }}
      route={{ path: "/", routes: [...MENUS[portal], ...(portal === "org" && me?.role === "admin"
        ? [{ path: "/org/users", name: "کاربران" }, { path: "/org/settings", name: "تنظیمات" }]
        : [])] }}
      menuItemRender={(item, dom) => <Link to={item.path!}>{dom}</Link>}
      actionsRender={() => [
        <Space key="identity" size={8}><span>{me?.username ?? ""}</span><Button type="text" onClick={() => logout()}>خروج</Button></Space>,
        <Segmented key="portal" value={portal}
          options={[{ label: "سازمان", value: "org" }, { label: "ارزیاب", value: "provider" }]}
          onChange={(value) => navigate(value === "org" ? "/org/projects" : "/provider")} />,
      ]}
    >
      <Routes>
        <Route path="/org/dashboard" element={<DashboardPage />} />
        <Route path="/org/projects/:id" element={<ProjectPage />} />
        <Route path="/org/projects" element={<ProjectsPage />} />
        <Route path="/org/standards" element={<StandardsPage />} />
        <Route path="/org/bills/new" element={<BillFormPage />} />
        <Route path="/org/bills" element={<BillsPage />} />
        <Route path="/org/users" element={!me ? null : me.role === "admin" ? <UsersPage /> : <Navigate to="/org/projects" replace />} />
        <Route path="/org/value" element={<ValuePage />} />
        <Route path="/org/monitoring" element={<MonitoringPage />} />
        <Route path="/org/indicators" element={<IndicatorsPage />} />
        <Route path="/org/registers" element={<RegistersPage />} />
        <Route path="/org/baselines" element={<BaselineVersionsPage />} />
        <Route path="/org/baseline" element={<BaselinePage />} />
        <Route path="/org/settings" element={!me ? null : me.role === "admin" ? <SettingsPage /> : <Navigate to="/org/bills" replace />} />
        <Route path="/org/import" element={<ImportPage />} />
        <Route path="/provider" element={<Result title="درگاه ارزیاب هنوز ساخته نشده" subTitle="پیش‌نیاز: هویت، عضویت و مجوز در backend" />} />
        <Route path="*" element={<Navigate to="/org/dashboard" replace />} />
      </Routes>
    </ProLayout>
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
          <Route path="/login" element={<LoginPage />} />
          <Route path="*" element={<Authenticated key="authenticated-app" fallback={<Navigate to="/login" replace />}><Shell /></Authenticated>} />
        </Routes>
      </Refine>
    </ConfigProvider>
  </BrowserRouter>,
);
