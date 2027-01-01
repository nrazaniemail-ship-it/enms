import { useEffect, useState } from "react";
import { Alert, Button, Card, ColorPicker, Form, Input, Radio, Select, Space, Switch, Tabs, Typography, Upload, message } from "antd";
import { PageContainer, ProCard } from "@ant-design/pro-components";
import { SettingOutlined, UploadOutlined } from "@ant-design/icons";
import { SettingsPage } from "./SettingsPage";

type Portal = "center" | "club";
type Preferences = { theme: "light" | "dark" | "system"; accent: string; menu: "side" | "top"; dashboard: "comfortable" | "compact" };
type Branding = { organization: string; footer: string; color: string; logo: string };
const defaults: Preferences = { theme: "light", accent: "#2f4a63", menu: "side", dashboard: "comfortable" };
const emptyBranding: Branding = { organization: "", footer: "", color: "#2f4a63", logo: "" };
const key = (portal: Portal, section: string) => `nemo:${portal}:settings:${section}`;
function read<T,>(k: string, fallback: T): T {
  try { const raw = localStorage.getItem(k); return raw ? { ...fallback, ...JSON.parse(raw) } : fallback; } catch { return fallback; }
}

function Appearance({ portal }: { portal: Portal }) {
  const [value, setValue] = useState(() => read(key(portal, "appearance"), defaults));
  const save = (patch: Partial<Preferences>) => {
    const next = { ...value, ...patch }; setValue(next); localStorage.setItem(key(portal, "appearance"), JSON.stringify(next));
    window.dispatchEvent(new CustomEvent("nemo-preferences-changed", { detail: { portal, ...next } }));
  };
  return <Space direction="vertical" size={16} style={{ width: "100%" }}>
    <ProCard title="رنگ و پوسته برنامه" bordered>
      <Form layout="vertical">
        <Form.Item label="حالت نمایش"><Radio.Group value={value.theme} onChange={e => save({ theme: e.target.value })} optionType="button" options={[{ value: "light", label: "روشن" }, { value: "dark", label: "تیره" }, { value: "system", label: "هماهنگ با سیستم" }]} /></Form.Item>
        <Form.Item label="رنگ اصلی"><ColorPicker value={value.accent} showText onChangeComplete={c => save({ accent: c.toHexString() })} /></Form.Item>
      </Form>
    </ProCard>
    <ProCard title="چیدمان منو و داشبورد" bordered>
      <Form layout="vertical">
        <Form.Item label="جایگاه منوی اصلی"><Radio.Group value={value.menu} onChange={e => save({ menu: e.target.value })} optionType="button" options={[{ value: "side", label: "عمودی" }, { value: "top", label: "افقی بالا" }]} /></Form.Item>
        <Form.Item label="تراکم داشبورد"><Radio.Group value={value.dashboard} onChange={e => save({ dashboard: e.target.value })} optionType="button" options={[{ value: "comfortable", label: "استاندارد" }, { value: "compact", label: "فشرده" }]} /></Form.Item>
      </Form>
    </ProCard>
    <Alert type="info" showIcon message="دامنه تنظیمات مستقل است" description={portal === "center" ? "این ترجیحات فقط در محیط مرکز انرژی ذخیره می‌شوند." : "این ترجیحات فقط در محیط باشگاه انرژی ذخیره می‌شوند."} />
  </Space>;
}

function ReportBranding({ portal }: { portal: Portal }) {
  const [value, setValue] = useState(() => read(key(portal, "report"), emptyBranding));
  const [api, holder] = message.useMessage();
  const update = (patch: Partial<Branding>) => setValue(v => ({ ...v, ...patch }));
  const save = () => { localStorage.setItem(key(portal, "report"), JSON.stringify(value)); api.success("تنظیمات هویت گزارش در این مرورگر ذخیره شد."); };
  return <Space direction="vertical" size={16} style={{ width: "100%" }}>
    {holder}
    <ProCard title="هویت و سربرگ گزارش" bordered>
      <Form layout="vertical">
        <Form.Item label="نام سازمان / مرکز"><Input maxLength={120} value={value.organization} onChange={e => update({ organization: e.target.value })} /></Form.Item>
        <Form.Item label="متن پاورقی"><Input maxLength={240} value={value.footer} onChange={e => update({ footer: e.target.value })} /></Form.Item>
        <Form.Item label="رنگ سربرگ"><ColorPicker value={value.color} showText onChangeComplete={c => update({ color: c.toHexString() })} /></Form.Item>
        <Form.Item label="لوگوی گزارش">
          <Space wrap>
            <Upload accept="image/png,image/jpeg,image/svg+xml" showUploadList={false} beforeUpload={file => {
              if (file.size > 1024 * 1024) { api.error("حجم لوگو باید کمتر از یک مگابایت باشد."); return false; }
              const reader = new FileReader(); reader.onload = () => update({ logo: String(reader.result || "") }); reader.readAsDataURL(file); return false;
            }}><Button icon={<UploadOutlined />}>انتخاب لوگو</Button></Upload>
            {value.logo && <img src={value.logo} alt="پیش‌نمایش لوگو" style={{ maxHeight: 64, maxWidth: 180, objectFit: "contain" }} />}
            {value.logo && <Button danger onClick={() => update({ logo: "" })}>حذف لوگو</Button>}
          </Space>
        </Form.Item>
        <Button type="primary" onClick={save}>ذخیره مشخصات گزارش</Button>
      </Form>
    </ProCard>
    <Alert type="warning" showIcon message="محدودیت نسخه فعلی" description="این مشخصات فعلاً در حافظه همین مرورگر نگهداری می‌شود و هنوز به خروجی‌های PDF/Word یا حساب سازمانی متصل نیست." />
  </Space>;
}

function BackupAndHelp({ portal }: { portal: Portal }) {
  const [api, holder] = message.useMessage();
  const exportSettings = () => {
    const data = { appearance: localStorage.getItem(key(portal, "appearance")), report: localStorage.getItem(key(portal, "report")) };
    const blob = new Blob([JSON.stringify({ schema: 1, portal, ...data }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = `nemo-${portal}-preferences.json`; a.click(); URL.revokeObjectURL(url);
    api.success("فایل ترجیحات محیط آماده شد.");
  };
  const importSettings = (file: File) => { void file.text().then(raw => {
    const data = JSON.parse(raw) as { portal?: string; appearance?: string | null; report?: string | null };
    if (data.portal !== portal || (!data.appearance && !data.report)) throw new Error("فایل پشتیبان متعلق به این محیط نیست یا معتبر نیست.");
    if (data.appearance) localStorage.setItem(key(portal, "appearance"), data.appearance);
    if (data.report) localStorage.setItem(key(portal, "report"), data.report);
    api.success("ترجیحات محیط بازیابی شد."); window.location.reload();
  }).catch(e => api.error(e instanceof Error ? e.message : "بازیابی انجام نشد.")); return false; };
  return <Space direction="vertical" size={16} style={{ width: "100%" }}>
    {holder}
    <ProCard title="پشتیبان تنظیمات نمایشی" bordered>
      <Space wrap><Button onClick={exportSettings}>دریافت پشتیبان تنظیمات</Button><Upload accept=".json,application/json" showUploadList={false} beforeUpload={importSettings}><Button>بازیابی تنظیمات</Button></Upload></Space>
      <Alert style={{ marginTop: 16 }} type="warning" showIcon message="این پشتیبان فقط ترجیحات و هویت گزارش محلی را شامل می‌شود." description="این فایل شامل پروژه‌ها، شواهد، داده‌های انرژی، کاربران یا اطلاعات عملیاتی سازمان نیست و جایگزین پشتیبان‌گیری پایگاه داده محسوب نمی‌شود." />
    </ProCard>
    <ProCard title="راهنما و درباره نمو" bordered>
      <Typography.Paragraph>این بخش برای پیکربندی محیط {portal === "center" ? "مرکز انرژی" : "باشگاه انرژی"} است. تنظیمات دسترسی و عملیات حساس باید در Backend کنترل شوند.</Typography.Paragraph>
      <Typography.Paragraph type="secondary">نسخه فعلی رابط تنظیمات در حال توسعه است؛ قابلیت‌های ذخیره‌سازی سازمانی، مدیریت نقش‌ها و سربرگ خروجی پس از اتصال سرویس‌های متناظر فعال خواهند شد.</Typography.Paragraph>
    </ProCard>
  </Space>;
}

export function PortalSettingsPage({ portal }: { portal: Portal }) {
  const title = portal === "center" ? "تنظیمات مرکز انرژی" : "تنظیمات باشگاه انرژی";
  const items = [
    { key: "appearance", label: "ظاهر و نمایش", children: <Appearance portal={portal} /> },
    { key: "report", label: "سربرگ گزارش", children: <ReportBranding portal={portal} /> },
    { key: "security", label: "امنیت و سیاست‌ها", children: <SettingsPage /> },
    { key: "backup", label: "پشتیبان‌گیری و راهنما", children: <BackupAndHelp portal={portal} /> },
  ];
  return <PageContainer title={title} subTitle="پیکربندی مستقل محیط و ترجیحات نمایشی"><Card bordered={false}><Tabs destroyInactiveTabPane items={items} /></Card></PageContainer>;
}
