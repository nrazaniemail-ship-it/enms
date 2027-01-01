import { useState } from "react";
import {
  Alert, Button, Card, Col, Divider, Input, InputNumber, Radio, Row, Select,
  Space, Switch, Table, Tabs, Tag, Typography, Upload, message,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import { UploadOutlined } from "@ant-design/icons";
import { SettingsPage } from "./SettingsPage";
import { ROLES } from "./UsersPage";
import { PageHeading } from "./PageHeading";
import { LocalBackupPanel } from "./LocalBackupPanel";
import { PortalSecurityPanel } from "./PortalSecurityPanel";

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
  logo2?: string;
  palette?: string; fontFamily?: string; showBook?: boolean; showGuide?: boolean;
  floatingSide?: "left" | "right"; menuLayout?: "side" | "top"; dashboardStyle?: "cards" | "compact" | "analytics";
  reportTemplate?: string; reportColor?: string; paperSize?: string; orientation?: string;
  marginTop?: number; marginRight?: number; marginBottom?: number; marginLeft?: number;
  headingFont?: string; subheadingFont?: string; bodyFont?: string;
  headingSize?: number; subheadingSize?: number; bodySize?: number; tableSize?: number; lineSpacing?: number;
  pageNumber?: string; pageNumberPosition?: string; dateInHeader?: boolean;
};
const defaults: Preferences = {
  theme: "light", fontSize: 14, density: "comfortable", menuSide: "right",
  startCollapsed: false, company: "", reportTitle: "گزارش مدیریت انرژی",
  reportSubtitle: "", footer: "نمو | سامانه مدیریت انرژی", logo: "",
  palette: "#1677ff", fontFamily: "Tahoma", showBook: false, showGuide: false, floatingSide: "left",
  menuLayout: "side", dashboardStyle: "cards", reportTemplate: "classic", reportColor: "#1f3a8a",
  paperSize: "A4", orientation: "portrait", marginTop: 2.5, marginRight: 3.5, marginBottom: 1.2, marginLeft: 2.5,
  headingFont: "Tahoma", subheadingFont: "Tahoma", bodyFont: "Tahoma",
  headingSize: 14, subheadingSize: 12.5, bodySize: 11, tableSize: 10, lineSpacing: 0.9,
  pageNumber: "total", pageNumberPosition: "center", dateInHeader: true,
};
const keyOf = (portal: Portal) => `nemo:${portal}:settings`;
function readSettings(portal: Portal): Preferences {
  try { return { ...defaults, ...JSON.parse(localStorage.getItem(keyOf(portal)) ?? "{}") }; }
  catch { return defaults; }
}
function saveSettings(portal: Portal, value: Preferences) {
  localStorage.setItem(keyOf(portal), JSON.stringify(value));
  window.dispatchEvent(new Event("nemo-settings-changed"));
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
      <Divider />
      <Typography.Text>رنگ اصلی محیط</Typography.Text>
      <Radio.Group value={value.palette ?? "#1677ff"} onChange={(e) => set("palette", e.target.value)} optionType="button"
        options={[{value:"#1677ff",label:"آبی"},{value:"#2f855a",label:"سبز"},{value:"#d4a843",label:"طلایی"},{value:"#9b7bff",label:"بنفش"},{value:"#607d8b",label:"گرافیت"}]} />
      <Typography.Text>قلم برنامه</Typography.Text>
      <Select value={value.fontFamily ?? "Tahoma"} onChange={(v)=>set("fontFamily",v)} style={{display:"block",width:"100%"}}
        options={["Tahoma","Vazirmatn","Arial","B Nazanin","B Roya","Noto Sans Arabic"].map(x=>({value:x,label:x}))}/>
    </Card>
    <Card title="دکمه‌های شناور و چیدمان داشبورد" size="small">
      <Space direction="vertical">
        <Switch checked={!!value.showBook} onChange={v=>set("showBook",v)}/> نمایش کتابچه راهنما
        <Switch checked={!!value.showGuide} onChange={v=>set("showGuide",v)}/> نمایش راهنمای سریع
        <Radio.Group value={value.floatingSide ?? "left"} onChange={e=>set("floatingSide",e.target.value)} optionType="button" options={[{value:"left",label:"چپ"},{value:"right",label:"راست"}]}/>
        <Radio.Group value={value.menuLayout ?? "side"} onChange={e=>set("menuLayout",e.target.value)} optionType="button" options={[{value:"side",label:"منوی عمودی"},{value:"top",label:"منوی بالا"}]}/>
        <Radio.Group value={value.dashboardStyle ?? "cards"} onChange={e=>set("dashboardStyle",e.target.value)} optionType="button" options={[{value:"cards",label:"کارت‌محور"},{value:"compact",label:"فشرده"},{value:"analytics",label:"تحلیلی"}]}/>
      <Row gutter={12} style={{ marginTop: 12 }}>
        <Col xs={24} md={8}><Card size="small" className={value.dashboardStyle === "cards" || !value.dashboardStyle ? "dashboard-theme-preview selected" : "dashboard-theme-preview"}><div className="preview-cards"><i/><i/><i/></div><Typography.Text strong>کارت‌محور</Typography.Text><Typography.Text type="secondary">کارت‌های شاخص و دسترسی سریع</Typography.Text></Card></Col>
        <Col xs={24} md={8}><Card size="small" className={value.dashboardStyle === "compact" ? "dashboard-theme-preview selected" : "dashboard-theme-preview"}><div className="preview-compact"><i/><i/><i/><i/></div><Typography.Text strong>فشرده</Typography.Text><Typography.Text type="secondary">تراکم بیشتر و مرور سریع</Typography.Text></Card></Col>
        <Col xs={24} md={8}><Card size="small" className={value.dashboardStyle === "analytics" ? "dashboard-theme-preview selected" : "dashboard-theme-preview"}><div className="preview-analytics"><i/><i/><i/></div><Typography.Text strong>تحلیلی</Typography.Text><Typography.Text type="secondary">تمرکز بر تحلیل و روندها</Typography.Text></Card></Col>
      </Row>
      </Space>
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
      <div style={{ border: "1px solid #d9d9d9", borderTop: `4px solid ${value.reportColor ?? "#2f4a63"}`, borderRadius: 6, padding: 16, minHeight: 100, display: "flex", alignItems: "center", gap: 16 }}>
        {value.logo && <img src={value.logo} alt="لوگوی سازمان" style={{ maxWidth: 72, maxHeight: 72, objectFit: "contain" }} />}{value.logo2 && <img src={value.logo2} alt="لوگوی دوم" style={{ maxWidth: 48, maxHeight: 48, objectFit: "contain" }} />}
        <div style={{ flex: 1, textAlign: "center" }}>
          <Typography.Title level={5} style={{ margin: 0 }}>{value.company || "نام سازمان / مرکز"}</Typography.Title>
          <Typography.Text strong>{value.reportTitle}</Typography.Text>
          {value.reportSubtitle && <div><Typography.Text type="secondary">{value.reportSubtitle}</Typography.Text></div>}
          <div><Typography.Text type="secondary">{value.footer}</Typography.Text></div>
        </div>
      </div>
    </Card>
    <Card size="small" title="قالب و صفحه گزارش">
      <Row gutter={12}>
        <Col xs={24} md={12}><Typography.Text>قالب سربرگ</Typography.Text><Select style={{width:"100%"}} value={value.reportTemplate ?? "classic"} onChange={v=>set("reportTemplate",v)} options={[{value:"classic",label:"کلاسیک"},{value:"band",label:"نوار رنگی"},{value:"center",label:"مرکزچین"},{value:"minimal",label:"مینیمال"},{value:"none",label:"بدون سربرگ"}]}/></Col>
        <Col xs={24} md={12}><Typography.Text>رنگ سربرگ</Typography.Text><Input type="color" value={value.reportColor ?? "#1f3a8a"} onChange={e=>set("reportColor",e.target.value)}/></Col>
        <Col xs={24} md={12}><Typography.Text>اندازه صفحه</Typography.Text><Select style={{width:"100%"}} value={value.paperSize ?? "A4"} onChange={v=>set("paperSize",v)} options={["A4","A3","A5","Letter","Legal"].map(v=>({value:v,label:v}))}/></Col>
        <Col xs={24} md={12}><Typography.Text>جهت صفحه</Typography.Text><Radio.Group value={value.orientation ?? "portrait"} onChange={e=>set("orientation",e.target.value)} optionType="button" options={[{value:"portrait",label:"عمودی"},{value:"landscape",label:"افقی"}]}/></Col>
        {([["marginTop","بالا"],["marginRight","راست"],["marginBottom","پایین"],["marginLeft","چپ"]] as const).map(([k,l])=><Col xs={12} md={6} key={k}><Typography.Text>حاشیه {l} (cm)</Typography.Text><InputNumber min={0.3} max={6} step={0.1} value={value[k] ?? 2.5} onChange={v=>set(k,v??2.5)} style={{width:"100%"}}/></Col>)}
      </Row>
    </Card>
    <Card size="small" title="قلم و اندازه گزارش">
      <Row gutter={12}>
        {([["headingFont","headingSize","عنوان اصلی"],["subheadingFont","subheadingSize","عنوان فرعی"],["bodyFont","bodySize","متن"]] as const).map(([fk,sk,label])=><Col xs={24} md={8} key={fk}><Typography.Text>{label} — قلم</Typography.Text><Select style={{width:"100%"}} value={value[fk] ?? "Tahoma"} onChange={v=>set(fk,v)} options={["Tahoma","Vazirmatn","Arial","B Nazanin","B Roya"].map(v=>({value:v,label:v}))}/><Typography.Text>{label} — اندازه</Typography.Text><InputNumber min={7} max={40} value={value[sk] ?? 11} onChange={v=>set(sk,v??11)} style={{width:"100%"}}/></Col>)}
        <Col xs={12} md={8}><Typography.Text>اندازه جدول</Typography.Text><InputNumber min={6} max={40} value={value.tableSize ?? 10} onChange={v=>set("tableSize",v??10)} style={{width:"100%"}}/></Col>
        <Col xs={12} md={8}><Typography.Text>فاصله خطوط</Typography.Text><InputNumber min={0.7} max={2} step={0.05} value={value.lineSpacing ?? 0.9} onChange={v=>set("lineSpacing",v??0.9)} style={{width:"100%"}}/></Col>
      </Row>
      <Divider/>
      <Row gutter={12}>
        <Col xs={24} md={8}><Typography.Text>شماره‌گذاری</Typography.Text><Select style={{width:"100%"}} value={value.pageNumber ?? "total"} onChange={v=>set("pageNumber",v)} options={[{value:"none",label:"بدون شماره"},{value:"number",label:"۱"},{value:"page",label:"صفحه ۱"},{value:"total",label:"صفحه ۱ از ۱۰"}]}/></Col>
        <Col xs={24} md={8}><Typography.Text>موقعیت شماره</Typography.Text><Select style={{width:"100%"}} value={value.pageNumberPosition ?? "center"} onChange={v=>set("pageNumberPosition",v)} options={[{value:"right",label:"راست"},{value:"center",label:"وسط"},{value:"left",label:"چپ"}]}/></Col>
        <Col xs={24} md={8}><Typography.Text>تاریخ سربرگ</Typography.Text><Switch checked={value.dateInHeader !== false} onChange={v=>set("dateInHeader",v)}/></Col>
      </Row>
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
          <Upload accept="image/*" showUploadList={false} beforeUpload={(file) => {
            if (file.size > 1024 * 1024) { api.error("حجم لوگو باید کمتر از یک مگابایت باشد."); return false; }
            const reader = new FileReader(); reader.onload = () => set("logo2", String(reader.result ?? "")); reader.readAsDataURL(file); return false;
          }}><Button icon={<UploadOutlined />}>بارگذاری لوگوی دوم</Button></Upload>
          {value.logo2 && <Button danger onClick={() => set("logo2", "")}>حذف لوگوی دوم</Button>}
        </Space>
      </Space>
    </Card>
  </Space>;
}

function SecurityTab({ portal }: { portal: Portal }) {
  return <Space direction="vertical" size={16} style={{ width: "100%" }}>
    <PortalSecurityPanel />
    <SettingsPage />
    <LocalBackupPanel portal={portal} />
    <Alert type="warning" showIcon message="پشتیبان‌گیری از داده‌های عملیاتی"
      description="در حال حاضر API پشتیبان‌گیری و بازیابی کامل پایگاه داده در نمو تعریف نشده است. خروجی گرفتن از نسخه پشتیبان محلی، داده‌های همین پورتال را نیز شامل می‌شود." />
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
      <Typography.Paragraph>اطلاعات عملیاتی، پروژه‌ها و تنظیمات در حافظه محلی همین مرورگر ذخیره می‌شوند. برای نگهداری بلندمدت، مرتب نسخه پشتیبان دریافت کنید.</Typography.Paragraph>
      <Typography.Text type="secondary">نمو | سامانه جامع مدیریت انرژی مبتنی بر خانواده ISO 50000</Typography.Text>
    </Card>
  </Space>;
}

export function PortalSettingsPage({ portal }: { portal: Portal }) {
  const [value, setValue] = useState<Preferences>(() => readSettings(portal));
  const update = (next: Preferences) => { setValue(next); saveSettings(portal, next); };
  const items = [
    { key: "appearance", label: "ظاهر و نمایش", children: <AppearanceTab portal={portal} value={value} update={update} /> },
    { key: "header", label: "سربرگ گزارش", children: <ReportHeaderTab value={value} update={update} /> },
    { key: "security", label: "امنیت و پشتیبان‌گیری", children: <SecurityTab portal={portal} /> },
    { key: "access", label: "دسترسی و کاربران", children: <AccessTab /> },
    { key: "sample", label: "نمونه‌کار", children: <SampleTab portal={portal} /> },
    { key: "about", label: "راهنما و درباره", children: <AboutTab portal={portal} /> },
  ];
  return <div className="page-stack" style={{ padding: 24 }}>
    <PageHeading
      title={portal === "center" ? "تنظیمات مرکز انرژی" : "تنظیمات باشگاه انرژی"}
      subtitle={portal === "center"
        ? "مدیریت هویت مرکز، نقش‌ها و دسترسی‌های ارزیابی"
        : "پیکربندی محیط پیاده‌سازی استانداردهای انرژی و مدیریت سازمان"}
    />
    <Card className="content-card">
      <Tabs destroyInactiveTabPane items={items} />
    </Card>
  </div>;
}
