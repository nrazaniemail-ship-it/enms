import { useLogin } from "@refinedev/core";
import { Alert, Button, Card, Flex, Form, Input } from "antd";

type Values = { username: string; password: string };

export function LoginPage() {
  const { mutate, isPending, data } = useLogin<Values>();
  return (
    <Flex align="center" justify="center" style={{ minHeight: "100vh", padding: 16 }}>
      <Card title="ورود به نمو" style={{ width: 360 }}>
        {data && !data.success && <Alert type="error" message={data.error?.message} style={{ marginBottom: 16 }} />}
        <Form<Values> layout="vertical" onFinish={(v) => mutate(v)}>
          <Form.Item label="نام کاربری" name="username" rules={[{ required: true, message: "نام کاربری را وارد کنید" }]}>
            <Input autoComplete="username" dir="ltr" />
          </Form.Item>
          <Form.Item label="رمز عبور" name="password" rules={[{ required: true, message: "رمز را وارد کنید" }]}>
            <Input.Password autoComplete="current-password" dir="ltr" />
          </Form.Item>
          <Button type="primary" htmlType="submit" block loading={isPending}>ورود</Button>
        </Form>
      </Card>
    </Flex>
  );
}
