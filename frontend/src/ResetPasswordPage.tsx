import { useMemo, useState } from "react";
import { Alert, Button, Card, Flex, Form, Input, Typography } from "antd";
import { useNavigate, useSearchParams } from "react-router";
import { api } from "./api";

type Values = { new_password: string; confirm_password: string };

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = useMemo(() => params.get("token") ?? new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "", [params]);
  const purpose = useMemo(() => params.get("purpose") ?? "recovery", [params]);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  const finish = () => {
    setDone(true);
    window.history.replaceState({}, document.title, window.location.pathname);
  };

  const verifyEmail = async () => {
    setBusy(true);
    setError("");
    try {
      const response = await api("/v1/auth/email/change/confirm", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      if (!response.ok) { setError("پیوند تأیید نشانی ایمیل نامعتبر یا منقضی شده است."); return; }
      finish();
    } catch { setError("ارتباط با سرویس احراز هویت برقرار نشد."); }
    finally { setBusy(false); }
  };

  const submit = async (values: Values) => {
    if (values.new_password !== values.confirm_password) {
      setError("تکرار رمز عبور با رمز جدید یکسان نیست.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await api("/v1/auth/recovery/redeem", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, new_password: values.new_password }),
      });
      if (!response.ok) {
        setError(response.status === 400 ? "پیوند فعال‌سازی یا بازیابی نامعتبر یا منقضی شده است." : "ثبت رمز عبور انجام نشد.");
        return;
      }
      finish();
    } catch { setError("ارتباط با سرویس احراز هویت برقرار نشد."); }
    finally { setBusy(false); }
  };

  return <Flex align="center" justify="center" style={{ minHeight: "100vh", padding: 16 }}>
    <Card title="فعال‌سازی حساب / بازیابی رمز عبور" style={{ width: 420, maxWidth: "100%" }}>
      {done ? <>
        <Alert type="success" showIcon
          message={purpose === "email_change" ? "نشانی ایمیل با موفقیت تأیید شد." : "رمز عبور با موفقیت ثبت شد."}
          description={purpose === "email_change" ? "نشانی جدید اکنون به حساب شما متصل است." : "اکنون با نام کاربری و رمز جدید وارد شوید."} />
        <Button type="primary" block style={{ marginTop: 16 }} onClick={() => navigate("/", { replace: true })}>رفتن به صفحه ورود</Button>
      </> : <>
        <Typography.Paragraph type="secondary">
          {purpose === "email_change" ? "برای تأیید مالکیت نشانی ایمیل جدید، پیوند یک‌بارمصرف را تأیید کنید." : "رمز جدید باید حداقل ۱۲ نویسه داشته باشد. پیوند یک‌بارمصرف و دارای مهلت اعتبار محدود است."}
        </Typography.Paragraph>
        {!token && <Alert type="error" message="توکن فعال‌سازی یا بازیابی در پیوند وجود ندارد." />}
        {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} />}
        {purpose === "email_change" ? (
          <Button type="primary" block loading={busy} disabled={!token} onClick={() => void verifyEmail()}>تأیید نشانی ایمیل</Button>
        ) : (
          <Form<Values> layout="vertical" onFinish={(v) => void submit(v)}>
            <Form.Item name="new_password" label="رمز عبور جدید" rules={[{ required: true }, { min: 12, message: "رمز باید حداقل ۱۲ نویسه باشد." }]}>
              <Input.Password autoComplete="new-password" dir="ltr" disabled={!token} />
            </Form.Item>
            <Form.Item name="confirm_password" label="تکرار رمز عبور جدید" rules={[{ required: true }]}>
              <Input.Password autoComplete="new-password" dir="ltr" disabled={!token} />
            </Form.Item>
            <Button type="primary" htmlType="submit" block loading={busy} disabled={!token}>ثبت رمز جدید</Button>
          </Form>
        )}
      </>}
    </Card>
  </Flex>;
}
