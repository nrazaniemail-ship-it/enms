import { PlusOutlined } from "@ant-design/icons";
import { ModalForm, PageContainer, ProFormDatePicker, ProFormDigit, ProFormSelect, ProFormText, ProFormTextArea, ProTable } from "@ant-design/pro-components";
import type { ActionType } from "@ant-design/pro-components";
import { useGetIdentity } from "@refinedev/core";
import { Alert, Button, Popconfirm, Space, Tabs, Tag, message } from "antd";
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { api } from "./api";

const JSON_H = { "Content-Type": "application/json" };
const opts = (m: Record<string, string>) => Object.entries(m).map(([value, label]) => ({ value, label }));
const jalali = (iso: string) => new Intl.DateTimeFormat("fa-IR-u-ca-persian", { timeZone: "UTC" }).format(new Date(iso));
const ROLE = { operator: "اپراتور", energy_manager: "مدیر انرژی", production_manager: "مدیر تولید", executive: "مدیر ارشد", auditor: "ممیز" };
const FREQ = { shift: "هر شیفت", daily: "روزانه", weekly: "هفتگی", monthly: "ماهانه" };
const FORM = { value: "مقدار", ratio: "نسبت", statistical_model: "مدل آماری", engineering_model: "مدل مهندسی" };
const KIND = { relevant_variable: "متغیر مؤثر", static_factor: "عامل ایستا" };
const VSTATUS: Record<string, [string, string]> = { hypothesis: ["فرضیه", "default"], validated: ["تأییدشده", "green"], rejected: ["ردشده", "red"] };
const EKIND = { outage: "توقف/خاموشی", gas_curtailment: "قطع یا کاهش گاز", strike: "اعتصاب", equipment_change: "تغییر تجهیز", scrap_quality: "افت کیفیت مواد", other: "سایر" };
const ESTATUS: Record<string, [string, string]> = { pending: ["منتظر تأیید", "orange"], approved: ["تأییدشده", "green"], rejected: ["ردشده", "red"] };

async function send(path: string, method: string, body?: object, okMsg = "ثبت شد") {
  const res = await api(path, { method, headers: JSON_H, body: body ? JSON.stringify(body) : undefined });
  if (res.status === 409) message.error("این تصمیم نهایی است یا تکراری است");
  else if (res.status === 403) message.error((await res.json()).detail === "separation_of_duties" ? "جداسازی وظایف: ثبت‌کننده نمی‌تواند خودش تأیید کند" : "نقش شما اجازه ندارد");
  else if (res.status === 422) message.error("مقدارها را کنترل کنید (دلیل و توضیح باید کامل باشد)");
  else if (!res.ok) message.error("انجام نشد");
  else { message.success(okMsg); return true; }
  return false;
}
const fetchRows = async (path: string) => { const r = await api(path); if (r.status === 401) window.location.assign("/login"); return { data: r.ok ? await r.json() : [], success: r.ok }; };

type Need = { id: number; role: keyof typeof ROLE; decision: string; frequency: keyof typeof FREQ; preferred_form: string | null; created_by: string | null };
type Var = { id: number; code: string; name: string; kind: keyof typeof KIND; unit: string | null; status: string; status_note: string | null; used_in_approved_baseline: boolean };
type Ev = { id: number; kind: keyof typeof EKIND; start_date: string; end_date: string; handling: string; adjustment: number | null; status: string; note: string; created_by: string | null; approved_by: string | null; reject_reason: string | null };

function Needs() {
  const t = useRef<ActionType>();
  return (
    <ProTable<Need> actionRef={t} rowKey="id" search={false} options={false} pagination={false} scroll={{ x: true }} request={() => fetchRows("/v1/enpi/user-needs")}
      headerTitle="چه کسی، با چه تناوبی، برای کدام تصمیم از شاخص استفاده می‌کند (بند ۵٫۲)"
      toolBarRender={() => [
        <ModalForm key="n" title="نیاز جدید" trigger={<Button type="primary" icon={<PlusOutlined />}>نیاز جدید</Button>} modalProps={{ destroyOnClose: true }}
          onFinish={async (v) => { const ok = await send("/v1/enpi/user-needs", "POST", v); if (ok) t.current?.reload(); return ok; }}>
          <ProFormSelect name="role" label="کاربر شاخص" options={opts(ROLE)} rules={[{ required: true }]} />
          <ProFormTextArea name="decision" label="تصمیمی که شاخص باید پشتیبانی کند" rules={[{ required: true, min: 10, message: "حداقل ۱۰ نویسه" }]} />
          <ProFormSelect name="frequency" label="هر چند وقت" options={opts(FREQ)} rules={[{ required: true }]} />
          <ProFormSelect name="preferred_form" label="شکل ترجیحی نمایش" options={opts(FORM)} />
        </ModalForm>]}
      columns={[{ title: "کاربر", render: (_, n) => ROLE[n.role] }, { title: "تصمیم", dataIndex: "decision" }, { title: "تناوب", render: (_, n) => FREQ[n.frequency] },
        { title: "شکل", render: (_, n) => (n.preferred_form ? FORM[n.preferred_form as keyof typeof FORM] : "—") }, { title: "ثبت‌کننده", dataIndex: "created_by" }]} />
  );
}

function Variables() {
  const t = useRef<ActionType>();
  return (
    <ProTable<Var> actionRef={t} rowKey="id" search={false} options={false} pagination={false} scroll={{ x: true }} request={() => fetchRows("/v1/enpi/variables")}
      headerTitle="متغیرهای مؤثر و عوامل ایستا (بند ۵٫۵): همه فرضیه‌اند تا از نظر آماری آزموده شوند"
      toolBarRender={() => [
        <ModalForm key="v" title="متغیر جدید" trigger={<Button type="primary" icon={<PlusOutlined />}>متغیر جدید</Button>} modalProps={{ destroyOnClose: true }}
          onFinish={async (v) => { const ok = await send("/v1/enpi/variables", "POST", v); if (ok) t.current?.reload(); return ok; }}>
          <ProFormText name="code" label="کد (انگلیسی کوچک، مثل slab_t؛ همان نام ستون فایل داده)" fieldProps={{ dir: "ltr" }} rules={[{ required: true, pattern: /^[a-z][a-z0-9_]{1,47}$/ }]} />
          <ProFormText name="name" label="نام" rules={[{ required: true, min: 2 }]} />
          <ProFormSelect name="kind" label="نوع" options={opts(KIND)} rules={[{ required: true }]} />
          <ProFormText name="unit" label="واحد" fieldProps={{ dir: "ltr" }} />
          <ProFormText name="source" label="منبع داده (شمارنده، سیستم، فرم)" />
        </ModalForm>]}
      columns={[{ title: "کد", dataIndex: "code", render: (_, v) => <span dir="ltr">{v.code}</span> }, { title: "نام", dataIndex: "name" }, { title: "نوع", render: (_, v) => KIND[v.kind] },
        { title: "واحد", dataIndex: "unit" }, { title: "وضعیت", render: (_, v) => <Space><Tag color={VSTATUS[v.status][1]}>{VSTATUS[v.status][0]}</Tag>
          {v.used_in_approved_baseline && <Tag color="blue">در خط مبنای تأییدشده</Tag>}</Space> },
        { title: "یادداشت وضعیت", dataIndex: "status_note" },
        { title: "", render: (_, v) => (
          <ModalForm<{ status: string; note: string }> title={`وضعیت ${v.code}`} trigger={<Button size="small">تغییر وضعیت</Button>} initialValues={{ status: v.status }} modalProps={{ destroyOnClose: true }}
            onFinish={async (x) => { const ok = await send(`/v1/enpi/variables/${v.id}`, "PATCH", x, "وضعیت ذخیره شد"); if (ok) t.current?.reload(); return ok; }}>
            <ProFormSelect name="status" label="وضعیت" options={Object.entries(VSTATUS).map(([value, [label]]) => ({ value, label }))} rules={[{ required: true }]} />
            <ProFormTextArea name="note" label="دلیل (مثلاً نتیجهٔ آزمون آماری)" rules={[{ required: true, min: 5 }]} />
          </ModalForm>) }]} />
  );
}

function Events() {
  const t = useRef<ActionType>();
  const { data: me } = useGetIdentity<{ role: string; username: string }>();
  const canApprove = me?.role === "admin" || me?.role === "energy_manager";
  const [bounds, setBounds] = useState<{ id: number; name: string }[]>([]);
  useEffect(() => { api("/v1/enpi/boundaries").then((r) => (r.ok ? r.json() : [])).then(setBounds); }, []);
  const act = async (id: number, what: string, body?: object) => { if (await send(`/v1/enpi/events/${id}/${what}`, "POST", body, "تصمیم ثبت شد")) t.current?.reload(); };
  return (
    <>
      <Alert type="info" showIcon style={{ marginBottom: 12 }} message="رویداد تأییدشده خودکار روی خط مبنا و پایش اعمال می‌شود؛ تأییدنشده هیچ عددی را تغییر نمی‌دهد"
        description="«حذف»: روزهای رویداد از محاسبه بیرون می‌روند و گمشدهٔ داده حساب نمی‌شوند. «تعدیل»: مقدار روزانه به مصرف هدف افزوده می‌شود (برای کم‌کردن مصرف اضافی، عدد منفی بنویسید). تصمیم تأیید/رد نهایی است و ویرایش یا حذف ندارد." />
      <ProTable<Ev> actionRef={t} rowKey="id" search={false} options={false} pagination={false} scroll={{ x: true }} request={() => fetchRows("/v1/enpi/events")}
        toolBarRender={() => [
          <ModalForm<{ boundary_id: number; kind: string; start_date: string; end_date: string; handling: string; adjustment?: number; note: string }> key="e" title="رویداد غیرروتین جدید"
            trigger={<Button type="primary" icon={<PlusOutlined />}>رویداد جدید</Button>} initialValues={{ handling: "exclude" }} modalProps={{ destroyOnClose: true }}
            onFinish={async (v) => { const ok = await send("/v1/enpi/events", "POST", { ...v, adjustment: v.handling === "adjust" ? v.adjustment : null }); if (ok) t.current?.reload(); return ok; }}>
            <ProFormSelect name="boundary_id" label="مرز شاخص" options={bounds.map((b) => ({ value: b.id, label: b.name }))} rules={[{ required: true }]} />
            <ProFormSelect name="kind" label="نوع رویداد" options={opts(EKIND)} rules={[{ required: true }]} />
            <ProFormDatePicker name="start_date" label="از (میلادی)" rules={[{ required: true }]} />
            <ProFormDatePicker name="end_date" label="تا (میلادی)" rules={[{ required: true }]} />
            <ProFormSelect name="handling" label="نحوهٔ اعمال" options={[{ value: "exclude", label: "حذف روزها" }, { value: "adjust", label: "تعدیل مقدار" }]} rules={[{ required: true }]} />
            <ProFormDigit name="adjustment" label="تعدیل روزانه (فقط برای «تعدیل»؛ به واحد مصرف هدف)" fieldProps={{ controls: false }} />
            <ProFormTextArea name="note" label="توجیه: چرا این رویداد غیرروتین است؟" rules={[{ required: true, min: 10, message: "حداقل ۱۰ نویسه" }]} />
          </ModalForm>]}
        columns={[{ title: "نوع", render: (_, e) => EKIND[e.kind] }, { title: "از", render: (_, e) => jalali(e.start_date) }, { title: "تا", render: (_, e) => jalali(e.end_date) },
          { title: "اعمال", render: (_, e) => (e.handling === "exclude" ? "حذف" : `تعدیل ${e.adjustment?.toLocaleString("fa-IR")} در روز`) },
          { title: "وضعیت", render: (_, e) => <Tag color={ESTATUS[e.status][1]}>{ESTATUS[e.status][0]}</Tag> }, { title: "توجیه", dataIndex: "note" },
          { title: "ثبت / تأیید", render: (_, e) => `${e.created_by ?? "—"} / ${e.approved_by ?? "—"}` },
          { title: "", render: (_, e) => canApprove && e.status === "pending" && (
            <Space>
              {e.created_by !== me?.username && <Popconfirm title="این رویداد تأیید و روی داده‌ها اعمال شود؟" okText="تأیید" cancelText="انصراف" onConfirm={() => act(e.id, "approve")}><Button size="small" type="primary">تأیید</Button></Popconfirm>}
              <ModalForm<{ reason: string }> title="رد رویداد" trigger={<Button size="small">رد</Button>} modalProps={{ destroyOnClose: true }}
                onFinish={async (v) => { await act(e.id, "reject", v); return true; }}>
                <ProFormTextArea name="reason" label="دلیل رد" rules={[{ required: true, min: 5 }]} />
              </ModalForm>
            </Space>) }]} />
    </>
  );
}

export function RegistersPage() {
  const { hash } = useLocation();
  const navigate = useNavigate();
  const key = hash.replace("#", "") || "needs";
  return (
    <PageContainer title="ثبت‌های ISO 50006">
      <Tabs activeKey={key} onChange={(k) => navigate(`#${k}`, { replace: true })} items={[
        { key: "needs", label: "نیاز کاربران شاخص (۵٫۲)", children: <Needs /> },
        { key: "variables", label: "متغیرها (۵٫۵)", children: <Variables /> },
        { key: "events", label: "رویدادهای غیرروتین (۹)", children: <Events /> }]} />
    </PageContainer>
  );
}
