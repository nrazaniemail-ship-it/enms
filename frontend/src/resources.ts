import type { ResourceProps } from "@refinedev/core";

/**
 * Canonical API resource registry. Page-only workflows (for example, file
 * validation/import) stay in React Router and use dataProvider.custom or the
 * low-level transport rather than pretending to be CRUD collections.
 */
export const resources: ResourceProps[] = [
  { name: "projects", list: "/org/projects", show: "/org/projects/:id", meta: { label: "پروژه‌ها" } },
  { name: "standards", list: "/org/standards", meta: { label: "استانداردها" } },
  { name: "bills", list: "/org/bills", create: "/org/bills/new", meta: { label: "قبض‌ها" } },
  { name: "users", list: "/org/users", meta: { label: "کاربران" } },
  { name: "baselines", list: "/org/baselines", meta: { label: "نسخه‌های خط مبنا" } },
  { name: "monitoring-reports", list: "/org/monitoring", meta: { label: "گزارش‌های پایش" } },
  { name: "value-entries", list: "/org/value", meta: { label: "دفتر ارزش" } },
  { name: "boundaries", meta: { label: "مرزهای انرژی" } },
  { name: "definitions", meta: { label: "تعاریف شاخص انرژی" } },
  { name: "user-needs", meta: { label: "نیازهای کاربران شاخص" } },
  { name: "variables", meta: { label: "متغیرهای مرتبط و عوامل ایستا" } },
  { name: "events", meta: { label: "رویدادهای غیرروتین" } },
  { name: "data-quality", meta: { label: "کیفیت داده" } },
  { name: "flows", meta: { label: "جریان‌های انرژی" } },
];
