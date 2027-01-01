import { useEffect, useMemo, useState } from "react";
import {
  Alert, Button, Card, Descriptions, Empty, Form, Input, InputNumber, Modal, Popconfirm,
  Select, Space, Switch, Table, Tabs, Tag, Typography, message,
} from "antd";
import {
  ArrowRightOutlined, CopyOutlined, DeleteOutlined, EditOutlined, KeyOutlined, PlusOutlined,
} from "@ant-design/icons";
import { useNavigate, useParams } from "react-router";

type Portal = "center" | "club";
type UserRecord = {
  id: string;
  code: string;
  name: string;
  email: string;
  phone?: string;
  role: string;
  roles: string[];
  directoryType?: string;
  organization?: string;
  specialties: string[];
  experienceYears?: number;
  declarationExperience?: number;
  assessmentExperience?: number;
  qualificationStatus?: string;
  active: boolean;
  credentialStatus: "none" | "temporary" | "active";
  createdAt: string;
};
type UserFormValues = {
  name: string; email: string; phone?: string; role: string; roles?: string[];
  directoryType?: string; organization?: string; specialties?: string[];
  experienceYears?: number; declarationExperience?: number; assessmentExperience?: number; qualificationStatus?: string; active?: boolean;
};

const { Title, Text } = Typography;
const STORE: Record<Portal, string> = { center: "nemo:center:users:v1", club: "nemo:club:users:v1" };
const CENTER_ROLES: Record<string, string> = {
  center_head: "رئیس مرکز", lead_assessor: "سرارزیاب", assessor: "ارزیاب",
  center_staff: "کارشناس مرکز", excellence_officer: "مسئول تعالی سازمان",
};
export const ROLES: Record<string, string> = {
  admin: "مدیر سامانه", energy_manager: "مدیر انرژی", plant_engineer: "مهندس واحد",
  operator: "اپراتور", auditor: "ممیز", executive: "مدیر ارشد (فقط مشاهده)",
};
const TYPE_LABELS: Record<string, string> = {
  assessor: "ارزیاب / سرارزیاب", center_staff: "کارشناس مرکز", excellence_officer: "مسئول تعالی سازمان",
};
const QUALIFICATION: Record<string, string> = {
  pending: "در انتظار", qualified: "تأییدشده", suspended: "معلق", expired: "منقضی",
};
const ROLE_MATRIX = [
  { role: "admin", read: true, write: true, approve: true },
  { role: "energy_manager", read: true, write: true, approve: true },
  { role: "plant_engineer", read: true, write: true, approve: false },
  { role: "operator", read: true, write: false, approve: false },
  { role: "auditor", read: true, write: false, approve: false },
  { role: "executive", read: true, write: false, approve: false },
];

function readUsers(portal: Portal): UserRecord[] {
  try {
    const value = JSON.parse(localStorage.getItem(STORE[portal]) ?? "[]");
    return Array.isArray(value) ? value as UserRecord[] : [];
  } catch { return []; }
}
function saveUsers(portal: Portal, users: UserRecord[]) {
  localStorage.setItem(STORE[portal], JSON.stringify(users));
}
function newId() {
  return globalThis.crypto?.randomUUID?.() ?? `user-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
function makeCode(portal: Portal, role: string, users: UserRecord[]) {
  const prefix = portal === "center"
    ? ({ center_head: "HD", lead_assessor: "LA", assessor: "AS", center_staff: "ST", excellence_officer: "EO" } as Record<string, string>)[role] ?? "ST"
    : ({ admin: "AD", energy_manager: "EM", plant_engineer: "PE", operator: "OP", auditor: "AU", executive: "EX" } as Record<string, string>)[role] ?? "MB";
  const seq = String(users.length + 1).padStart(4, "0");
  return `${portal === "center" ? "C" : "B"}-${prefix}-${seq}`;
}
function roleLabel(portal: Portal, role: string) {
  return (portal === "center" ? CENTER_ROLES : ROLES)[role] ?? role;
}
function temporaryPassword() {
  const bytes = new Uint8Array(12);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (v) => (v % 36).toString(36)).join("");
}

function UserFormModal({ portal, target, onClose, onSaved }: {
  portal: Portal; target: UserRecord | "new" | null; onClose: () => void; onSaved: () => void;
}) {
  const [form] = Form.useForm<UserFormValues>();
  const [saving, setSaving] = useState(false);
  const [api, holder] = message.useMessage();
  const center = portal === "center";
  const roleOptions = Object.entries(center ? CENTER_ROLES : ROLES).map(([value, label]) => ({ value, label }));
  const save = async () => {
    const values = await form.validateFields();
    setSaving(true);
    try {
      const users = readUsers(portal);
      if (target === "new") {
        const role = values.role;
        const record: UserRecord = {
          id: newId(), code: makeCode(portal, role, users), name: values.name.trim(),
          email: values.email.trim().toLowerCase(), phone: values.phone?.trim(),
          role, roles: center ? Array.from(new Set([role, ...(values.roles ?? [])])) : [role],
          directoryType: values.directoryType, organization: values.organization,
          specialties: values.specialties ?? [], experienceYears: values.experienceYears,
          declarationExperience: values.declarationExperience, assessmentExperience: values.assessmentExperience,
          qualificationStatus: center ? "pending" : undefined, active: true,
          credentialStatus: "none", createdAt: new Date().toISOString(),
        };
        saveUsers(portal, [...users, record]);
      } else if (target) {
        saveUsers(portal, users.map((u) => u.id === target.id ? {
          ...u, name: values.name.trim(), email: values.email.trim().toLowerCase(),
          phone: values.phone?.trim(), role: values.role,
          roles: center ? Array.from(new Set([values.role, ...(values.roles ?? [])])) : [values.role],
          directoryType: values.directoryType, organization: values.organization,
          specialties: values.specialties ?? [], experienceYears: values.experienceYears,
          declarationExperience: values.declarationExperience, assessmentExperience: values.assessmentExperience,
          qualificationStatus: values.qualificationStatus, active: values.active ?? true,
        } : u));
      }
      onClose();
      api.success("پروفایل ذخیره شد.");
      onSaved();
    } catch (error) {
      if (error && typeof error === "object" && "errorFields" in error) return;
      api.error("ذخیره پروفایل انجام نشد.");
    } finally { setSaving(false); }
  };
  return <Modal open={target !== null} title={target === "new" ? "پروفایل جدید" : "ویرایش پروفایل"}
    okText="ذخیره" cancelText="انصراف" confirmLoading={saving} onOk={() => void save()}
    onCancel={onClose} destroyOnClose
    afterOpenChange={(open) => {
      if (!open) return;
      form.resetFields();
      if (target && target !== "new") form.setFieldsValue({
        name: target.name, email: target.email, phone: target.phone, role: target.role,
        roles: target.roles, directoryType: target.directoryType, organization: target.organization,
        specialties: target.specialties, experienceYears: target.experienceYears,
        declarationExperience: target.declarationExperience, assessmentExperience: target.assessmentExperience,
        qualificationStatus: target.qualificationStatus, active: target.active,
      });
      else form.setFieldsValue({ role: center ? "assessor" : "operator", roles: ["assessor"], directoryType: "assessor", active: true, specialties: [] });
    }}>
    {holder}
    <Form form={form} layout="vertical" requiredMark={false}>
      <Form.Item name="name" label="نام و نام خانوادگی" rules={[{ required: true, message: "نام را وارد کنید." }]}><Input maxLength={120} /></Form.Item>
      <Form.Item name="email" label="ایمیل (نام کاربری ورود)" rules={[{ required: true, type: "email", message: "ایمیل معتبر وارد کنید." }]}><Input dir="ltr" /></Form.Item>
      <Form.Item name="phone" label="تلفن همراه"><Input dir="ltr" /></Form.Item>
      <Form.Item name="role" label={center ? "نقش اصلی" : "نقش سازمانی"} rules={[{ required: true }]}>
        <Select options={roleOptions} />
      </Form.Item>
      {center && <>
        <Form.Item name="roles" label="نقش‌های تکمیلی"><Select mode="multiple" options={roleOptions} /></Form.Item>
        <Form.Item name="directoryType" label="نوع پروفایل"><Select options={Object.entries(TYPE_LABELS).map(([value, label]) => ({ value, label }))} /></Form.Item>
        <Form.Item name="organization" label="سازمان مربوطه"><Input /></Form.Item>
        <Form.Item name="specialties" label="حوزه‌های تخصصی"><Select mode="tags" tokenSeparators={[",", "،"]} /></Form.Item>
        <Form.Item name="experienceYears" label="سابقه تخصصی (سال)"><InputNumber min={0} max={80} style={{ width: "100%" }} /></Form.Item>
      </>}
      {!center && <>
        <Form.Item name="organization" label="سازمان مربوطه" rules={[{ required: true, message: "سازمان را وارد کنید." }]}><Input /></Form.Item>
        <Space style={{ width: "100%" }} align="start">
          <Form.Item name="declarationExperience" label="تجربه اظهارنامه"><InputNumber min={0} style={{ width: "100%" }} /></Form.Item>
          <Form.Item name="assessmentExperience" label="تجربه ارزیابی"><InputNumber min={0} style={{ width: "100%" }} /></Form.Item>
        </Space>
      </>}
      {target !== "new" && <>
        {center && <Form.Item name="qualificationStatus" label="وضعیت صلاحیت"><Select options={Object.entries(QUALIFICATION).map(([value, label]) => ({ value, label }))} /></Form.Item>}
        <Form.Item name="active" label="حساب فعال" valuePropName="checked"><Switch /></Form.Item>
      </>}
    </Form>
    <Alert type="info" showIcon message="در این مرحله، پروفایل‌ها در فضای همین مرورگر نگهداری می‌شوند؛ ایجاد حساب ورود و اعمال دسترسی سمت سرور پس از فعال‌سازی احراز هویت متصل خواهد شد." />
  </Modal>;
}

export function UsersPage({ portal = "club" }: { portal?: Portal }) {
  const navigate = useNavigate();
  const [users, setUsers] = useState<UserRecord[]>(() => readUsers(portal));
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [loading, setLoading] = useState(false);
  useEffect(() => { setUsers(readUsers(portal)); }, [portal]);
  const rows = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    return users.filter((u) => !q || [u.code, u.name, u.email, u.phone].some((v) => v?.toLocaleLowerCase().includes(q)));
  }, [users, query]);
  const refresh = () => { setLoading(true); setUsers(readUsers(portal)); setLoading(false); };
  return <div>
    <Space style={{ width: "100%", justifyContent: "space-between", marginBottom: 16 }} wrap>
      <Title level={3} style={{ margin: 0 }}>کاربران</Title>
      <Space wrap>
        <Input.Search placeholder="جستجوی نام، ایمیل یا کد" allowClear onSearch={setQuery} style={{ width: 260 }} />
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>پروفایل جدید</Button>
      </Space>
    </Space>
    <Text type="secondary" style={{ display: "block", marginBottom: 12 }}>
      برای مشاهده مشخصات کامل، مدیریت نقش‌ها، ویرایش یا حذف، روی نام کاربر کلیک کنید.
      {portal === "center" ? " پیشوند کد نقش اصلی را مشخص می‌کند." : " فهرست اعضا و سطح دسترسی باشگاه انرژی."}
    </Text>
    <Table<UserRecord> rowKey="id" loading={loading} dataSource={rows}
      pagination={{ pageSize: 20, hideOnSinglePage: true }} locale={{ emptyText: "کاربری یافت نشد." }}
      columns={[
        { title: "کد", dataIndex: "code", width: 130, render: (v: string) => <span dir="ltr">{v}</span> },
        { title: "نام", dataIndex: "name", render: (v: string, record) =>
          <Button type="link" style={{ padding: 0, height: "auto", whiteSpace: "normal", textAlign: "start" }}
            aria-label={`پروفایل ${v}`} onClick={() => navigate(`${portal === "center" ? "/center" : "/org"}/users/${record.id}`)}>{v}</Button> },
      ]} />
    <UserFormModal portal={portal} target={creating ? "new" : null} onClose={() => setCreating(false)} onSaved={refresh} />
  </div>;
}

export function UserProfilePage({ portal = "club" }: { portal?: Portal }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const [tick, setTick] = useState(0);
  const [editing, setEditing] = useState<UserRecord | null>(null);
  const [issued, setIssued] = useState<string | null>(null);
  const [api, holder] = message.useMessage();
  const person = useMemo(() => readUsers(portal).find((u) => u.id === id) ?? null, [portal, id, tick]);
  const center = portal === "center";
  const back = () => navigate(center ? "/center/users" : "/org/users");
  const update = (mutate: (u: UserRecord) => UserRecord) => {
    const all = readUsers(portal);
    saveUsers(portal, all.map((u) => u.id === id ? mutate(u) : u));
    setTick((v) => v + 1);
  };
  if (!person) return <div>
    <Alert type="warning" showIcon message="پروفایل یافت نشد یا در این مرورگر ثبت نشده است." />
    <Button style={{ marginTop: 16 }} icon={<ArrowRightOutlined />} onClick={back}>بازگشت به کاربران</Button>
  </div>;
  const roleOptions = Object.entries(center ? CENTER_ROLES : ROLES);
  const issue = () => {
    const password = temporaryPassword();
    update((u) => ({ ...u, credentialStatus: "temporary" }));
    setIssued(password);
  };
  const remove = () => {
    saveUsers(portal, readUsers(portal).filter((u) => u.id !== id));
    api.success("پروفایل حذف شد.");
    back();
  };
  return <div>
    {holder}
    <Space style={{ width: "100%", justifyContent: "space-between" }} wrap>
      <div><Title level={3} style={{ margin: 0 }}>{person.name}</Title><Text type="secondary">{roleLabel(portal, person.role)} · <span dir="ltr">{person.code}</span></Text></div>
      <Button icon={<ArrowRightOutlined />} onClick={back}>بازگشت به کاربران</Button>
    </Space>
    <Card style={{ marginTop: 16 }}>
      <Tabs items={[
        { key: "info", label: "اطلاعات", children: <>
          <Descriptions bordered column={{ xs: 1, sm: 1, md: 2 }}>
            <Descriptions.Item label="کد کاربر"><span dir="ltr">{person.code}</span></Descriptions.Item>
            <Descriptions.Item label="نام و نام خانوادگی">{person.name}</Descriptions.Item>
            <Descriptions.Item label="نقش اصلی">{roleLabel(portal, person.role)}</Descriptions.Item>
            <Descriptions.Item label="وضعیت حساب"><Tag color={person.active ? "success" : "default"}>{person.active ? "فعال" : "غیرفعال"}</Tag></Descriptions.Item>
            <Descriptions.Item label="ایمیل"><span dir="ltr">{person.email}</span></Descriptions.Item>
            <Descriptions.Item label="تلفن"><span dir="ltr">{person.phone || "—"}</span></Descriptions.Item>
            {center ? <>
              <Descriptions.Item label="نوع پروفایل">{TYPE_LABELS[person.directoryType ?? ""] ?? "—"}</Descriptions.Item>
              <Descriptions.Item label="سازمان مربوطه">{person.organization || "—"}</Descriptions.Item>
              <Descriptions.Item label="وضعیت صلاحیت">{QUALIFICATION[person.qualificationStatus ?? "pending"]}</Descriptions.Item>
              <Descriptions.Item label="حوزه‌های تخصصی">{person.specialties.join("، ") || "—"}</Descriptions.Item>
              <Descriptions.Item label="سابقه تخصصی (سال)">{person.experienceYears ?? "—"}</Descriptions.Item>
            </> : <>
              <Descriptions.Item label="سازمان مربوطه">{person.organization || "—"}</Descriptions.Item>
              <Descriptions.Item label="تجربه اظهارنامه">{person.declarationExperience ?? 0}</Descriptions.Item>
              <Descriptions.Item label="تجربه ارزیابی">{person.assessmentExperience ?? 0}</Descriptions.Item>
            </>}
            <Descriptions.Item label="وضعیت اعتبارنامه">{person.credentialStatus === "active" ? "فعال" : person.credentialStatus === "temporary" ? "رمز موقت صادر شده" : "بدون حساب ورود"}</Descriptions.Item>
          </Descriptions>
          <Space wrap style={{ marginTop: 16 }}>
            <Button icon={<EditOutlined />} onClick={() => setEditing(person)}>ویرایش</Button>
            <Popconfirm title="رمز موقت جدید ایجاد شود؟" description="این نمونه فقط رمز را در همین صفحه نمایش می‌دهد و هنوز به سرویس ورود متصل نیست." okText="ایجاد رمز" cancelText="انصراف" onConfirm={issue}>
              <Button icon={<KeyOutlined />}>ایجاد رمز موقت</Button>
            </Popconfirm>
            <Popconfirm title={`«${person.name}» حذف شود؟`} okText="حذف" cancelText="انصراف" onConfirm={remove}>
              <Button danger icon={<DeleteOutlined />}>حذف</Button>
            </Popconfirm>
          </Space>
        </> },
        { key: "roles", label: "نقش‌ها و دسترسی", children: <>
          <Text type="secondary">برای افزودن یا لغو نقش، روی برچسب آن کلیک کنید.</Text>
          <Space wrap style={{ display: "flex", marginTop: 12 }}>
            {roleOptions.map(([code, label]) => {
              const active = person.roles.includes(code);
              return <Popconfirm key={code} title={active ? "این نقش لغو شود؟" : "این نقش افزوده شود؟"}
                okText="تأیید" cancelText="انصراف" disabled={active && code === person.role} onConfirm={() => update((u) => ({
                  ...u, roles: active ? u.roles.filter((r) => r !== code) : [...u.roles, code],
                }))}>
                <Tag color={active ? "blue" : "default"} style={{ cursor: "pointer", padding: "5px 10px" }}>{active ? "✓ " : "+ "}{label}</Tag>
              </Popconfirm>;
            })}
          </Space>
          {!center && <Table size="small" style={{ marginTop: 20 }} rowKey="role" pagination={false}
            dataSource={ROLE_MATRIX} columns={[
              { title: "نقش", dataIndex: "role", render: (v: string) => ROLES[v] },
              { title: "مشاهده", dataIndex: "read", render: (v: boolean) => <Tag color={v ? "success" : "default"}>{v ? "مجاز" : "غیرمجاز"}</Tag> },
              { title: "ثبت و ویرایش", dataIndex: "write", render: (v: boolean) => <Tag color={v ? "success" : "default"}>{v ? "مجاز" : "غیرمجاز"}</Tag> },
              { title: "تأیید", dataIndex: "approve", render: (v: boolean) => <Tag color={v ? "success" : "default"}>{v ? "مجاز" : "غیرمجاز"}</Tag> },
            ]} />}
          {center && <Alert style={{ marginTop: 16 }} type="info" showIcon message="دسترسی‌ها در این نسخه نمایشی ثبت محلی دارند و هنوز جایگزین کنترل دسترسی سمت سرور نیستند." />}
        </> },
        { key: "tasks", label: "وظایف", children:
          <Empty description="هنوز وظیفه‌ای به این کاربر تخصیص داده نشده است." /> },
        { key: "collaboration", label: "سابقه همکاری", children:
          <Empty description="سوابق همکاری پس از اتصال اعضا به پرونده‌های پروژه نمایش داده می‌شود." /> },
        ...(center && person.roles.includes("lead_assessor") ? [{ key: "evaluations", label: "ارزیابی‌ها", children:
          <Empty description="ارزیابی‌های این کاربر هنوز ثبت نشده است." /> }] : []),
        { key: "history", label: "تاریخچه ورود", children:
          <Alert type="info" showIcon message="ثبت تاریخچه ورود پس از اتصال حساب‌ها به سرویس احراز هویت فعال می‌شود." /> },
      ]} />
    </Card>
    <UserFormModal portal={portal} target={editing} onClose={() => setEditing(null)} onSaved={() => setTick((v) => v + 1)} />
    <Modal open={!!issued} title={`رمز موقت «${person.name}»`} footer={<Button onClick={() => setIssued(null)}>بستن</Button>} onCancel={() => setIssued(null)}>
      <Alert type="warning" showIcon message="این رمز فقط در نسخه نمایشی ساخته شده و هنوز برای ورود به سامانه معتبر نیست." />
      <Title level={3} style={{ textAlign: "center", marginTop: 20 }}><span dir="ltr">{issued}</span></Title>
      <Button icon={<CopyOutlined />} block onClick={() => { if (issued) void navigator.clipboard?.writeText(issued).then(() => api.success("کپی شد.")); }}>کپی رمز</Button>
    </Modal>
  </div>;
}
