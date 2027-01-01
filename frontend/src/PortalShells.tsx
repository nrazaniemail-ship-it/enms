import { useEffect, useState } from "react";
import { ConfigProvider, Segmented, theme } from "antd";
import { ProLayout } from "@ant-design/pro-components";
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from "react-router";
import { PORTAL_REGISTRY, getPortalMenu, type PortalDefinition } from "./PortalRegistry";
import { useCenterPortal, useClubPortal } from "./PortalContexts";

type PortalPreferences = { startCollapsed?: boolean; theme?: "light" | "dark" | "system"; fontSize?: number; density?: "compact" | "comfortable"; palette?: string; fontFamily?: string; menuLayout?: "side" | "top" };
function readPreferences(key: string): PortalPreferences {
  try { return JSON.parse(localStorage.getItem(key) ?? "{}") as PortalPreferences; }
  catch { return {}; }
}
function PortalShellLayout({ portal }: { portal: PortalDefinition }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [preferences, setPreferences] = useState(() => readPreferences(portal.settingsKey));
  const [collapsed, setCollapsed] = useState(() => Boolean(preferences.startCollapsed));
  useEffect(() => {
    const sync = () => {
      const next = readPreferences(portal.settingsKey);
      setPreferences(next);
      setCollapsed(Boolean(next.startCollapsed));
    };
    sync();
    window.addEventListener("nemo-settings-changed", sync);
    return () => window.removeEventListener("nemo-settings-changed", sync);
  }, [portal.settingsKey]);
  const dark = preferences.theme === "dark" || (preferences.theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  const menu = getPortalMenu(portal);

  // These Routes are rendered inside a wildcard portal route. Their paths must
  // therefore be relative to the active portal entry, not absolute app paths.
  // The club is reachable through both /org/* and the legacy /club/* prefix.
  const shellBasePath = portal.id === "club" && pathname.startsWith("/club")
    ? "/club"
    : portal.basePath;
  const childRoutes = portal.routes.flatMap((route) => {
    if (route.path === shellBasePath) return [{ path: ".", element: route.element }];
    if (route.path.startsWith(`${shellBasePath}/`)) {
      return [{ path: route.path.slice(shellBasePath.length + 1), element: route.element }];
    }
    return [];
  });

  return <ConfigProvider theme={{
    algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
    token: { fontSize: preferences.fontSize ?? 14, colorPrimary: preferences.palette ?? "#1677ff", fontFamily: preferences.fontFamily ?? "Tahoma, sans-serif", lineHeight: preferences.density === "compact" ? 1.35 : 1.5715 },
  }}>
    <ProLayout
      collapsed={collapsed}
      onCollapse={setCollapsed}
      title={portal.title}
      logo={<img src={`${import.meta.env.BASE_URL}nemo-logo.png`} alt="نمو" style={{ width: 42, height: 42, objectFit: "contain" }} />}
      layout={preferences.menuLayout === "top" ? "top" : "mix"}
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
        {childRoutes.map((route, index) => <Route key={index} path={route.path} element={route.element} />)}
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
