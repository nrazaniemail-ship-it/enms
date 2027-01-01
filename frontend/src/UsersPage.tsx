import { ModalForm, PageContainer, ProFormSelect, ProFormText, ProTable } from "@ant-design/pro-components";
import { PlusOutlined } from "@ant-design/icons";
import { Alert, Button, Card, message, Select, Switch, Table, Tag } from "antd";
import { useRef } from "react";
import type { ActionType } from "@ant-design/pro-components";
import { api } from "./api";

type User = { id: number; username: string; role: string; is_active: boolean };
export const ROLES: Record<string, string> = {
  admin: "مدیر سامانه", energy_manager: "مدیر انرژی", plant_engineer: "مهندس واحد",
  operator: "اپراتور", auditor: "ممیز", executive: "مدیر ارشد (فقط مشاهده)",
};
const JSON_H = { "Content-Type": "application/json" };

const roleMatrix = Object.entries(ROLES).map(([role, label]) => ({
  role, label, read: true, write: ["admin", "energy_manager", "plant_engineer"].includes(role), approve: ["admin", "energy_manager"].includes(role),
}));

export function UsersPage({ portal = "club" }: { portal?: "club" | "center" }) {
  const table = useRef<ActionType | undefined>(undefined);
  const patch = async (id: number, body: object) => {
    const res = await api(`/v1/users/${id}`, { method: "PATCH", headers: JSON_H, body: JSON.stringify(body) });
    if (res.status === 409) message.error("نمی‌توانید دسترسی خودتان را کم یا حساب خودتان را غیرفعال کنید");
    else if (!res.ok) message.error("تغییر انجام نشد");
    else message.success("ذخیره شد؛ نشست‌های فعال این کاربر بسته شد");
    table.current?.reload();
  };

  return (
    <PageContainer title="کاربران" subTitle={portal === "center" ? "مدیریت کاربران مرکز انرژی و نقش‌های ارزیابی" : "مدیریت اعضای باشگاه انرژی و سطح دسترسی آنان"}>
      {portal === "center" && <>
        <Alert type="info" showIcon style={{ marginBottom: 16 }}
          message="ماتریس نقش‌ها و اختیارات"
          description="این ماتریس صرفاً نمایشی است و از نقش‌های تعریف‌شده در Backend استخراج شده؛ تغییر نقش کاربران از طریق API مدیریت کاربران انجام می‌شود." />
        <Card size="small" title="نقش‌ها و دامنه مجاز عملیات" style={{ marginBottom: 16 }}>
          <Table rowKey="role" size="small" pagination={false} dataSource={roleMatrix} scroll={{ x: true }}
            columns={[
              { title: "نقش", dataIndex: "label" },
              { title: "مشاهده", dataIndex: "read", render: () => <Tag color="success">مجاز</Tag> },
              { title: "ثبت و ویرایش", dataIndex: "write", render: (v: boolean) => v ? <Tag color="success">مجاز</Tag> : <Tag>غیرمجاز</Tag> },
              { title: "تأیید", dataIndex: "approve", render: (v: boolean) => v ? <Tag color="success">مجاز</Tag> : <Tag>غیرمجاز</Tag> },
            ]} />
        </Card>
      </>}
      <ProTable<User> actionRef={table} rowKey="id" search={false} options={false} pagination={false}
        request={async () => {
          const res = await api("/v1/users");
          if (res.status === 401) window.location.assign("/login");
          if (res.status === 403) message.error("برای مشاهده و مدیریت کاربران، نقش مدیر سامانه لازم است.");
          return { data: res.ok ? await res.json() : [], success: res.ok };
        }}
        toolBarRender={() => [
          <ModalForm<{ username: string; password: string; role: string }> key="new" title="کاربر جدید"
            trigger={<Button type="primary" icon={<PlusOutlined />}>کاربر جدید</Button>}
            modalProps={{ destroyOnClose: true }}
            onFinish={async (v) => {
              const res = await api("/v1/users", { method: "POST", headers: JSON_H, body: JSON.stringify(v) });
              if (res.status === 409) { message.error("این نام کاربری قابل استفاده نیست"); return false; }
              if (!res.ok) { message.error("کاربر ساخته نشد؛ مقدارها را کنترل کنید"); return false; }
              message.success("کاربر ساخته شد. رمز اولیه را به‌صورت امن به او بدهید و بخواهید آن را تغییر دهد.");
              table.current?.reload();
              return true;
            }}>
            <ProFormText name="username" label="نام کاربری" fieldProps={{ dir: "ltr", autoComplete: "off" }}
              rules={[{ required: true, pattern: /^[A-Za-z0-9._-]{3,64}$/, message: "۳ تا ۶۴ نویسهٔ انگلیسی، رقم، نقطه، خط تیره یا زیرخط" }]} />
            <ProFormText.Password name="password" label="رمز اولیه" fieldProps={{ dir: "ltr", autoComplete: "new-password" }}
              rules={[{ required: true, min: 12, message: "حداقل ۱۲ نویسه" }]} />
            <ProFormSelect name="role" label="نقش" rules={[{ required: true }]}
              options={Object.entries(ROLES).map(([value, label]) => ({ value, label }))} />
          </ModalForm>,
        ]}
        columns={[
          { title: "نام کاربری", dataIndex: "username" },
          { title: "نقش", dataIndex: "role", render: (_, u) => (
            <Select value={u.role} style={{ width: 200 }} onChange={(role) => patch(u.id, { role })}
              options={Object.entries(ROLES).map(([value, label]) => ({ value, label }))} />) },
          { title: "فعال", dataIndex: "is_active", render: (_, u) => (
            <Switch checked={u.is_active} onChange={(is_active) => patch(u.id, { is_active })} />) },
        ]} />
    </PageContainer>
  );
}
