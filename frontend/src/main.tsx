import { ProLayout } from "@ant-design/pro-components";
import { Authenticated, Refine, useGetIdentity, useLogout } from "@refinedev/core";
import routerProvider from "@refinedev/react-router";
import { Button, ConfigProvider, Result, Segmented } from "antd";
import faIR from "antd/locale/fa_IR";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate } from "react-router";
import { authProvider } from "./auth";
import { LoginPage } from "./LoginPage";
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

// Menu is per portal. This is navigation only, NOT access control: the backend must enforce that.
const MENUS = {
  org: [{ path: "/org/projects", name: "پروژه‌ها" }, { path: "/org/standards", name: "استانداردها" }, { path: "/org/bills", name: "قبض‌ها" }, { path: "/org/bills/new", name: "ثبت قبض" }, { path: "/org/import", name: "ورود داده" }, { path: "/org/baseline", name: "برازش خط مبنا" }, { path: "/org/registers", name: "ثبت‌های ۵۰۰۶" }, { path: "/org/baselines", name: "نسخه‌های خط مبنا" }, { path: "/org/monitoring", name: "پایش" }, { path: "/org/indicators", name: "شاخص‌ها (سه شکل)" }, { path: "/org/value", name: "دفتر ارزش" }],
  provider: [{ path: "/provider", name: "ارزیابی‌ها" }],
};

function Shell() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { mutate: logout } = useLogout();
  const { data: me } = useGetIdentity<{ role: string }>();
  const portal = pathname.startsWith("/provider") ? "provider" : "org";
  return (
    <ProLayout title="نمو" logo={false} layout="mix" location={{ pathname }}
      route={{ path: "/", routes: [...MENUS[portal], ...(portal === "org" && me?.role === "admin" ? [{ path: "/org/users", name: "کاربران" }, { path: "/org/settings", name: "تنظیمات" }] : [])] }}
      menuItemRender={(item, dom) => <Link to={item.path!}>{dom}</Link>}
      actionsRender={() => [
        <Button key="out" type="text" onClick={() => logout()}>خروج</Button>,
        <Segmented key="p" value={portal}
          options={[{ label: "سازمان", value: "org" }, { label: "ارزیاب", value: "provider" }]}
          onChange={(v) => navigate(v === "org" ? "/org/projects" : "/provider")} />,
      ]}>
      <Routes>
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
        <Route path="*" element={<Navigate to="/org/bills" replace />} />
      </Routes>
    </ProLayout>
  );
}

createRoot(document.getElementById("root")!).render(
  <BrowserRouter basename={import.meta.env.BASE_URL}>
    <ConfigProvider direction="rtl" locale={faIR}
      theme={{ token: { colorPrimary: "#2f4a63", borderRadius: 4, fontFamily: "Vazirmatn, Tahoma, sans-serif" } }}>
      <Refine routerProvider={routerProvider} authProvider={authProvider}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="*" element={<Authenticated key="app" redirectOnFail="/login"><Shell /></Authenticated>} />
        </Routes>
      </Refine>
    </ConfigProvider>
  </BrowserRouter>,
);
