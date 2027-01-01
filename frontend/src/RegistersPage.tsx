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

type Flow = { id: number; boundary_id: number; carrier: string; name: string; kind: "input" | "use" | "recovered"; unit: string; annual_quantity: number;
  method: string; meter_ref: string | null; status: string; retire_reason: string | null };
type Balance = { boundary_id: number; carrier: string; unit: string | null; input: number; use: number; recovered: number; unaccounted: number | null;
  unaccounted_pct: number | null; status: string };
const FKIND = { input: "ورودی", use: "مصرف‌کننده", recovered: "بازیافت" };
const FMETHOD = { metered: "اندازه‌گیری‌شده", calculated: "محاسبه‌شده", estimated: "برآوردی" };
const nf = (v: number | null, d = 0) => (v == null ? "—" : v.toLocaleString("fa-IR", { maximumFractionDigits: d }));
type Need = { id: number; role: keyof typeof ROLE; decision: string; frequency: keyof typeof FREQ; preferred_form: string | null; created_by: string | null };
type Var = { id: number; code: string; name: string; kind: keyof typeof KIND; unit: string | null; status: string; status_note: string | null; used_in_approved_baseline: boolean };
type Ev = { id: number; kind: keyof typeof EKIND; start_date: string; end_date: string; handling: string; adjustment: number | null; status: string; note: string; created_by: string | null; approved_by: string | null; reject_reason: string | null };

function Needs() {
  const t = useRef<ActionType | undefined>(undefined);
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
  const t = useRef<ActionType | undefined>(undefined);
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
  const t = useRef<ActionType | undefined>(undefined);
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

function Flows() {
  const t = useRef<ActionType | undefined>(undefined);
  const [bounds, setBounds] = useState<{ id: number; name: string; carriers: string[] }[]>([]);
  const [data, setData] = useState<{ flows: Flow[]; balances: Balance[]; note: string }>({ flows: [], balances: [], note: "" });
  const [bid, setBid] = useState<number>();
  useEffect(() => { api("/v1/enpi/boundaries").then((r) => (r.ok ? r.json() : [])).then(setBounds); }, []);
  const bname = (id: number) => bounds.find((b) => b.id === id)?.name ?? `#${id}`;
  const carriers = bounds.find((b) => b.id === bid)?.carriers ?? [];
  return (
    <>
      <Alert type="info" showIcon style={{ marginBottom: 12 }} message="موازنه: ورودی − مصرف‌کننده‌ها − بازیافت = بی‌حساب"
        description={`${data.note || ""} واحدهای مختلف یک حامل با هم جمع نمی‌شوند و موازنه «ناممکن» می‌شود.`} />
      <ProTable<Balance> headerTitle="موازنهٔ هر مرز و حامل (فقط جریان‌های فعال)" search={false} options={false} pagination={false} rowKey={(b) => `${b.boundary_id}${b.carrier}`}
        dataSource={data.balances} scroll={{ x: true }} style={{ marginBottom: 16 }} locale={{ emptyText: "هنوز جریانی ثبت نشده" }}
        columns={[{ title: "مرز", render: (_, b) => bname(b.boundary_id) }, { title: "حامل", dataIndex: "carrier" }, { title: "واحد", render: (_, b) => b.unit ?? "—" },
          { title: "ورودی", render: (_, b) => nf(b.input) }, { title: "مصرف", render: (_, b) => nf(b.use) }, { title: "بازیافت", render: (_, b) => nf(b.recovered) },
          { title: "بی‌حساب", render: (_, b) => nf(b.unaccounted) }, { title: "سهم بی‌حساب", render: (_, b) => (b.unaccounted_pct == null ? "—" : `${nf(b.unaccounted_pct * 100, 1)}٪`) },
          { title: "وضعیت", render: (_, b) => <Tag color={b.status === "ok" ? "green" : "orange"}>{b.status === "ok" ? "قابل محاسبه" : b.status === "mixed_units" ? "واحد ناهمسان" : "بدون ورودی"}</Tag> }]} />
      <ProTable<Flow> actionRef={t} rowKey="id" search={false} options={false} pagination={false} scroll={{ x: true }} headerTitle="جریان‌های انرژی (مقدار سالانه)"
        request={async () => { const r = await api("/v1/enpi/flows"); const d = r.ok ? await r.json() : { flows: [], balances: [], note: "" }; setData(d); return { data: d.flows, success: r.ok }; }}
        toolBarRender={() => [
          <ModalForm<{ boundary_id: number; carrier: string; name: string; kind: string; unit: string; annual_quantity: number; method: string; meter_ref?: string }> key="f" title="جریان جدید"
            trigger={<Button type="primary" icon={<PlusOutlined />}>جریان جدید</Button>} initialValues={{ method: "estimated" }} modalProps={{ destroyOnClose: true }}
            onValuesChange={(c) => c.boundary_id && setBid(c.boundary_id)}
            onFinish={async (v) => { const ok = await send("/v1/enpi/flows", "POST", { ...v, annual_quantity: String(v.annual_quantity) }); if (ok) t.current?.reload(); return ok; }}>
            <ProFormSelect name="boundary_id" label="مرز شاخص" options={bounds.map((b) => ({ value: b.id, label: b.name }))} rules={[{ required: true }]} />
            <ProFormSelect name="carrier" label="حامل (از حامل‌های همان مرز)" options={carriers.map((c) => ({ value: c, label: c }))} rules={[{ required: true }]} />
            <ProFormText name="name" label="نام جریان (مثلاً مشعل‌های کورهٔ پیش‌گرم)" rules={[{ required: true, min: 2 }]} />
            <ProFormSelect name="kind" label="نوع" options={opts(FKIND)} rules={[{ required: true }]} />
            <ProFormText name="unit" label="واحد (مثلاً m3 یا kWh)" fieldProps={{ dir: "ltr" }} rules={[{ required: true }]} />
            <ProFormDigit name="annual_quantity" label="مقدار سالانه" min={0.001} fieldProps={{ controls: false, precision: 3 }} rules={[{ required: true }]} />
            <ProFormSelect name="method" label="روش به‌دست‌آوردن مقدار" options={opts(FMETHOD)} rules={[{ required: true }]} />
            <ProFormText name="meter_ref" label="شمارندهٔ مرجع (برای «اندازه‌گیری‌شده» الزامی است)" fieldProps={{ dir: "ltr" }} />
          </ModalForm>]}
        columns={[{ title: "مرز", render: (_, f) => bname(f.boundary_id) }, { title: "حامل", dataIndex: "carrier" }, { title: "نام", dataIndex: "name" },
          { title: "نوع", render: (_, f) => FKIND[f.kind] }, { title: "مقدار سالانه", render: (_, f) => `${nf(f.annual_quantity, 3)} ${f.unit}` },
          { title: "روش", render: (_, f) => <>{FMETHOD[f.method as keyof typeof FMETHOD]}{f.meter_ref ? <span dir="ltr"> · {f.meter_ref}</span> : null}</> },
          { title: "وضعیت", render: (_, f) => (f.status === "active" ? <Tag color="green">فعال</Tag> : <Tag>بازنشسته: {f.retire_reason}</Tag>) },
          { title: "", render: (_, f) => f.status === "active" && (
            <ModalForm<{ reason: string }> title="بازنشسته‌کردن جریان" trigger={<Button size="small">بازنشسته</Button>} modalProps={{ destroyOnClose: true }}
              onFinish={async (v) => { const ok = await send(`/v1/enpi/flows/${f.id}/retire`, "POST", v, "بازنشسته شد؛ در سابقه می‌ماند"); if (ok) t.current?.reload(); return ok; }}>
              <ProFormTextArea name="reason" label="دلیل (مثلاً تجهیز تعویض و دوباره اندازه‌گیری شد)" rules={[{ required: true, min: 5 }]} />
            </ModalForm>) }]} />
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
        { key: "flows", label: "جریان‌های انرژی (۵٫۴)", children: <Flows /> },
        { key: "variables", label: "متغیرها (۵٫۵)", children: <Variables /> },
        { key: "events", label: "رویدادهای غیرروتین (۹)", children: <Events /> }]} />
    </PageContainer>
  );
}
