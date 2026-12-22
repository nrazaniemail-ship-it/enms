import { PageContainer, ProCard } from "@ant-design/pro-components";
import { Alert, Button, Input, Progress, Select, Space, Spin, Tag, message } from "antd";
import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { api } from "./api";

type Step = { code: string; phase: string; phase_title: string; clause: string | null; title: string; summary: string;
  depends_on: string[]; route: string | null; ref_standard: string | null; ref_project_id: number | null; status: string; note: string | null; updated_by: string | null; suggested_done: boolean };
type Project = { id: number; name: string; edition: string; goal: string; template_version: number; created_by: string;
  progress: { done: number; total: number }; steps: Step[] };
const STATUS = { todo: "انجام نشده", doing: "در حال انجام", done: "انجام شد", blocked: "متوقف", not_applicable: "قابل اجرا نیست" };
const COLOR: Record<string, string> = { done: "green", doing: "blue", blocked: "red", not_applicable: "default", todo: "default" };

export function ProjectPage() {
  const { id } = useParams();
  const [p, setP] = useState<Project>();
  const load = useCallback(async () => {
    const res = await api(`/v1/projects/${id}`);
    if (res.status === 401) window.location.assign("/login");
    setP(res.ok ? await res.json() : undefined);
  }, [id]);
  useEffect(() => { void load(); }, [load]);

  const patch = async (code: string, body: object) => {
    const res = await api(`/v1/projects/${id}/steps/${code}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (res.status === 409) message.error(`ابتدا گام‌های پیش‌نیاز را کامل کنید: ${(await res.json()).detail.unmet.join("، ")}`);
    else if (res.status === 403) message.error("نقش شما اجازهٔ تغییر ندارد");
    else if (!res.ok) message.error("ذخیره نشد");
    await load();
  };
  if (!p) return <Spin style={{ margin: 48 }} />;
  const phases = [...new Set(p.steps.map((s) => s.phase))];

  return (
    <PageContainer title={p.name} subTitle={<span dir="ltr">{p.edition}</span>}
      extra={<Link to="/org/projects">بازگشت</Link>}>
      <ProCard direction="column" gutter={[0, 16]} ghost>
        <Alert type="info" showIcon message={`${p.progress.done.toLocaleString("fa-IR")} از ${p.progress.total.toLocaleString("fa-IR")} گام انجام شده`}
          description={<><Progress percent={Math.round((100 * p.progress.done) / p.progress.total)} />
            مسیر اجرا نسخهٔ {p.template_version.toLocaleString("fa-IR")} است و هنگام ساخت پروژه ثبت شده؛ تغییرات بعدی قالب روی این پروژه اثر نمی‌گذارد.
            شمارهٔ بندها فقط اشاره‌ای به متن استاندارد است؛ آن را با نسخهٔ مجاز خود تطبیق دهید.</>} />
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
                  <Space wrap>
                    <Select value={s.status} style={{ width: 150 }} onChange={(status) => patch(s.code, { status })}
                      options={Object.entries(STATUS).map(([value, label]) => ({ value, label }))} />
                    {s.route && <Link to={s.route}><Button size="small">برو به ابزار</Button></Link>}
                    {s.ref_standard && (s.ref_project_id
                      ? <Link to={`/org/projects/${s.ref_project_id}`}><Button size="small">جزئیات اجرا در پروژهٔ {s.ref_standard.replace("iso-", "ISO ")}</Button></Link>
                      : <Link to="/org/projects"><Button size="small" type="dashed">برای جزئیات، پروژهٔ {s.ref_standard.replace("iso-", "ISO ")} بسازید</Button></Link>)}
                  </Space>
                  <Input.TextArea defaultValue={s.note ?? ""} placeholder="یادداشت و شواهد (مثلاً نام سند)" autoSize
                    onBlur={(e) => e.target.value !== (s.note ?? "") && patch(s.code, { note: e.target.value })} />
                  {s.updated_by && <small>آخرین تغییر: {s.updated_by}</small>}
                </Space>
              </ProCard>
            ))}
          </ProCard>
        ))}
      </ProCard>
    </PageContainer>
  );
}
