import { useCallback, useEffect, useState } from "react";
import { Alert, Button, Card, Flex, Form, Input, Spin, Typography } from "antd";
import { useLocation, useNavigate } from "react-router";
import { API_CONFIGURED, api, setCsrfToken } from "./api";

type Portal = "center" | "club";
type Identity = { id: number; username: string; display_name?: string; email?: string; role: string; portal: Portal; must_change_password: boolean };
type LoginValues = { username: string; password: string; otp?: string; recovery_code?: string };
type PasswordValues = { current_password: string; new_password: string; confirm_password: string };
type RecoveryValues = { identifier: string };

export function PortalAuthGate({ portal, children }: { portal: Portal; children: React.ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [recoveryMessage, setRecoveryMessage] = useState("");
  const portalName = portal === "center" ? "مرکز انرژی" : "باشگاه انرژی";

  const check = useCallback(async () => {
    if (!API_CONFIGURED) { setChecking(false); setIdentity(null); return; }
    try {
      const response = await api("/v1/auth/me");
      if (!response.ok) { setIdentity(null); return; }
      const data = await response.json() as Identity & { csrf_token?: string };
      setCsrfToken(data.csrf_token ?? "");
      setIdentity(data.portal === portal ? data : null);
    } catch { setIdentity(null); }
    finally { setChecking(false); }
  }, [portal]);

  useEffect(() => { setChecking(true); void check(); }, [check]);

  const login = async (values: LoginValues) => {
    setBusy(true); setError("");
    try {
      const response = await api("/v1/auth/login", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: values.username, password: values.password, portal, otp: values.otp || undefined, recovery_code: values.recovery_code || undefined }),
      });
      if (!response.ok) {
        setError(response.status === 429 ? "تعداد تلاش‌های ناموفق بیش از حد مجاز است؛ بعداً دوباره تلاش کنید." : "نام کاربری یا رمز عبور معتبر نیست.");
        return;
      }
      await check();
    } catch { setError("ارتباط با سرویس احراز هویت برقرار نشد."); }
    finally { setBusy(false); }
  };

  const requestRecovery = async (values: RecoveryValues) => {
    setRecoveryBusy(true); setRecoveryMessage("");
    try {
      const response = await api("/v1/auth/recovery/request", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: values.identifier.trim() }),
      });
      if (!response.ok) { setError("درخواست بازیابی ثبت نشد؛ ارتباط سرویس را بررسی کنید."); return; }
      setRecoveryMessage("اگر حساب واجد شرایط باشد، راهنمای بازیابی به ایمیل ثبت‌شده آن ارسال خواهد شد.");
    } catch { setError("ارتباط با سرویس احراز هویت برقرار نشد."); }
    finally { setRecoveryBusy(false); }
  };
  const changePassword = async (values: PasswordValues) => {
    if (values.new_password !== values.confirm_password) { setError("تکرار رمز عبور با رمز جدید یکسان نیست."); return; }
    setBusy(true); setError("");
    try {
      const response = await api("/v1/auth/password/change", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ current_password: values.current_password, new_password: values.new_password }),
      });
      if (!response.ok) { setError(response.status === 400 ? "رمز فعلی صحیح نیست." : "تغییر رمز عبور انجام نشد."); return; }
      // Password rotation revokes every session. Require a fresh login with the new password.
      setIdentity(null);
      navigate(portal === "center" ? "/center" : "/club", { replace: true, state: { passwordChanged: true } });
      setError("رمز عبور تغییر کرد؛ با رمز جدید وارد شوید.");
    } catch { setError("ارتباط با سرویس احراز هویت برقرار نشد."); }
    finally { setBusy(false); }
  };

  if (checking) return <Flex align="center" justify="center" style={{ minHeight: "100vh" }}><Spin size="large" /></Flex>;
  if (identity && identity.must_change_password) return <Flex align="center" justify="center" style={{ minHeight: "100vh", padding: 16 }}>
    <Card title="تغییر اجباری رمز عبور" style={{ width: 420, maxWidth: "100%" }}>
      <Alert type="warning" showIcon message="رمز اولیه حساب باید پیش از ورود به محیط برنامه تغییر کند." description="رمز جدید باید حداقل ۱۲ نویسه داشته باشد. پس از تغییر، نشست‌های قبلی بسته می‌شوند و باید دوباره وارد شوید." style={{ marginBottom: 16 }} />
      {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} />}
      <Form<PasswordValues> layout="vertical" onFinish={(v) => void changePassword(v)}>
        <Form.Item name="current_password" label="رمز فعلی" rules={[{ required: true }]}><Input.Password autoComplete="current-password" /></Form.Item>
        <Form.Item name="new_password" label="رمز جدید" rules={[{ required: true, min: 12, message: "رمز جدید باید حداقل ۱۲ نویسه باشد." }]}><Input.Password autoComplete="new-password" /></Form.Item>
        <Form.Item name="confirm_password" label="تکرار رمز جدید" rules={[{ required: true }]}><Input.Password autoComplete="new-password" /></Form.Item>
        <Button htmlType="submit" type="primary" block loading={busy}>ثبت رمز جدید</Button>
      </Form>
    </Card>
  </Flex>;
  if (!identity) return <Flex align="center" justify="center" style={{ minHeight: "100vh", padding: 16, background: "#f4f6f9" }}>
    <Card title={`ورود به ${portalName}`} style={{ width: 390, maxWidth: "100%" }}>
      <Typography.Paragraph type="secondary">برای ورود به این محیط، نام کاربری و رمز عبور حساب خود را وارد کنید.</Typography.Paragraph>
      {!API_CONFIGURED && <Alert type="error" showIcon message="سرویس احراز هویت پیکربندی نشده است." description="برای ورود امن، نشانی HTTPS سرویس Backend باید در VITE_API_BASE_URL تنظیم شود." style={{ marginBottom: 16 }} />}
      {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} />}
      {location.state && (location.state as { passwordChanged?: boolean }).passwordChanged && <Alert type="success" message="رمز عبور تغییر کرد؛ اکنون با رمز جدید وارد شوید." style={{ marginBottom: 16 }} />}
      <Form<LoginValues> layout="vertical" onFinish={(v) => void login(v)}>
        <Form.Item name="username" label="نام کاربری" rules={[{ required: true, min: 3, message: "نام کاربری معتبر وارد کنید" }]}><Input autoComplete="username" dir="ltr" disabled={!API_CONFIGURED} /></Form.Item>
        <Form.Item name="password" label="رمز عبور" rules={[{ required: true }]}><Input.Password autoComplete="current-password" dir="ltr" disabled={!API_CONFIGURED} /></Form.Item>\n        <Form.Item name="otp" label="کد یک‌بارمصرف (در صورت فعال بودن MFA)" extra="کد شش‌رقمی برنامه احراز هویت را وارد کنید."><Input inputMode="numeric" maxLength={6} dir="ltr" autoComplete="one-time-code" disabled={!API_CONFIGURED} /></Form.Item>\n        <Form.Item name="recovery_code" label="یا کد بازیابی یک‌بارمصرف"><Input dir="ltr" disabled={!API_CONFIGURED} /></Form.Item>
        <Button type="primary" htmlType="submit" block loading={busy} disabled={!API_CONFIGURED}>ورود</Button>
      </Form>
      <Button type="link" block onClick={() => { setRecoveryOpen((v) => !v); setRecoveryMessage(""); }}>فراموشی رمز عبور؟</Button>
      {recoveryOpen && <>
        {recoveryMessage && <Alert type="success" showIcon message={recoveryMessage} style={{ marginBottom: 12 }} />}
        <Form<RecoveryValues> layout="vertical" onFinish={(v) => void requestRecovery(v)}>
          <Form.Item name="identifier" label="نام کاربری یا ایمیل ثبت‌شده" rules={[{ required: true, min: 3 }]}><Input dir="ltr" autoComplete="username" disabled={!API_CONFIGURED} /></Form.Item>
          <Button htmlType="submit" block loading={recoveryBusy} disabled={!API_CONFIGURED}>ارسال راهنمای بازیابی</Button>
        </Form>
      </>}
      <Button type="link" block onClick={() => navigate("/")}>بازگشت به انتخاب محیط</Button>
    </Card>
  </Flex>;
  return <>{children}</>;
}
