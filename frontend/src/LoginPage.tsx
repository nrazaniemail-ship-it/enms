import { useLogin } from "@refinedev/core";
import { Alert, Button, Card, Flex, Form, Input } from "antd";
import { API_CONFIGURED } from "./api";

type Values = { email: string; password: string };

export function LoginPage() {
  const { mutate, isPending, data } = useLogin<Values>();
  return (
    <Flex align="center" justify="center" style={{ minHeight: "100vh", padding: 16 }}>
      <Card title="ورود به نمو" style={{ width: 360 }}>
        {!API_CONFIGURED && <Alert type="warning" showIcon message="سرویس Backend هنوز به این نسخه متصل نشده است" description="رابط کاربری منتشر شده، اما برای فعال شدن ورود و عملیات سامانه باید نشانی امن API در تنظیمات انتشار ثبت و پیکربندی CORS و کوکی نشست در Backend تکمیل شود." style={{ marginBottom: 16 }} />}
        {data && !data.success && <Alert type="error" message={data.error?.message} style={{ marginBottom: 16 }} />}
        <Form<Values> layout="vertical" onFinish={(v) => mutate(v)}>
          <Form.Item label="ایمیل" name="email" rules={[{ required: true, type: "email", message: "ایمیل معتبر وارد کنید" }]}>
            <Input autoComplete="username" type="email" dir="ltr" disabled={!API_CONFIGURED} />
          </Form.Item>
          <Form.Item label="رمز عبور" name="password" rules={[{ required: true, message: "رمز را وارد کنید" }]}>
            <Input.Password autoComplete="current-password" dir="ltr" disabled={!API_CONFIGURED} />
          </Form.Item>
          <Button type="primary" htmlType="submit" block loading={isPending} disabled={!API_CONFIGURED}>ورود</Button>
        </Form>
      </Card>
    </Flex>
  );
}
