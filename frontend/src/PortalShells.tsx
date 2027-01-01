import { useEffect, useState } from "react";
import "./portal-shell.css";
import { Avatar, Button, ConfigProvider, Form, Input, Modal, Segmented, Space, Typography, theme } from "antd";
import { LogoutOutlined, UserOutlined } from "@ant-design/icons";
import { ProLayout } from "@ant-design/pro-components";
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from "react-router";
import { PORTAL_REGISTRY, getPortalMenu, type PortalDefinition } from "./PortalRegistry";
import { useCenterPortal, useClubPortal } from "./PortalContexts";
import { api } from "./api";

type EmailChangeValues = { current_password: string; new_email: string };
type PortalPreferences = { startCollapsed?: boolean; theme?: "light" | "dark" | "system"; fontSize?: number; density?: "compact" | "comfortable"; palette?: string; fontFamily?: string; menuLayout?: "side" | "top"; showBook?: boolean; showGuide?: boolean; floatingSide?: "left" | "right" };
function readPreferences(key: string): PortalPreferences {
  try { return JSON.parse(localStorage.getItem(key) ?? "{}") as PortalPreferences; }
  catch { return {}; }
}
function PortalShellLayout({ portal }: { portal: PortalDefinition }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [preferences, setPreferences] = useState(() => readPreferences(portal.settingsKey));
  const [collapsed, setCollapsed] = useState(() => Boolean(preferences.startCollapsed));
  const [username, setUsername] = useState("کاربر");
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [emailBusy, setEmailBusy] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordForm] = Form.useForm<{ current_password: string; new_password: string; confirm_password: string }>();
  const [emailForm] = Form.useForm<EmailChangeValues>();
  const submitEmailChange = async (values: EmailChangeValues) => {
    setEmailBusy(true);
    try {
      const response = await api("/v1/auth/email/change/request", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ current_password: values.current_password, new_email: values.new_email.trim() }),
      });
      if (!response.ok) { Modal.error({ title: response.status === 400 ? "رمز فعلی صحیح نیست." : "درخواست تغییر ایمیل انجام نشد." }); return; }
      setEmailOpen(false); emailForm.resetFields();
      Modal.success({ title: "پیوند تأیید ارسال شد", content: "برای تأیید مالکیت نشانی جدید، پیوند یک‌بارمصرف به همان ایمیل ارسال شده است. تا پیش از تأیید، ایمیل قبلی معتبر می‌ماند." });
    } catch { Modal.error({ title: "ارتباط با سرویس هویت برقرار نشد." }); }
    finally { setEmailBusy(false); }
  };
  const submitPasswordChange = async (values: { current_password: string; new_password: string; confirm_password: string }) => {
    if (values.new_password !== values.confirm_password) { Modal.error({ title: "تکرار رمز جدید یکسان نیست." }); return; }
    setPasswordBusy(true);
    try {
      const response = await api("/v1/auth/password/change", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ current_password: values.current_password, new_password: values.new_password }),
      });
      if (!response.ok) { Modal.error({ title: response.status === 400 ? "رمز فعلی صحیح نیست." : "تغییر رمز انجام نشد." }); return; }
      setPasswordOpen(false);
      passwordForm.resetFields();
      Modal.success({ title: "رمز عبور تغییر کرد", content: "برای ادامه، دوباره وارد سامانه شوید." });
      navigate("/");
    } catch { Modal.error({ title: "ارتباط با سرویس هویت برقرار نشد." }); }
    finally { setPasswordBusy(false); }
  };
  useEffect(() => { let alive = true; void api("/v1/auth/me").then(async (r) => { if (r.ok) { const d = await r.json() as { username?: string; display_name?: string }; if (alive) setUsername(d.display_name ?? d.username ?? "کاربر"); } }).catch(() => undefined); return () => { alive = false; }; }, [portal.id]);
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

  const portalName = portal.id === "center" ? "مرکز انرژی" : "باشگاه انرژی";
  return <ConfigProvider theme={{
    algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
    token: { fontSize: preferences.fontSize ?? 14, colorPrimary: preferences.palette ?? "#1677ff", fontFamily: preferences.fontFamily ?? "Tahoma, sans-serif", lineHeight: preferences.density === "compact" ? 1.35 : 1.5715 },
  }}>
    <ProLayout
      collapsed={collapsed}
      onCollapse={setCollapsed}
      title={portal.title}
      headerRender={() => <header className="nemo-topbar">
        <div className="nemo-topbar-brand"><img src={`${import.meta.env.BASE_URL}nemo-logo.png`} alt="نمو"/><div><strong>نمو</strong><small>سامانه مدیریت انرژی</small></div></div>
        <div className="nemo-topbar-portal">{portalName}</div>
        <Space className="nemo-topbar-user"><Avatar icon={<UserOutlined/>}/><Typography.Text>{username}</Typography.Text><Button size="small" onClick={() => setPasswordOpen(true)}>تغییر رمز</Button><Button size="small" onClick={() => setEmailOpen(true)}>تغییر ایمیل</Button><Button size="small" icon={<LogoutOutlined/>} onClick={() => { void api("/v1/auth/logout", { method: "POST" }).then((r) => { if (r.ok || r.status === 401) navigate("/"); else Modal.error({ title: "خروج ناموفق بود", content: "ارتباط با سرویس احراز هویت را بررسی کنید." }); }).catch(() => Modal.error({ title: "خروج ناموفق بود" })); }}>خروج</Button></Space>
      </header>}
      logo={<img src={`${import.meta.env.BASE_URL}nemo-logo.png`} alt="نمو" style={{ width: 42, height: 42, objectFit: "contain" }} />}
      layout={preferences.menuLayout === "top" ? "top" : "mix"}
      location={{ pathname }}
      route={{ path: "/", routes: menu }}
      menuItemRender={(item, dom) => <Link to={String(item.path ?? "/")}>{dom}</Link>}
      actionsRender={() => [
        <Segmented key="portal-switch" value={portal.id}
          options={[{ label: "باشگاه انرژی", value: "club" }, { label: "مرکز انرژی", value: "center" }]}
          onChange={(value) => navigate(value === "center" ? "/center" : "/club")} />,
        ...(preferences.showBook ? [<Button key="guidebook" size="small" style={{position:"fixed",bottom:76,[preferences.floatingSide === "right" ? "right" : "left"]:16,zIndex:1000}}
          onClick={() => Modal.info({title:"کتابچه راهنمای نمو",content: portal.id === "center"
            ? "مرکز انرژی برای دریافت درخواست، ارزیابی اظهارنامه و شواهد، مدیریت ارزیابان و ثبت تصمیم مستقل ارزیابی استفاده می‌شود."
            : "باشگاه انرژی برای پیاده‌سازی استانداردها، ثبت داده‌های انرژی، تعریف شاخص و خط مبنا و پیگیری اقدامات بهبود استفاده می‌شود."})}>کتابچه راهنما</Button>] : []),
        ...(preferences.showGuide ? [<Button key="quickguide" size="small" type="primary" style={{position:"fixed",bottom:28,[preferences.floatingSide === "right" ? "right" : "left"]:16,zIndex:1000}}
          onClick={() => Modal.info({title:"راهنمای سریع",content: portal.id === "center"
            ? "۱. پرونده ارزیابی را انتخاب کنید. ۲. اظهارنامه و شواهد را بررسی کنید. ۳. یافته‌ها و بازبینی فنی را ثبت کنید. ۴. تصمیم را در گردش‌کار مستقل ثبت کنید."
            : "۱. پروژه استاندارد را ایجاد کنید. ۲. جایگاه زنجیره فولاد و دامنه را تعیین کنید. ۳. داده‌های انرژی و تولید را ثبت کنید. ۴. شاخص، خط مبنا و اقدامات بهبود را پیگیری کنید."})}>راهنمای سریع</Button>] : []),
      ]}
    >
      <Routes>
        {childRoutes.map((route, index) => <Route key={index} path={route.path} element={route.element} />)}
        <Route path="*" element={<Navigate to={portal.id === "center" ? "/center" : "/org/dashboard"} replace />} />
      </Routes>
      <Modal open={emailOpen} title="تغییر ایمیل تماس" okText="ارسال پیوند تأیید" cancelText="انصراف" confirmLoading={emailBusy}
        onCancel={() => setEmailOpen(false)} onOk={() => emailForm.submit()} destroyOnClose>
        <Form form={emailForm} layout="vertical" onFinish={(v) => void submitEmailChange(v)}>
          <Form.Item name="current_password" label="رمز فعلی" rules={[{ required: true }]}><Input.Password autoComplete="current-password" /></Form.Item>
          <Form.Item name="new_email" label="ایمیل جدید" rules={[{ required: true, type: "email", message: "ایمیل معتبر وارد کنید." }]}><Input dir="ltr" autoComplete="email" /></Form.Item>
        </Form>
      </Modal>
      <Modal open={passwordOpen} title="تغییر رمز عبور" okText="ثبت رمز جدید" cancelText="انصراف" confirmLoading={passwordBusy}
        onCancel={() => setPasswordOpen(false)} onOk={() => passwordForm.submit()} destroyOnClose>
        <Form form={passwordForm} layout="vertical" onFinish={(v) => void submitPasswordChange(v)}>
          <Form.Item name="current_password" label="رمز فعلی" rules={[{ required: true }]}><Input.Password autoComplete="current-password"/></Form.Item>
          <Form.Item name="new_password" label="رمز جدید" rules={[{ required: true, min: 12, message: "رمز جدید باید حداقل ۱۲ نویسه باشد." }]}><Input.Password autoComplete="new-password"/></Form.Item>
          <Form.Item name="confirm_password" label="تکرار رمز جدید" rules={[{ required: true }]}><Input.Password autoComplete="new-password"/></Form.Item>
        </Form>
      </Modal>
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
