import { ModalForm, PageContainer, ProCard, ProFormSelect, ProFormText } from "@ant-design/pro-components";
import { useGetIdentity } from "@refinedev/core";
import { Alert, Button, Descriptions, Input, Progress, Select, Space, Spin, Tag, message } from "antd";
import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { api } from "./api";
import { AuditPacks } from "./AuditPacks";

type Ev = { id: number; kind: string; title: string; reference: string; added_by: string; voided: boolean; void_reason: string | null };
const KIND: Record<string, string> = { document: "سند", record: "سابقه", link: "لینک", system: "سامانه" };
type Step = { code: string; phase: string; phase_title: string; clause: string | null; title: string; summary: string;
  depends_on: string[]; route: string | null; ref_standard: string | null; ref_project_id: number | null; status: string; note: string | null; updated_by: string | null; worked_by: string | null; suggested_done: boolean; evidence: Ev[] };
type Project = { id: number; name: string; standard: string; edition: string; supply_chain_position: string | null; goal: string; target_date: string | null; template_version: number; created_by: string;
  progress: { done: number; total: number }; steps: Step[] };
const CHAIN_LABEL: Record<string, string> = {
 iron_ore_mining: "استخراج سنگ‌آهن", beneficiation: "خردایش و فرآوری سنگ‌آهن", concentrate: "تولید کنسانتره",
 pelletizing: "گندله‌سازی", sintering: "آگلومراسیون", coking: "کک‌سازی و کک‌متالورژی",
 blast_furnace: "آهن‌سازی کوره بلند", direct_reduction: "احیای مستقیم", steelmaking: "فولادسازی (واحد ترکیبی/نامشخص)",
 eaf: "فولادسازی کوره قوس الکتریکی", bof: "فولادسازی کنورتور اکسیژنی", secondary_metallurgy: "متالورژی ثانویه و پالایش فولاد",
 continuous_casting: "ریخته‌گری مداوم", hot_strip_mill: "نورد گرم تختال و کلاف", plate_mill: "نورد ورق عریض و سنگین",
 bar_rod_mill: "نورد میلگرد و مفتول", section_mill: "نورد مقاطع", cold_rolling: "نورد سرد و اسیدشویی",
 galvanizing: "گالوانیزه", color_coating: "رنگی و پوشش‌دهی ورق", pipe_tube: "لوله و پروفیل",
 wire_drawing: "کشش مفتول و محصولات سیمی", finishing: "تکمیل، عملیات حرارتی و بسته‌بندی",
 steel_service_center: "مرکز خدمات و برشکاری فولاد", scrap_processing: "جمع‌آوری و فرآوری قراضه",
 recycling: "بازیافت فولاد", industrial_gases: "تولید و تأمین گازهای صنعتی", power_plant: "نیروگاه و تولید برق",
 lime_refractories: "آهک، نسوز و مواد کمکی", utilities: "تأسیسات و یوتیلیتی", other: "سایر فعالیت‌های زنجیره فولاد",
};
const STATUS = { todo: "انجام نشده", doing: "در حال انجام", done: "انجام شد", blocked: "متوقف", not_applicable: "قابل اجرا نیست" };
const COLOR: Record<string, string> = { done: "green", doing: "blue", blocked: "red", not_applicable: "default", todo: "default" };

export function ProjectPage() {
  const { id } = useParams();
  const [p, setP] = useState<Project>();
  const { data: me } = useGetIdentity<{ username: string }>();
  const [sod, setSod] = useState(true);
  useEffect(() => { api("/v1/policy").then((r) => (r.ok ? r.json() : undefined)).then((d) => d && setSod(d.segregation_of_duties)); }, []);
  const load = useCallback(async () => {
    const res = await api(`/v1/projects/${id}`);
    if (res.status === 401) window.location.assign("/login");
    setP(res.ok ? await res.json() : undefined);
  }, [id]);
  useEffect(() => { void load(); }, [load]);

  const patch = async (code: string, body: object) => {
    const res = await api(`/v1/projects/${id}/steps/${code}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (res.status === 409) message.error(`ابتدا گام‌های پیش‌نیاز را کامل کنید: ${(await res.json()).detail.unmet.join("، ")}`);
    else if (res.status === 403) message.error((await res.json()).detail === "separation_of_duties"
      ? "جداسازی وظایف: کسی که روی این گام کار کرده نمی‌تواند خودش آن را ببندد؛ همکار دیگری باید ببندد"
      : "نقش شما اجازهٔ تغییر ندارد");
    else if (res.status === 422) {
      const d = (await res.json()).detail;
      message.error(d === "evidence_required" ? "برای بستن گام حداقل یک شاهد (سند، سابقه یا لینک) ثبت کنید"
        : d === "justification_required" ? "برای «قابل اجرا نیست» دلیل را (حداقل ۱۰ نویسه) در یادداشت بنویسید" : "ذخیره نشد");
    } else if (!res.ok) message.error("ذخیره نشد");
    await load();
  };
  const evApi = async (path: string, body: object) => {
    const res = await api(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!res.ok) { message.error(res.status === 409 ? "گام بسته است؛ ابتدا آن را دوباره باز کنید" : "ثبت نشد"); return false; }
    await load(); return true;
  };
  if (!p) return <Spin style={{ margin: 48 }} />;
  const phases = [...new Set(p.steps.map((s) => s.phase))];

  return (
    <PageContainer title={p.name} subTitle={<span dir="ltr">{p.edition}</span>}
      tags={[<Tag key="standard" color="blue">{p.standard.toUpperCase().replaceAll("-", " ")}</Tag>,
        <Tag key="goal">{p.goal === "certification" ? "پیاده‌سازی و آمادگی گواهی" : "پیاده‌سازی استاندارد"}</Tag>]}
      extra={<Link to="/org/projects">بازگشت به پروژه‌ها</Link>}>
      <ProCard direction="column" gutter={[0, 16]} ghost>
        <ProCard bordered>
          <Descriptions size="small" column={{ xs: 1, sm: 2, md: 3 }}>
            <Descriptions.Item label="استاندارد هدف"><span dir="ltr">{p.edition}</span></Descriptions.Item>
            <Descriptions.Item label="هدف پرونده">{p.goal === "certification" ? "پیاده‌سازی و آمادگی گواهی" : "پیاده‌سازی"}</Descriptions.Item>
            <Descriptions.Item label="جایگاه در زنجیره تأمین">{CHAIN_LABEL[p.supply_chain_position ?? ""] ?? "تعیین نشده (پروژه قدیمی)"}</Descriptions.Item>
            <Descriptions.Item label="تاریخ هدف">{p.target_date ?? "تعیین نشده"}</Descriptions.Item>
            <Descriptions.Item label="نسخه مسیر اجرایی">{p.template_version.toLocaleString("fa-IR")}</Descriptions.Item>
            <Descriptions.Item label="ایجادکننده">{p.created_by}</Descriptions.Item>
            <Descriptions.Item label="شناسه پرونده"><span dir="ltr">#{p.id}</span></Descriptions.Item>
          </Descriptions>
        </ProCard>
        <Alert type="info" showIcon message={`${p.progress.done.toLocaleString("fa-IR")} از ${p.progress.total.toLocaleString("fa-IR")} گام انجام شده`}
          description={<><Progress percent={p.progress.total ? Math.round((100 * p.progress.done) / p.progress.total) : 0} />
            مسیر اجرا نسخهٔ {p.template_version.toLocaleString("fa-IR")} است و هنگام ساخت پروژه ثبت شده؛ تغییرات بعدی قالب روی این پروژه اثر نمی‌گذارد.
            شمارهٔ بندها فقط اشاره‌ای به متن استاندارد است؛ آن را با نسخهٔ مجاز خود تطبیق دهید.</>} />
        <AuditPacks projectId={p.id} />
        {phases.map((ph) => (
          <ProCard key={ph} title={p.steps.find((s) => s.phase === ph)!.phase_title} headerBordered>
            {p.steps.filter((s) => s.phase === ph).map((s) => (
              <ProCard key={s.code} bordered style={{ marginBottom: 12 }}>
                <Space direction="vertical" style={{ width: "100%" }}>
                  <Space wrap>
                    <Tag color={COLOR[s.status]}>{s.code}</Tag><strong>{s.title}</strong>
                    {s.clause && <Tag><span dir="ltr">§ {s.clause}</span></Tag>}
                    {s.suggested_done && <Tag color="gold">سامانه داده‌اش را دیده؛ تأیید با شما</Tag>}
                  </Space>
                  <div>{s.summary}</div>
                  {s.depends_on.length > 0 && <small>پیش‌نیاز: {s.depends_on.join("، ")}</small>}
                  <div>
                    <strong>شواهد</strong>
                    {s.evidence.length === 0 && <span style={{ marginInlineStart: 8, opacity: 0.7 }}>
                      {["done", "not_applicable"].includes(s.status) ? "بدون شاهد (بسته‌شده پیش از الزام شواهد)" : "هنوز ثبت نشده"}</span>}
                    {s.evidence.map((e) => (
                      <div key={e.id} style={{ marginTop: 4 }}>
                        <Tag color={e.kind === "system" ? "gold" : undefined}>{KIND[e.kind]}</Tag>
                        <span style={e.voided ? { textDecoration: "line-through", opacity: 0.6 } : undefined}>
                          {e.title} — {e.reference.startsWith("http") ? <a href={e.reference} target="_blank" rel="noreferrer" dir="ltr">{e.reference}</a> : <span dir="ltr">{e.reference}</span>}
                        </span>
                        <small> ({e.added_by}{e.voided ? ` · ابطال‌شده: ${e.void_reason}` : ""})</small>
                        {!e.voided && e.kind !== "system" && !["done", "not_applicable"].includes(s.status) && (
                          <ModalForm<{ reason: string }> title="ابطال شاهد" trigger={<Button size="small" type="link">ابطال</Button>} modalProps={{ destroyOnClose: true }}
                            onFinish={(v) => evApi(`/v1/projects/${p.id}/steps/${s.code}/evidence/${e.id}/void`, v)}>
                            <ProFormText name="reason" label="دلیل ابطال" rules={[{ required: true, min: 5, message: "حداقل ۵ نویسه" }]} />
                          </ModalForm>)}
                      </div>))}
                    {!["done", "not_applicable"].includes(s.status) && (
                      <ModalForm<{ kind: string; title: string; reference: string }> title="افزودن شاهد" initialValues={{ kind: "document" }}
                        trigger={<Button size="small" style={{ marginTop: 6 }}>افزودن شاهد</Button>} modalProps={{ destroyOnClose: true }}
                        onFinish={(v) => evApi(`/v1/projects/${p.id}/steps/${s.code}/evidence`, v)}>
                        <ProFormSelect name="kind" label="نوع" rules={[{ required: true }]}
                          options={[{ value: "document", label: "سند" }, { value: "record", label: "سابقه (مثلاً صورت‌جلسه)" }, { value: "link", label: "لینک" }]} />
                        <ProFormText name="title" label="عنوان" rules={[{ required: true, min: 2 }]} />
                        <ProFormText name="reference" label="شمارهٔ سند، محل نگهداری یا نشانی (لینک باید با https:// شروع شود)" fieldProps={{ dir: "ltr" }} rules={[{ required: true, min: 3 }]} />
                      </ModalForm>)}
                  </div>
                  <Space wrap>
                    <Select value={s.status} style={{ width: 150 }} onChange={(status) => patch(s.code, { status })}
                      options={Object.entries(STATUS).map(([value, label]) => ({ value, label,
                        disabled: sod && s.worked_by === me?.username && (value === "done" || value === "not_applicable") && s.status !== value }))} />
                    {s.route && <Link to={s.route}><Button size="small">برو به ابزار</Button></Link>}
                    {s.ref_standard && (s.ref_project_id
                      ? <Link to={`/org/projects/${s.ref_project_id}`}><Button size="small">جزئیات اجرا در پروژهٔ {s.ref_standard.replace("iso-", "ISO ")}</Button></Link>
                      : <Link to="/org/projects"><Button size="small" type="dashed">برای جزئیات، پروژهٔ {s.ref_standard.replace("iso-", "ISO ")} بسازید</Button></Link>)}
                  </Space>
                  <Input.TextArea defaultValue={s.note ?? ""} placeholder="یادداشت و شواهد (مثلاً نام سند)" autoSize
                    onBlur={(e) => e.target.value !== (s.note ?? "") && patch(s.code, { note: e.target.value })} />
                  {s.updated_by && <small>آخرین تغییر: {s.updated_by}{s.worked_by ? ` · آخرین کار روی گام: ${s.worked_by}` : ""}</small>}
                </Space>
              </ProCard>
            ))}
          </ProCard>
        ))}
      </ProCard>
    </PageContainer>
  );
}
