import { useEffect, useMemo, useState } from "react";
import {
  Alert, Button, Card, Descriptions, Empty, Form, Input, InputNumber, Modal, Popconfirm,
  Select, Space, Switch, Table, Tabs, Tag, Typography, message,
} from "antd";
import {
  ArrowRightOutlined, CopyOutlined, DeleteOutlined, EditOutlined, KeyOutlined, PlusOutlined,
} from "@ant-design/icons";
import { useNavigate, useParams } from "react-router";
import { api } from "./api";

type Portal = "center" | "club";
type UserRecord = {
  id: string;
  authUserId?: number;
  code: string;
  name: string;
  email: string;
  phone?: string;
  nationalId?: string;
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
  name: string; email: string; phone?: string; nationalId?: string; role: string; roles?: string[];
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
  club_head: "مسئول باشگاه انرژی", lead_assessor: "سرارزیاب", assessor: "ارزیاب", declaration_editor: "تدوینگر اظهارنامه",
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
const CENTER_PREFIX: Record<string, string> = {
  center_head: "HD", lead_assessor: "LA", assessor: "AS",
  excellence_officer: "EO", center_staff: "ST",
};
const CLUB_PREFIX: Record<string, string> = {
  club_head: "CH", lead_assessor: "LA", assessor: "AS", declaration_editor: "DC",
  admin: "CH", energy_manager: "DC", plant_engineer: "DC", operator: "DC",
  auditor: "AS", executive: "CH",
};
function rolePrefix(portal: Portal, roles: string[], directoryType?: string) {
  if (portal === "center") {
    const ordered = ["center_head", "lead_assessor", "assessor", "excellence_officer", "center_staff"];
    const chosen = ordered.find((r) => roles.includes(r));
    return CENTER_PREFIX[chosen ?? directoryType ?? "center_staff"] ?? "DR";
  }
  return CLUB_PREFIX[roles[0] ?? ""] ?? "DC";
}
function makeCode(portal: Portal, role: string, users: UserRecord[], roles: string[] = [role], directoryType?: string) {
  const prefix = rolePrefix(portal, roles, directoryType);
  const used = new Set(users.map((u) => u.code));
  let max = 0;
  for (const code of used) {
    const match = code.match(/^([A-Z]+)-(\d+)$/);
    if (match?.[1] === prefix) max = Math.max(max, Number(match[2]));
  }
  let number = max + 1;
  let code = `${prefix}-${String(number).padStart(3, "0")}`;
  while (used.has(code)) {
    number += 1;
    code = `${prefix}-${String(number).padStart(3, "0")}`;
  }
  return code;
}
function preserveOrReissueCode(user: UserRecord, portal: Portal, role: string, roles: string[], directoryType: string | undefined, all: UserRecord[]) {
  const prefix = rolePrefix(portal, roles, directoryType);
  if (user.code.startsWith(`${prefix}-`)) return user.code;
  return makeCode(portal, role, all.filter((x) => x.id !== user.id), roles, directoryType);
}
function roleLabel(portal: Portal, role: string) {
  return (portal === "center" ? CENTER_ROLES : ROLES)[role] ?? role;
}
function UserFormModal({ portal, target, onClose, onSaved }: {
  portal: Portal; target: UserRecord | "new" | null; onClose: () => void; onSaved: () => void;
}) {
  const [form] = Form.useForm<UserFormValues>();
  const [saving, setSaving] = useState(false);
  const [toast, holder] = message.useMessage();
  const center = portal === "center";
  const roleOptions = Object.entries(center ? CENTER_ROLES : ROLES).map(([value, label]) => ({ value, label }));
  const save = async () => {
    const values = await form.validateFields();
    setSaving(true);
    let activationGrant: string | null = null;
    try {
      const users = readUsers(portal);
      const normalizedEmail = values.email.trim().toLowerCase();
      if (users.some((u) => u.id !== (target && target !== "new" ? target.id : "") && u.email.toLowerCase() === normalizedEmail)) {
        toast.error("این ایمیل قبلاً برای کاربر دیگری ثبت شده است.");
        return;
      }
      if (target === "new") {
        const role = values.role;
        const accountResponse = await api("/v1/users", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username: normalizedEmail, role }),
        });
        if (!accountResponse.ok) {
          const detail = await accountResponse.json().catch(() => ({})) as { detail?: string };
          throw new Error(detail.detail ?? "ایجاد حساب ورود در سرویس هویت انجام نشد.");
        }
        const account = await accountResponse.json() as { id: number; recovery_token?: string };
        activationGrant = account.recovery_token ?? null;
        const record: UserRecord = {
          id: newId(), authUserId: account.id, code: makeCode(portal, role, users, center ? Array.from(new Set([role, ...(values.roles ?? [])])) : [role], values.directoryType), name: values.name.trim(),
          email: values.email.trim().toLowerCase(), phone: values.phone?.trim(), nationalId: values.nationalId?.trim(),
          role, roles: center ? Array.from(new Set([role, ...(values.roles ?? [])])) : [role],
          directoryType: values.directoryType, organization: values.organization,
          specialties: values.specialties ?? [], experienceYears: values.experienceYears,
          declarationExperience: values.declarationExperience, assessmentExperience: values.assessmentExperience,
          qualificationStatus: center ? "pending" : undefined, active: true,
          credentialStatus: "temporary", createdAt: new Date().toISOString(),
        };
        saveUsers(portal, [...users, record]);
      } else if (target) {
        if (target.authUserId) {
          const accountUpdate = await api("/v1/users/" + target.authUserId, {
            method: "PATCH", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ role: values.role, is_active: values.active ?? true }),
          });
          if (!accountUpdate.ok) throw new Error("به‌روزرسانی نقش یا وضعیت حساب ورود ناموفق بود.");
        }
        saveUsers(portal, users.map((u) => u.id === target.id ? {
          ...u, name: values.name.trim(), email: values.email.trim().toLowerCase(),
          phone: values.phone?.trim(), nationalId: values.nationalId?.trim(), role: values.role,
          roles: center ? Array.from(new Set([values.role, ...(values.roles ?? [])])) : [values.role],
          directoryType: values.directoryType, organization: values.organization,
          specialties: values.specialties ?? [], experienceYears: values.experienceYears,
          declarationExperience: values.declarationExperience, assessmentExperience: values.assessmentExperience,
          qualificationStatus: values.qualificationStatus, active: values.active ?? true,
          code: preserveOrReissueCode(u, portal, values.role, center ? Array.from(new Set([values.role, ...(values.roles ?? [])])) : [values.role], values.directoryType, users),
        } : u));
      }
      onClose();
      if (activationGrant) Modal.info({ title: "کد فعال‌سازی یک‌بارمصرف حساب", width: 620,
        content: <><Alert type="warning" message="این کد فقط یک‌بار و تا ۲۰ دقیقه معتبر است. آن را از کانال امن به کاربر تحویل دهید." />
          <Input.TextArea readOnly autoSize value={activationGrant} dir="ltr" style={{marginTop:12}} />
          <Button block style={{marginTop:8}} icon={<CopyOutlined />} onClick={() => void navigator.clipboard?.writeText(activationGrant ?? "")}>کپی کد فعال‌سازی</Button></> });
      else toast.success("پروفایل ذخیره شد.");
      onSaved();
    } catch (error) {
      if (error && typeof error === "object" && "errorFields" in error) return;
      toast.error(error instanceof Error ? error.message : "ذخیره پروفایل انجام نشد.");
    } finally { setSaving(false); }
  };
  return <Modal open={target !== null} title={target === "new" ? "پروفایل جدید" : "ویرایش پروفایل"}
    okText="ذخیره" cancelText="انصراف" confirmLoading={saving} onOk={() => void save()}
    onCancel={onClose} destroyOnClose
    afterOpenChange={(open) => {
      if (!open) return;
      form.resetFields();
      if (target && target !== "new") form.setFieldsValue({
        name: target.name, email: target.email, phone: target.phone, nationalId: target.nationalId, role: target.role,
        roles: target.roles.filter((r) => r !== target.role), directoryType: target.directoryType, organization: target.organization,
        specialties: target.specialties, experienceYears: target.experienceYears,
        declarationExperience: target.declarationExperience, assessmentExperience: target.assessmentExperience,
        qualificationStatus: target.qualificationStatus, active: target.active,
      });
      else form.setFieldsValue({ role: center ? "assessor" : "declaration_editor", roles: [], directoryType: "assessor", active: true, specialties: [], declarationExperience: 0, assessmentExperience: 0 });
    }}>
    {holder}
    <Form form={form} layout="vertical" requiredMark={false}>
      <Form.Item name="name" label="نام و نام خانوادگی" rules={[{ required: true, message: "نام را وارد کنید." }]}><Input maxLength={120} /></Form.Item>
      <Form.Item name="email" label="ایمیل (نام کاربری ورود)" rules={[{ required: true, type: "email", message: "ایمیل معتبر وارد کنید." }]}><Input dir="ltr" disabled={!!(target && target !== "new" && target.authUserId)} /></Form.Item>
      <Form.Item name="phone" label="تلفن همراه"><Input dir="ltr" /></Form.Item>
      <Form.Item name="nationalId" label="کد ملی" extra="فعلاً فقط در حافظه محلی مرورگر ذخیره می‌شود؛ تا اتصال مخزن امن، اطلاعات واقعی حساس وارد نکنید." rules={[{ pattern: /^\d{10}$/, message: "کد ملی باید ۱۰ رقم باشد." }]}><Input dir="ltr" maxLength={10} inputMode="numeric" /></Form.Item>
      <Form.Item name="role" label={center ? "نقش اصلی" : "وظیفه (جایگاه)"} rules={[{ required: true }]}>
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
    <Alert type="info" showIcon message="مشخصات تکمیلی پروفایل در حافظه محلی همین مرورگر نگهداری می‌شود؛ حساب ورود، رمز و نقش اصلی در سرویس هویت Backend ثبت و کنترل می‌شوند." />
  </Modal>;
}

export function UsersPage({ portal = "club" }: { portal?: Portal }) {
  const navigate = useNavigate();
  const [users, setUsers] = useState<UserRecord[]>(() => readUsers(portal));
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [loading, setLoading] = useState(false);
  const [toast, holder] = message.useMessage();
  useEffect(() => { setUsers(readUsers(portal)); }, [portal]);
  const rows = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    return users.filter((u) => !q || [u.code, u.name, u.email, u.phone].some((v) => v?.toLocaleLowerCase().includes(q)));
  }, [users, query]);
  const refresh = () => { setLoading(true); setUsers(readUsers(portal)); setLoading(false); };
  const resetAll = async () => {
    try {
      const response = await api("/v1/users/password/reset-all", { method: "POST" });
      if (!response.ok) throw new Error("بازنشانی رمز کاربران این محیط انجام نشد.");
      const result = await response.json() as { reset_count: number; recovery_grants?: Array<{username:string;recovery_token:string}> };
      const grants = (result.recovery_grants ?? []).map(item => `${item.username}: ${item.recovery_token}`).join("\n");
      Modal.info({ title: "کدهای بازیابی یک‌بارمصرف", width: 680, content: <><Alert type="warning" message="این کدها فقط یک‌بار نمایش داده می‌شوند. هر کد را از کانال امن و جداگانه به کاربر مربوط تحویل دهید؛ اعتبار ۲۰ دقیقه است." /><Input.TextArea readOnly rows={Math.min(12, Math.max(4, result.reset_count))} value={grants} style={{marginTop:12}} /></> });
      navigate("/");
    } catch (error) { toast.error(error instanceof Error ? error.message : "عملیات ناموفق بود."); }
  };
  return <div>
    {holder}
    <Space style={{ width: "100%", justifyContent: "space-between", marginBottom: 16 }} wrap>
      <Title level={3} style={{ margin: 0 }}>کاربران</Title>
      <Space wrap>
        <Input.Search placeholder="جستجوی نام، ایمیل یا کد" allowClear onSearch={setQuery} style={{ width: 260 }} />
        <Popconfirm title="رمز همه حساب‌های این محیط بازنشانی شود؟" description="نشست‌های فعال بسته می‌شوند و همه کاربران باید در ورود بعدی رمز را تغییر دهند." okText="تأیید بازنشانی" cancelText="انصراف" onConfirm={() => void resetAll()}>
          <Button danger>بازنشانی رمز همه کاربران</Button>
        </Popconfirm>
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
  const [apiMessage, holder] = message.useMessage();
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
  const assignRole = async (code: string, active: boolean) => {
    const roles = center
      ? (active ? person.roles.filter((r) => r !== code) : Array.from(new Set([...person.roles, code])))
      : [code];
    const primary = center
      ? ["center_head", "lead_assessor", "assessor", "excellence_officer", "center_staff"].find((r) => roles.includes(r)) ?? person.role
      : code;
    if (person.authUserId) {
      const response = await api("/v1/users/" + person.authUserId, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role: primary }),
      });
      if (!response.ok) { apiMessage.error("اعمال نقش در سرویس احراز هویت ناموفق بود."); return; }
    }
    update((u) => ({ ...u, roles, role: primary,
      code: preserveOrReissueCode(u, portal, primary, roles, u.directoryType, readUsers(portal)) }));
  };
  const issue = async () => {
    try {
      let authUserId = person.authUserId;
      if (!authUserId) {
        const response = await api("/v1/users", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username: person.email, role: person.role }),
        });
        if (!response.ok) throw new Error("ایجاد حساب ورود ناموفق بود؛ ممکن است این نام کاربری قبلاً ثبت شده باشد.");
        const account = await response.json() as { id: number };
        authUserId = account.id;
      }
      const response = await api("/v1/users/" + authUserId + "/password/reset", { method: "POST" });
      if (!response.ok) throw new Error("صدور کد بازیابی ناموفق بود.");
      const grant = await response.json() as { recovery_token: string };
      update((u) => ({ ...u, authUserId, credentialStatus: "temporary" }));
      setIssued(grant.recovery_token);
    } catch (error) {
      apiMessage.error(error instanceof Error ? error.message : "عملیات حساب ورود انجام نشد.");
    }
  };
  const remove = async () => {
    if (person.authUserId) {
      const response = await api("/v1/users/" + person.authUserId, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ is_active: false }),
      });
      if (!response.ok) { apiMessage.error("غیرفعال‌سازی حساب ورود ناموفق بود."); return; }
    }
    saveUsers(portal, readUsers(portal).filter((u) => u.id !== id));
    apiMessage.success("پروفایل حذف شد.");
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
            <Descriptions.Item label="ایمیل (نام کاربری)"><span dir="ltr">{person.email}</span></Descriptions.Item>
            <Descriptions.Item label="تلفن"><span dir="ltr">{person.phone || "—"}</span></Descriptions.Item>
            <Descriptions.Item label="کد ملی"><span dir="ltr">{person.nationalId || "ثبت نشده"}</span></Descriptions.Item>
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
              <Descriptions.Item label="رتبه تعالی">{(person.declarationExperience ?? 0) * 2 * (person.assessmentExperience ?? 0)}</Descriptions.Item>
              <Descriptions.Item label="وظایف محول‌شده">0</Descriptions.Item>
            </>}
            <Descriptions.Item label="وضعیت اعتبارنامه">{person.credentialStatus === "active" ? "فعال" : person.credentialStatus === "temporary" ? "رمز موقت صادر شده" : "بدون حساب ورود"}</Descriptions.Item>
          </Descriptions>
          <Space wrap style={{ marginTop: 16 }}>
            <Button icon={<EditOutlined />} onClick={() => setEditing(person)}>ویرایش</Button>
            <Popconfirm title="رمز موقت جدید ایجاد شود؟" description="پس از ورود، تغییر رمز برای کاربر اجباری خواهد بود." okText="ایجاد رمز" cancelText="انصراف" onConfirm={() => void issue()}>
              <Button icon={<KeyOutlined />}>ایجاد رمز موقت</Button>
            </Popconfirm>
            <Popconfirm title={`«${person.name}» حذف شود؟`} okText="حذف" cancelText="انصراف" onConfirm={() => void remove()}>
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
                okText="تأیید" cancelText="انصراف" disabled={active && code === person.role} onConfirm={() => void assignRole(code, active)}>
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
          {center && <Alert style={{ marginTop: 16 }} type="info" showIcon message="نقش اصلی در Backend اعمال می‌شود؛ نقش‌های تکمیلی پروفایل فعلاً برای گردش‌کارهای تخصصی مرکز به‌صورت محلی نگهداری می‌شوند." />}
        </> },
        { key: "tasks", label: "وظایف (0)", children:
          <Empty description="این کاربر در حال حاضر در هیچ پروژه‌ای مشغول نیست." /> },
        { key: "collaboration", label: "سابقه همکاری (0)", children:
          <Empty description="هنوز پروژه تکمیل‌شده‌ای در سابقه این کاربر نیست." /> },
        ...(center && person.roles.includes("lead_assessor") ? [{ key: "evaluations", label: "ارزیابی‌ها", children:
          <Empty description="ارزیابی‌های این کاربر هنوز ثبت نشده است." /> }] : []),
        { key: "history", label: "تاریخچه ورود به برنامه", children:
          <Empty description="هنوز ورود یا خروجی برای این کاربر ثبت نشده است." /> },
      ]} />
    </Card>
    <UserFormModal portal={portal} target={editing} onClose={() => setEditing(null)} onSaved={() => setTick((v) => v + 1)} />
    <Modal open={!!issued} title={`کد بازیابی یک‌بارمصرف «${person.name}»`} footer={<Button onClick={() => setIssued(null)}>بستن</Button>} onCancel={() => setIssued(null)}>
      <Alert type="warning" showIcon message="این کد فقط یک‌بار و تا ۲۰ دقیقه معتبر است. آن را فقط پس از احراز هویت کاربر و از یک کانال امن و جداگانه تحویل دهید." />
      <Input.TextArea readOnly autoSize value={issued ?? ""} dir="ltr" />
      <Button icon={<CopyOutlined />} block onClick={() => { if (issued) void navigator.clipboard?.writeText(issued).then(() => apiMessage.success("کد بازیابی کپی شد.")); }}>کپی کد بازیابی</Button>
    </Modal>
  </div>;
}
