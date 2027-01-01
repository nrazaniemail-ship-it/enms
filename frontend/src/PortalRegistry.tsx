import type { ReactNode } from "react";
import {
  AppstoreOutlined, AuditOutlined, BarChartOutlined, CloudUploadOutlined,
  DashboardOutlined, DatabaseOutlined, FileTextOutlined, FundOutlined, ProjectOutlined,
  SafetyCertificateOutlined, SettingOutlined, TeamOutlined, ThunderboltOutlined,
} from "@ant-design/icons";
import { Result } from "antd";
import { Navigate } from "react-router";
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
import { UsersPage, UserProfilePage } from "./UsersPage";
import { ImportPage } from "./ImportPage";
import { DashboardPage } from "./DashboardPage";
import { PortalSettingsPage } from "./PortalSettingsPage";
import { DailyEnergyPage } from "./DailyEnergyPage";

export type PortalId = "center" | "club";
export interface PortalRoute {
  path: string;
  element: ReactNode;
  label?: string;
  icon?: ReactNode;
  menu?: boolean;
}
export interface PortalDefinition {
  id: PortalId;
  title: string;
  description: string;
  basePath: string;
  settingsKey: string;
  routes: PortalRoute[];
}

export const PORTAL_REGISTRY: Record<PortalId, PortalDefinition> = {
  center: {
    id: "center",
    title: "مرکز انرژی",
    description: "ارزیابی استانداردهای انرژی و بررسی اظهارنامه و مستندات سازمان‌های تحت ارزیابی",
    basePath: "/center",
    settingsKey: "nemo:center:settings",
    routes: [
      { path: "/center", element: <Result title="مرکز انرژی" subTitle="محیط ارزیابی استانداردهای انرژی و بررسی اظهارنامه و مستندات سازمان‌ها" />, label: "نمای کلی مرکز", icon: <SafetyCertificateOutlined />, menu: true },
      { path: "/center/assessments", element: <Result title="ارزیابی‌ها" subTitle="مدیریت ارزیابی‌ها و بررسی مستندات سازمان‌های متقاضی" />, label: "ارزیابی‌ها", icon: <AuditOutlined />, menu: true },
      { path: "/center/users/:id", element: <UserProfilePage portal="center" /> },
      { path: "/center/users", element: <UsersPage portal="center" />, label: "کاربران مرکز", icon: <TeamOutlined />, menu: true },
      { path: "/center/settings", element: <PortalSettingsPage portal="center" />, label: "تنظیمات مرکز", icon: <SettingOutlined />, menu: true },
      { path: "/provider", element: <Navigate to="/center" replace /> },
    ],
  },
  club: {
    id: "club",
    title: "باشگاه انرژی",
    description: "محیط پیاده‌سازی و مدیریت استانداردهای انرژی در سازمان",
    basePath: "/org",
    settingsKey: "nemo:club:settings",
    routes: [
      { path: "/org/dashboard", element: <DashboardPage />, label: "داشبورد", icon: <DashboardOutlined />, menu: true },
      { path: "/club/standards", element: <Navigate to="/org/standards" replace /> },
      { path: "/club/standards/:slug", element: <Navigate to="/org/standards" replace /> },
      { path: "/org/projects/:id", element: <ProjectPage /> },
      { path: "/org/projects", element: <ProjectsPage />, label: "پرونده‌های پیاده‌سازی", icon: <ProjectOutlined />, menu: true },
      { path: "/org/standards", element: <StandardsPage />, label: "کاتالوگ استانداردها", icon: <AppstoreOutlined />, menu: true },
      { path: "/org/bills/new", element: <BillFormPage />, label: "ثبت قبض", icon: <CloudUploadOutlined />, menu: true },
      { path: "/org/bills", element: <BillsPage />, label: "قبض‌ها", icon: <FileTextOutlined />, menu: true },
      { path: "/org/daily-energy", element: <DailyEnergyPage />, label: "ثبت روزانه و هشدارها", icon: <ThunderboltOutlined />, menu: true },
      { path: "/org/import", element: <ImportPage />, label: "ورود داده", icon: <DatabaseOutlined />, menu: true },
      { path: "/org/baseline", element: <BaselinePage />, label: "برازش خط مبنا", icon: <FundOutlined />, menu: true },
      { path: "/org/registers", element: <RegistersPage />, label: "ثبت‌های انرژی", icon: <FileTextOutlined />, menu: true },
      { path: "/org/baselines", element: <BaselineVersionsPage />, label: "نسخه‌های خط مبنا", icon: <BarChartOutlined />, menu: true },
      { path: "/org/monitoring", element: <MonitoringPage />, label: "پایش", icon: <AuditOutlined />, menu: true },
      { path: "/org/indicators", element: <IndicatorsPage />, label: "شاخص‌ها", icon: <BarChartOutlined />, menu: true },
      { path: "/org/value", element: <ValuePage />, label: "دفتر ارزش", icon: <FundOutlined />, menu: true },
      { path: "/org/users/:id", element: <UserProfilePage portal="club" /> },
      { path: "/org/users", element: <UsersPage portal="club" />, label: "کاربران", icon: <TeamOutlined />, menu: true },
      { path: "/org/settings", element: <PortalSettingsPage portal="club" />, label: "تنظیمات باشگاه", icon: <SettingOutlined />, menu: true },
      { path: "/club", element: <Navigate to="/org/dashboard" replace /> },
    ],
  },
};

export function getPortalMenu(portal: PortalDefinition) {
  return portal.routes.filter((route) => route.menu && route.label).map((route) => ({
    path: route.path,
    name: route.label,
    icon: route.icon,
  }));
}
