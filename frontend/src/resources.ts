import type { ResourceProps } from "@refinedev/core";

/** Canonical Refine resource registry for the Nemo ENMS domain. */
export const resources: ResourceProps[] = [
  { name: "projects", list: "/org/projects", show: "/org/projects/:id", meta: { label: "پروژه‌ها" } },
  { name: "standards", list: "/org/standards", meta: { label: "استانداردها" } },
  { name: "bills", list: "/org/bills", create: "/org/bills/new", meta: { label: "قبض‌ها" } },
  { name: "imports", list: "/org/import", meta: { label: "ورود داده" } },
  { name: "baselines", list: "/org/baselines", meta: { label: "نسخه‌های خط مبنا" } },
  { name: "registers", list: "/org/registers", meta: { label: "ثبت‌های انرژی" } },
  { name: "monitoring", list: "/org/monitoring", meta: { label: "پایش" } },
  { name: "indicators", list: "/org/indicators", meta: { label: "شاخص‌های عملکرد انرژی" } },
  { name: "value", list: "/org/value", meta: { label: "دفتر ارزش" } },
  { name: "users", list: "/org/users", meta: { label: "کاربران" } },
];
