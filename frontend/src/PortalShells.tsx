import { useEffect, useState } from "react";
import { ConfigProvider, Segmented, theme } from "antd";
import { ProLayout } from "@ant-design/pro-components";
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from "react-router";
import { PORTAL_REGISTRY, getPortalMenu, type PortalDefinition } from "./PortalRegistry";
import { useCenterPortal, useClubPortal } from "./PortalContexts";

type PortalPreferences = { startCollapsed?: boolean; theme?: "light" | "dark" | "system"; fontSize?: number; density?: "compact" | "comfortable" };
function readPreferences(key: string): PortalPreferences {
  try { return JSON.parse(localStorage.getItem(key) ?? "{}") as PortalPreferences; }
  catch { return {}; }
}
function PortalShellLayout({ portal }: { portal: PortalDefinition }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const preferences = readPreferences(portal.settingsKey);
  const [collapsed, setCollapsed] = useState(() => Boolean(preferences.startCollapsed));
  useEffect(() => { setCollapsed(Boolean(readPreferences(portal.settingsKey).startCollapsed)); }, [portal.settingsKey]);
  const dark = preferences.theme === "dark" || (preferences.theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  const menu = getPortalMenu(portal);
  return <ConfigProvider theme={{
    algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
    token: { fontSize: preferences.fontSize ?? 14, lineHeight: preferences.density === "compact" ? 1.35 : 1.5715 },
  }}>
    <ProLayout
      collapsed={collapsed}
      onCollapse={setCollapsed}
      title={portal.title}
      logo={<img src={`${import.meta.env.BASE_URL}nemo-logo.png`} alt="نمو" style={{ width: 42, height: 42, objectFit: "contain" }} />}
      layout="mix"
      location={{ pathname }}
      route={{ path: "/", routes: menu }}
      menuItemRender={(item, dom) => <Link to={String(item.path ?? "/")}>{dom}</Link>}
      actionsRender={() => [
        <Segmented key="portal-switch" value={portal.id}
          options={[{ label: "باشگاه انرژی", value: "club" }, { label: "مرکز انرژی", value: "center" }]}
          onChange={(value) => navigate(value === "center" ? "/center" : "/club")} />,
      ]}
    >
      <Routes>
        {portal.routes.map((route) => <Route key={route.path} path={route.path} element={route.element} />)}
        <Route path="*" element={<Navigate to={portal.id === "center" ? "/center" : "/org/dashboard"} replace />} />
      </Routes>
    </ProLayout>
  </ConfigProvider>;
}
export function CenterEnergyShell() {
  const { portal } = useCenterPortal();
  return <PortalShellLayout portal={portal} />;
}
export function EnergyClubShell() {
  const { portal } = useClubPortal();
  return <PortalShellLayout portal={portal} />;
}
