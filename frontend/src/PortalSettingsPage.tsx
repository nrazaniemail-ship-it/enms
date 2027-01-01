import { useState } from "react";
import {
  Alert, Button, Card, Col, Divider, Input, InputNumber, Radio, Row, Select,
  Space, Switch, Table, Tabs, Tag, Typography, Upload, message,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import { DownloadOutlined, UploadOutlined } from "@ant-design/icons";
import { SettingsPage } from "./SettingsPage";
import { ROLES } from "./UsersPage";
import { PageHeading } from "./PageHeading";

type Portal = "center" | "club";
type Preferences = {
  theme: "light" | "dark" | "system";
  fontSize: number;
  density: "comfortable" | "compact";
  menuSide: "right" | "left";
  startCollapsed: boolean;
  company: string;
  reportTitle: string;
  reportSubtitle: string;
  footer: string;
  logo?: string;
};
const defaults: Preferences = {
  theme: "light", fontSize: 14, density: "comfortable", menuSide: "right",
  startCollapsed: false, company: "", reportTitle: "گزارش مدیریت انرژی",
  reportSubtitle: "", footer: "نمو | سامانه مدیریت انرژی", logo: "",
};
const keyOf = (portal: Portal) => `nemo:${portal}:settings`;
function readSettings(portal: Portal): Preferences {
  try { return { ...defaults, ...JSON.parse(localStorage.getItem(keyOf(portal)) ?? "{}") }; }
  catch { return defaults; }
}
function saveSettings(portal: Portal, value: Preferences) {
  localStorage.setItem(keyOf(portal), JSON.stringify(value));
}
function downloadSettings(portal: Portal, value: Preferences) {
  const blob = new Blob([JSON.stringify({ schema: "nemo-portal-settings-v1", portal, settings: value }, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = `nemo-${portal}-settings.json`; a.click();
  URL.revokeObjectURL(url);
}
const roleRows = [
  { role: "admin", read: true, write: true, approve: true, note: "مدیریت سامانه و سیاست‌های سازمان" },
  { role: "energy_manager", read: true, write: true, approve: true, note: "مدیریت انرژی و تأیید فعالیت‌های مجاز" },
  { role: "plant_engineer", read: true, write: true, approve: false, note: "ثبت و ویرایش داده‌های عملیاتی" },
  { role: "operator", read: true, write: false, approve: false, note: "مشاهده اطلاعات" },
  { role: "auditor", read: true, write: false, approve: false, note: "مشاهده شواهد و سوابق ممیزی" },
  { role: "executive", read: true, write: false, approve: false, note: "مشاهده مدیریتی" },
];
type RoleRow = typeof roleRows[number];

function AppearanceTab({ portal, value, update }: { portal: Portal; value: Preferences; update: (v: Preferences) => void }) {
  const set = <K extends keyof Preferences,>(k: K, v: Preferences[K]) => update({ ...value, [k]: v });
  return <Space direction="vertical" size={16} style={{ width: "100%" }}>
    <Card title="رنگ و پوسته محیط" size="small">
      <Radio.Group value={value.theme} onChange={(e) => set("theme", e.target.value)}
        optionType="button" options={[{ value: "light", label: "روشن" }, { value: "dark", label: "تیره" }, { value: "system", label: "مطابق سیستم" }]} />
      <Typography.Paragraph type="secondary" style={{ marginTop: 8, marginBottom: 0 }}>تنظیمات ظاهری برای محیط {portal === "center" ? "مرکز انرژی" : "باشگاه انرژی"} جداگانه نگهداری می‌شود.</Typography.Paragraph>
    </Card>
    <Card title="قلم و تراکم نمایش" size="small">
      <Row gutter={16}>
        <Col xs={24} md={12}><Typography.Text>اندازه متن</Typography.Text><InputNumber min={12} max={20} value={value.fontSize} onChange={(v) => set("fontSize", v ?? 14)} style={{ display: "block", width: "100%", marginTop: 6 }} /></Col>
        <Col xs={24} md={12}><Typography.Text>تراکم اطلاعات</Typography.Text><Select value={value.density} onChange={(v) => set("density", v)} style={{ display: "block", marginTop: 6 }} options={[{ value: "comfortable", label: "استاندارد" }, { value: "compact", label: "فشرده" }]} /></Col>
      </Row>
    </Card>
    <Card title="چیدمان منوی اصلی" size="small">
      <Space direction="vertical">
        <Typography.Text type="secondary">منوی عمودی راست‌چین مطابق زبان فارسی</Typography.Text>
        <Switch checked={value.startCollapsed} onChange={(v) => set("startCollapsed", v)} checkedChildren="شروع جمع‌شده" unCheckedChildren="شروع باز" />
      </Space>
      <Typography.Paragraph type="secondary" style={{ marginTop: 8, marginBottom: 0 }}>در حالت جمع‌شده، نشان تصویری مرکز انرژی و باشگاه انرژی در کنار عنوان‌های منو باقی می‌ماند.</Typography.Paragraph>
      <Button type="primary" onClick={() => window.location.reload()}>اعمال پوسته و چیدمان</Button>
    </Card>
  </Space>;
}

function ReportHeaderTab({ value, update }: { value: Preferences; update: (v: Preferences) => void }) {
  const [api, holder] = message.useMessage();
  const set = <K extends keyof Preferences,>(k: K, v: Preferences[K]) => update({ ...value, [k]: v });
  return <Space direction="vertical" size={16} style={{ width: "100%" }}>
    {holder}
    <Alert type="info" showIcon message="هویت و سربرگ خروجی‌ها"
      description="مشخصات این بخش در تنظیمات همین مرورگر ذخیره می‌شود. اتصال آن به قالب‌ساز PDF و Word در مرحله توسعه خروجی‌های گزارش انجام خواهد شد." />
    <Card size="small" title="پیش‌نمایش سربرگ">
      <div style={{ border: "1px solid #d9d9d9", borderTop: "4px solid #2f4a63", borderRadius: 6, padding: 16, minHeight: 100, display: "flex", alignItems: "center", gap: 16 }}>
        {value.logo && <img src={value.logo} alt="لوگوی سازمان" style={{ maxWidth: 72, maxHeight: 72, objectFit: "contain" }} />}
        <div style={{ flex: 1, textAlign: "center" }}>
          <Typography.Title level={5} style={{ margin: 0 }}>{value.company || "نام سازمان / مرکز"}</Typography.Title>
          <Typography.Text strong>{value.reportTitle}</Typography.Text>
          {value.reportSubtitle && <div><Typography.Text type="secondary">{value.reportSubtitle}</Typography.Text></div>}
          <div><Typography.Text type="secondary">{value.footer}</Typography.Text></div>
        </div>
      </div>
    </Card>
    <Card size="small" title="اطلاعات هویتی">
      <Space direction="vertical" style={{ width: "100%" }}>
        <Input value={value.company} onChange={(e) => set("company", e.target.value)} maxLength={100} placeholder="نام سازمان یا مرکز" />
        <Input value={value.reportTitle} onChange={(e) => set("reportTitle", e.target.value)} maxLength={120} placeholder="عنوان گزارش" />
        <Input value={value.reportSubtitle} onChange={(e) => set("reportSubtitle", e.target.value)} maxLength={180} placeholder="زیرعنوان گزارش" />
        <Input value={value.footer} onChange={(e) => set("footer", e.target.value)} maxLength={180} placeholder="متن پاورقی" />
        <Space wrap>
          <Upload accept="image/*" showUploadList={false} beforeUpload={(file) => {
            if (file.size > 1024 * 1024) { api.error("حجم لوگو باید کمتر از یک مگابایت باشد."); return false; }
            const reader = new FileReader();
            reader.onload = () => set("logo", String(reader.result ?? ""));
            reader.readAsDataURL(file); return false;
          }}><Button icon={<UploadOutlined />}>بارگذاری لوگو</Button></Upload>
          {value.logo && <Button danger onClick={() => set("logo", "")}>حذف لوگو</Button>}
        </Space>
      </Space>
    </Card>
  </Space>;
}

function SecurityTab() {
  return <Space direction="vertical" size={16} style={{ width: "100%" }}>
    <SettingsPage />
    <Alert type="warning" showIcon message="پشتیبان‌گیری از داده‌های عملیاتی"
      description="در حال حاضر API پشتیبان‌گیری و بازیابی کامل پایگاه داده در نمو تعریف نشده است. خروجی گرفتن از این صفحه فقط تنظیمات ظاهری و سربرگ را ذخیره می‌کند و جایگزین پشتیبان پایگاه داده نیست." />
  </Space>;
}

function AccessTab() {
  const columns: ColumnsType<RoleRow> = [
    { title: "نقش", dataIndex: "role", render: (v: string) => ROLES[v] ?? v },
    { title: "مشاهده", dataIndex: "read", render: (v: boolean) => v ? <Tag color="success">مجاز</Tag> : "—" },
    { title: "ثبت / ویرایش", dataIndex: "write", render: (v: boolean) => v ? <Tag color="success">مجاز</Tag> : "—" },
    { title: "تأیید", dataIndex: "approve", render: (v: boolean) => v ? <Tag color="success">مجاز</Tag> : "—" },
    { title: "شرح", dataIndex: "note" },
  ];
  return <Space direction="vertical" size={16} style={{ width: "100%" }}>
    <Alert type="info" showIcon message="ماتریس نقش‌های فعلی API"
      description="این جدول وضعیت مجوزهای پیاده‌سازی‌شده در Backend را نمایش می‌دهد و قابل ویرایش از رابط کاربری نیست؛ کنترل دسترسی واقعی در سرور اعمال می‌شود." />
    <Card size="small" title="نقش‌ها و سطح دسترسی"><Table<RoleRow> rowKey="role" size="small" pagination={false} dataSource={roleRows} columns={columns} scroll={{ x: true }} /></Card>
    <Card size="small" title="مدیریت کاربران"><UsersPage /></Card>
  </Space>;
}

function SampleTab({ portal }: { portal: Portal }) {
  return <Space direction="vertical" size={16} style={{ width: "100%" }}>
    {portal === "center" ? <>
      <Card title="نمونه چرخه ارزیابی" size="small">
        <Typography.Paragraph>۱. دریافت درخواست و تعیین دامنه ارزیابی</Typography.Paragraph>
        <Typography.Paragraph>۲. بررسی اظهارنامه انرژی و کفایت مستندات</Typography.Paragraph>
        <Typography.Paragraph>۳. برنامه‌ریزی ارزیابی و تخصیص ارزیابان</Typography.Paragraph>
        <Typography.Paragraph>۴. ثبت یافته‌ها، بازبینی فنی و تصمیم گواهی</Typography.Paragraph>
      </Card>
      <Alert type="info" showIcon message="نمونه آموزشی" description="این مسیر نمونه راهنمای نمو است و به‌تنهایی تصمیم یا گواهی رسمی ایجاد نمی‌کند." />
    </> : <>
      <Card title="نمونه مسیر باشگاه انرژی" size="small">
        <Typography.Title level={5}>ISO 50006 — EnPI و خط مبنای انرژی</Typography.Title>
        <Typography.Paragraph>مرزبندی انرژی ← گردآوری داده و متغیرهای مؤثر ← تعریف EnPI ← تعیین EnB ← نرمال‌سازی و پایش</Typography.Paragraph>
        <Divider />
        <Typography.Title level={5}>ISO 50001 — سیستم مدیریت انرژی</Typography.Title>
        <Typography.Paragraph>بازنگری انرژی ← شناسایی SEU ← اهداف و برنامه اقدام ← کنترل عملیاتی ← ممیزی داخلی و بازنگری مدیریت</Typography.Paragraph>
      </Card>
      <Alert type="info" showIcon message="نمونه مسیر اجرایی" description="گام‌های عملیاتی کامل در کاتالوگ استانداردهای انرژی و پرونده‌های باشگاه مدیریت می‌شوند." />
    </>}
  </Space>;
}

function AboutTab({ portal }: { portal: Portal }) {
  return <Space direction="vertical" size={16} style={{ width: "100%" }}>
    <Card title="راهنمای استفاده" size="small">
      {portal === "center"
        ? "مرکز انرژی برای دریافت و ارزیابی اظهارنامه‌ها، بررسی شواهد، مدیریت ارزیابان و کنترل چرخه تصمیم‌گیری ارزیابی طراحی شده است."
        : "باشگاه انرژی محیط اجرای برنامه‌های مدیریت انرژی، تعریف مرزها و داده‌های انرژی، محاسبه شاخص‌ها و خط مبنا و پیگیری بهبود عملکرد انرژی است."}
    </Card>
    <Card title="حریم خصوصی و نگهداری داده" size="small">
      <Typography.Paragraph>اطلاعات عملیاتی در Backend و پایگاه داده سازمان نگهداری می‌شود. تنظیمات ظاهری و سربرگ این صفحه در حافظه محلی مرورگر ذخیره می‌شود.</Typography.Paragraph>
      <Typography.Text type="secondary">نمو | سامانه جامع مدیریت انرژی مبتنی بر خانواده ISO 50000</Typography.Text>
    </Card>
  </Space>;
}

export function PortalSettingsPage({ portal }: { portal: Portal }) {
  const [value, setValue] = useState<Preferences>(() => readSettings(portal));
  const [api, holder] = message.useMessage();
  const update = (next: Preferences) => { setValue(next); saveSettings(portal, next); };
  const importSettings = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text());
      if (parsed.schema !== "nemo-portal-settings-v1" || parsed.portal !== portal || !parsed.settings || typeof parsed.settings !== "object") throw new Error("ساختار فایل یا محیط انتخاب‌شده معتبر نیست.");
      const next = { ...defaults, ...parsed.settings } as Preferences;
      update(next); api.success("تنظیمات این محیط بازیابی شد.");
    } catch (e) { api.error(e instanceof Error ? e.message : "فایل تنظیمات قابل خواندن نیست."); }
    return false;
  };
  const items = [
    { key: "appearance", label: "ظاهر و نمایش", children: <AppearanceTab portal={portal} value={value} update={update} /> },
    { key: "header", label: "سربرگ گزارش", children: <ReportHeaderTab value={value} update={update} /> },
    { key: "security", label: "امنیت و پشتیبان‌گیری", children: <SecurityTab /> },
    { key: "access", label: "دسترسی و کاربران", children: <AccessTab /> },
    { key: "sample", label: "نمونه‌کار", children: <SampleTab portal={portal} /> },
    { key: "about", label: "راهنما و درباره", children: <AboutTab portal={portal} /> },
  ];
  return <div className="page-stack" style={{ padding: 24 }}>
    {holder}
    <PageHeading
      title={portal === "center" ? "تنظیمات مرکز انرژی" : "تنظیمات باشگاه انرژی"}
      subtitle={portal === "center"
        ? "مدیریت هویت مرکز، نقش‌ها و دسترسی‌های ارزیابی"
        : "پیکربندی محیط پیاده‌سازی استانداردهای انرژی و مدیریت سازمان"}
      extra={<Space wrap>
        <Button icon={<DownloadOutlined />} onClick={() => { downloadSettings(portal, value); api.success("فایل تنظیمات این محیط آماده شد."); }}>پشتیبان تنظیمات</Button>
        <Upload accept=".json,application/json" showUploadList={false} beforeUpload={importSettings}><Button icon={<UploadOutlined />}>بازیابی تنظیمات</Button></Upload>
      </Space>}
    />
    <Card className="content-card">
      <Tabs destroyInactiveTabPane items={items} />
    </Card>
  </div>;
}
