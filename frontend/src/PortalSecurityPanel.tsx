import { useEffect, useState } from "react";
import { Alert, Button, Card, Input, Space, Typography, message } from "antd";
import { api } from "./api";

type Me = { mfa_enabled?: boolean; role?: string };
type Enrollment = { otpauth_uri: string; manual_secret: string; expires_in_seconds: number };

export function PortalSecurityPanel() {
  const [enabled, setEnabled] = useState(false);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [events, setEvents] = useState<Array<{id:number;kind:string;at:string;ip?:string|null}>>([]);
  const [busy, setBusy] = useState(false);
  const [toast, holder] = message.useMessage();

  const refresh = async () => {
    const response = await api("/v1/auth/me");
    if (response.ok) {
      const me = await response.json() as Me;
      setEnabled(!!me.mfa_enabled);
      if (["admin", "center_head", "club_head"].includes(me.role ?? "")) {
        const audit = await api("/v1/auth/security/events");
        if (audit.ok) setEvents(await audit.json() as typeof events);
      }
    }
  };
  useEffect(() => { void refresh(); }, []);

  const start = async () => {
    setBusy(true);
    try {
      const response = await api("/v1/auth/mfa/enroll/start", {
        method: "POST", headers: {"Content-Type":"application/json"},
        body: JSON.stringify({current_password: password}),
      });
      if (!response.ok) throw new Error("شروع فعال‌سازی MFA ناموفق بود؛ رمز فعلی را بررسی و کلید سرور را کنترل کنید.");
      setEnrollment(await response.json() as Enrollment);
      setCode("");
    } catch (error) { toast.error(error instanceof Error ? error.message : "خطا در فعال‌سازی MFA"); }
    finally { setBusy(false); }
  };

  const confirm = async () => {
    setBusy(true);
    try {
      const response = await api("/v1/auth/mfa/enroll/confirm", {
        method: "POST", headers: {"Content-Type":"application/json"},
        body: JSON.stringify({code}),
      });
      if (!response.ok) throw new Error("کد یک‌بارمصرف معتبر نیست یا مهلت فعال‌سازی پایان یافته است.");
      const result = await response.json() as {recovery_codes:string[]};
      setRecoveryCodes(result.recovery_codes);
      setEnrollment(null);
      setEnabled(true);
      toast.success("احراز هویت دومرحله‌ای فعال شد.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "تأیید MFA ناموفق بود."); }
    finally { setBusy(false); }
  };

  const disable = async () => {
    setBusy(true);
    try {
      const response = await api("/v1/auth/mfa/disable", {
        method: "POST", headers: {"Content-Type":"application/json"},
        body: JSON.stringify({code}),
      });
      if (!response.ok) throw new Error("کد MFA معتبر نیست.");
      setEnabled(false); setCode(""); setRecoveryCodes([]);
      toast.success("MFA غیرفعال شد؛ نشست جاری نیز بسته شد.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "غیرفعال‌سازی ناموفق بود."); }
    finally { setBusy(false); }
  };

  return <Space direction="vertical" size={16} style={{width:"100%"}}>
    {holder}
    <Card size="small" title="احراز هویت دومرحله‌ای (TOTP)">
      <Alert type="info" showIcon message="امنیت ورود هر دو پورتال"
        description="MFA به هویت مشترک کاربر متصل است؛ نشست‌های مرکز انرژی و باشگاه انرژی همچنان مستقل باقی می‌مانند. کدهای بازیابی فقط یک‌بار نمایش داده می‌شوند." />
      <Typography.Paragraph style={{marginTop:12}}>
        وضعیت: <Typography.Text strong type={enabled ? "success" : "secondary"}>{enabled ? "فعال" : "غیرفعال"}</Typography.Text>
      </Typography.Paragraph>
      {!enabled && !enrollment && <>
        <Input.Password value={password} onChange={e=>setPassword(e.target.value)} placeholder="برای فعال‌سازی، رمز فعلی را وارد کنید" style={{maxWidth:420}} />
        <Button type="primary" loading={busy} disabled={!password} onClick={()=>void start()} style={{marginInlineStart:8}}>شروع فعال‌سازی</Button>
      </>}
      {enrollment && <>
        <Alert type="warning" showIcon message="کلید زیر را در برنامه احراز هویت (Authenticator) ثبت کنید."
          description={<Space direction="vertical"><Typography.Text copyable>{enrollment.manual_secret}</Typography.Text><Typography.Text type="secondary">مهلت تأیید: ۱۰ دقیقه</Typography.Text></Space>} style={{marginTop:12}} />
        <Input value={code} onChange={e=>setCode(e.target.value)} maxLength={6} inputMode="numeric" dir="ltr" placeholder="کد شش‌رقمی برنامه" style={{maxWidth:220,marginTop:12}} />
        <Button type="primary" loading={busy} disabled={code.length!==6} onClick={()=>void confirm()} style={{marginInlineStart:8}}>تأیید و فعال‌سازی</Button>
      </>}
      {enabled && <>
        <Input value={code} onChange={e=>setCode(e.target.value)} maxLength={6} inputMode="numeric" dir="ltr" placeholder="کد شش‌رقمی برای غیرفعال‌سازی" style={{maxWidth:260}} />
        <Button danger loading={busy} disabled={code.length!==6} onClick={()=>void disable()} style={{marginInlineStart:8}}>غیرفعال‌سازی MFA</Button>
      </>}
      {recoveryCodes.length>0 && <Alert type="warning" showIcon message="کدهای بازیابی را اکنون در محل امن ذخیره کنید؛ بعداً دوباره نمایش داده نمی‌شوند."
        description={<Typography.Paragraph copyable>{recoveryCodes.join("\n")}</Typography.Paragraph>} style={{marginTop:12}} />}
    </Card>
    {events.length>0 && <Card size="small" title="آخرین رویدادهای امنیتی">
      {events.map(event=><div key={event.id} style={{display:"flex",justifyContent:"space-between",gap:12,padding:"6px 0",borderBottom:"1px solid #f0f0f0"}}>
        <Typography.Text>{event.kind}</Typography.Text><Typography.Text type="secondary">{new Date(event.at).toLocaleString("fa-IR")} {event.ip ?? ""}</Typography.Text>
      </div>)}
    </Card>}
  </Space>;
}
