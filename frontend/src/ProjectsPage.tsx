import { PlusOutlined } from "@ant-design/icons";
import { ModalForm, PageContainer, ProFormDatePicker, ProFormSelect, ProFormText, ProTable } from "@ant-design/pro-components";
import { useCreate, useList } from "@refinedev/core";
import { Alert, Button, Progress, Tag, message } from "antd";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { api } from "./api";

export type Standard = { slug: string; code: string; edition: string; title_fa: string; status: string; kind: string;
  certifiable: boolean; verified: boolean; verified_on: string | null; source: string; role_fa: string; path_available: boolean;
  path_level?: "detailed" | "starter" | "unavailable" };
type Row = { id: number; name: string; standard: string; edition: string; supply_chain_position: string | null; goal: string; target_date: string | null; progress: { done: number; total: number } };
const STEEL_CHAIN_OPTIONS = [
  ["iron_ore_mining", "استخراج سنگ‌آهن"], ["beneficiation", "خردایش و فرآوری سنگ‌آهن"],
  ["concentrate", "تولید کنسانتره"], ["pelletizing", "گندله‌سازی"], ["sintering", "آگلومراسیون"],
  ["coking", "کک‌سازی و کک‌متالورژی"], ["blast_furnace", "آهن‌سازی کوره بلند"],
  ["direct_reduction", "احیای مستقیم (گازمحور/زغال‌محور)"], ["steelmaking", "فولادسازی (واحد ترکیبی/نامشخص)"], ["eaf", "فولادسازی کوره قوس الکتریکی"],
  ["bof", "فولادسازی کنورتور اکسیژنی"], ["secondary_metallurgy", "متالورژی ثانویه و پالایش فولاد"],
  ["continuous_casting", "ریخته‌گری مداوم"], ["hot_strip_mill", "نورد گرم تختال و کلاف"],
  ["plate_mill", "نورد ورق عریض و سنگین"], ["bar_rod_mill", "نورد میلگرد و مفتول"],
  ["section_mill", "نورد مقاطع"], ["cold_rolling", "نورد سرد و اسیدشویی"],
  ["galvanizing", "گالوانیزه"], ["color_coating", "رنگی و پوشش‌دهی ورق"],
  ["pipe_tube", "لوله و پروفیل"], ["wire_drawing", "کشش مفتول و محصولات سیمی"],
  ["finishing", "تکمیل، عملیات حرارتی و بسته‌بندی"], ["steel_service_center", "مرکز خدمات و برشکاری فولاد"],
  ["scrap_processing", "جمع‌آوری و فرآوری قراضه"], ["recycling", "بازیافت فولاد"],
  ["industrial_gases", "تولید و تأمین گازهای صنعتی"], ["power_plant", "نیروگاه و تولید برق"],
  ["lime_refractories", "آهک، نسوز و مواد کمکی"], ["utilities", "تأسیسات و یوتیلیتی"],
  ["other", "سایر فعالیت‌های زنجیره فولاد"],
] as const;
const CHAIN_LABEL = Object.fromEntries(STEEL_CHAIN_OPTIONS) as Record<string, string>;

export function ProjectsPage() {
  const [searchParams] = useSearchParams();
  const [slug, setSlug] = useState<string | undefined>(() => searchParams.get("standard") ?? undefined);
  const [stds, setStds] = useState<Standard[]>([]);
  const [standardsLoading, setStandardsLoading] = useState(true);
  const [standardsError, setStandardsError] = useState<string>();
  const { result: projectsResult, query: projectsQuery } = useList<Row>({ resource: "projects", pagination: { mode: "off" } });
  const { mutation: createProject } = useCreate<Row>();
  const chosen = stds.find((s) => s.slug === slug);
  const selectableStandards = stds.filter((s) => s.path_available);
  const standardName = (value: string) => stds.find((s) => s.slug === value)?.code ?? value.toUpperCase().replaceAll("-", " ");

  useEffect(() => {
    let active = true;
    setStandardsLoading(true);
    api("/v1/standards")
      .then(async (response) => {
        if (response.status === 401) window.location.assign("/login");
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return await response.json() as Standard[];
      })
      .then((items) => {
        if (!active) return;
        setStds(Array.isArray(items) ? items : []);
        setStandardsError(undefined);
      })
      .catch(() => {
        if (active) setStandardsError("دریافت فهرست استانداردها ناموفق بود؛ اتصال API را بررسی و دوباره صفحه را بارگذاری کنید.");
      })
      .finally(() => { if (active) setStandardsLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <PageContainer title="پروژه‌ها" subTitle="هر پروژه به یک استاندارد خانوادهٔ ISO 50000 وصل است">
      {standardsError && <Alert type="error" showIcon message={standardsError} style={{ marginBottom: 16 }} />}
      <ProTable<Row> rowKey="id" dataSource={projectsResult.data ?? []} loading={projectsQuery.isLoading} search={{ labelWidth: "auto" }} options={false} pagination={{ pageSize: 10, showSizeChanger: true }} scroll={{ x: true }}
        toolBarRender={() => [
          <ModalForm<{ name: string; standard: string; supply_chain_position: string; goal: string; target_date?: string }> key="new" title="پروژهٔ جدید"
            trigger={<Button type="primary" icon={<PlusOutlined />}>پروژهٔ جدید</Button>} modalProps={{ destroyOnClose: true }}
            initialValues={{ goal: "implementation", standard: searchParams.get("standard") ?? undefined }}
            onFinish={async (v) => {
              try {
                await createProject.mutateAsync({
                  resource: "projects",
                  values: { ...v, target_date: v.target_date || null },
                });
                message.success("پروژه ساخته شد");
                await projectsQuery.refetch();
                return true;
              } catch (error) {
                const status = (error as { statusCode?: number }).statusCode;
                message.error(status === 403
                  ? "فقط مدیر سامانه یا مدیر انرژی می‌تواند پروژه بسازد"
                  : "پروژه ساخته نشد");
                return false;
              }
            }}>
            <ProFormText name="name" label="نام پروژه" rules={[{ required: true, min: 2 }]} />
            <ProFormSelect name="standard" label="استاندارد هدف" rules={[{ required: true }]}
              extra={standardsLoading ? "در حال دریافت فهرست استانداردها…" :
                standardsError ? "فهرست استانداردها دریافت نشد." :
                selectableStandards.length === 0 ? "در حال حاضر بسته اجرایی قابل انتخابی از API دریافت نشد." :
                "استانداردهای دارای مسیر اجرایی قابل انتخاب‌اند؛ سایر اسناد فقط مرجع هستند."}
              fieldProps={{ onChange: (v: string) => setSlug(v), showSearch: true, optionFilterProp: "label", loading: standardsLoading }}
              options={stds.map((s) => ({ value: s.slug, disabled: !s.path_available,
                label: `${s.code} — ${s.edition}${s.path_level === "starter" ? " · بسته آغازین" : s.path_level === "detailed" ? " · بسته تفصیلی" : s.path_available ? " · بسته اجرایی" : " · بدون مسیر اجرایی"}` }))} />
            <ProFormSelect name="supply_chain_position" label="جایگاه در زنجیره تأمین" rules={[{ required: true, message: "جایگاه فعالیت را انتخاب کنید" }]} fieldProps={{ showSearch: true, optionFilterProp: "label" }} options={STEEL_CHAIN_OPTIONS.map(([value, label]) => ({ value, label }))} />
            <ProFormSelect name="goal" label="هدف" rules={[{ required: true }]}
              extra={chosen && !chosen.certifiable ? "این استاندارد گواهی‌پذیر نیست؛ فقط پیاده‌سازی." : undefined}
              options={[{ value: "implementation", label: "پیاده‌سازی" },
                { value: "certification", label: "پیاده‌سازی و اخذ گواهینامه", disabled: !chosen?.certifiable }]} />
            <ProFormDatePicker name="target_date" label="تاریخ هدف (میلادی)" />
          </ModalForm>,
        ]}
        columns={[
          { title: "پروژه", dataIndex: "name", render: (_, r) => <Link to={`/org/projects/${r.id}`}>{r.name}</Link> },
          { title: "استاندارد هدف", dataIndex: "standard", valueType: "select",
            valueEnum: Object.fromEntries(stds.map((s) => [s.slug, { text: s.code }])),
            render: (_, r) => <span dir="ltr" title={r.edition}>{standardName(r.standard)}</span> },
          { title: "جایگاه در زنجیره تأمین", dataIndex: "supply_chain_position", render: (_, r) => CHAIN_LABEL[r.supply_chain_position ?? ""] ?? "—" },
          { title: "هدف", dataIndex: "goal", render: (_, r) => <Tag>{r.goal === "certification" ? "گواهینامه" : "پیاده‌سازی"}</Tag> },
          { title: "پیشرفت فعالیت‌ها", render: (_, r) => <Progress style={{ minWidth: 140 }}
            percent={r.progress.total ? Math.round((100 * r.progress.done) / r.progress.total) : 0}
            format={() => `${r.progress.done.toLocaleString("fa-IR")} از ${r.progress.total.toLocaleString("fa-IR")}`} size="small" /> },
          { title: "موعد هدف", dataIndex: "target_date", render: (_, r) => r.target_date ?? "—" },
        ]} />
    </PageContainer>
  );
}
