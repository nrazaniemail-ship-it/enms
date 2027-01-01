import { ArrowLeftOutlined, BookOutlined, CompassOutlined } from "@ant-design/icons";
import { PageContainer, ProCard } from "@ant-design/pro-components";
import { Alert, Button, Card, Col, Empty, Row, Spin, Steps, Tag, Typography, message } from "antd";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { API_CONFIGURED, api } from "./api";

type Step = { code: string; phase: string; phase_title: string; title: string; summary: string; clause: string | null; route: string | null; depends_on: string[] };
type Standard = { slug: string; code: string; edition: string; title_fa: string; role_fa: string; kind: string; certifiable: boolean; verified: boolean; verified_on: string | null; source: string; path_available: boolean; path: null | { version: number; steps: Step[] } };
const PRIORITY = ["iso-50006", "iso-50001"];
const PRIORITY_NOTE: Record<string, string> = {
  "iso-50006": "زیرساخت داده و سنجش عملکرد انرژی: مرزها، جریان‌ها، متغیرها، EnPI، خط مبنا و اثبات بهبود.",
  "iso-50001": "استقرار سیستم مدیریت انرژی: رهبری، برنامه‌ریزی، پشتیبانی، عملیات، ارزیابی و بهبود مستمر."
};

const FALLBACK_STANDARDS: Standard[] = [
  { slug: "iso-50001", code: "ISO 50001", edition: "ISO 50001:2018 + Amd 1:2024", title_fa: "سیستم‌های مدیریت انرژی — الزامات همراه با راهنمای استفاده", role_fa: "استاندارد الزام‌دار و تنها استاندارد گواهی‌پذیر خانواده؛ همراه با اصلاحیه اقدام اقلیمی ۲۰۲۴.", kind: "requirements", certifiable: true, verified: true, verified_on: "2026-12-22", source: "https://www.iso.org/standard/69426.html", path_available: true, path: null },
  { slug: "iso-50002-1", code: "ISO 50002-1", edition: "ISO 50002-1:2025", title_fa: "ممیزی انرژی — بخش ۱: الزامات عمومی", role_fa: "روش عمومی انجام ممیزی انرژی.", kind: "audit", certifiable: false, verified: true, verified_on: "2026-12-22", source: "https://www.iso.org/standard/83645.html", path_available: false, path: null },
  { slug: "iso-50002-2", code: "ISO 50002-2", edition: "ISO 50002-2:2025", title_fa: "ممیزی انرژی — بخش ۲: ساختمان‌ها", role_fa: "راهنمای ممیزی انرژی ساختمان.", kind: "audit", certifiable: false, verified: true, verified_on: "2026-12-22", source: "https://www.iso.org/committee/6077221.html", path_available: false, path: null },
  { slug: "iso-50002-3", code: "ISO 50002-3", edition: "ISO 50002-3:2025", title_fa: "ممیزی انرژی — بخش ۳: فرایندها", role_fa: "راهنمای ممیزی فرایندهای صنعتی؛ مرتبط با زنجیره فولاد.", kind: "audit", certifiable: false, verified: true, verified_on: "2026-12-22", source: "https://www.iso.org/committee/6077221.html", path_available: false, path: null },
  { slug: "iso-50003", code: "ISO 50003", edition: "ISO 50003:2021", title_fa: "الزامات نهادهای ممیزی و صدور گواهی", role_fa: "مرجع نهاد گواهی‌دهنده، نه کارخانه ارزیابی‌شونده.", kind: "certification_body", certifiable: false, verified: true, verified_on: "2026-12-22", source: "https://www.iso.org/committee/6077221.html", path_available: false, path: null },
  { slug: "iso-50004", code: "ISO 50004", edition: "ISO 50004:2020", title_fa: "راهنمای پیاده‌سازی، نگهداری و بهبود سیستم مدیریت انرژی", role_fa: "راهنمای پشتیبان استقرار ISO 50001.", kind: "guidance", certifiable: false, verified: true, verified_on: "2026-12-22", source: "https://www.iso.org/committee/6077221.html", path_available: false, path: null },
  { slug: "iso-50005", code: "ISO 50005", edition: "ISO 50005:2021", title_fa: "راهنمای پیاده‌سازی مرحله‌ای", role_fa: "مسیر بلوغ تدریجی سیستم مدیریت انرژی.", kind: "guidance", certifiable: false, verified: true, verified_on: "2026-12-22", source: "https://www.iso.org/committee/6077221.html", path_available: false, path: null },
  { slug: "iso-50006", code: "ISO 50006", edition: "ISO 50006:2023", title_fa: "ارزیابی عملکرد انرژی با شاخص‌ها (EnPI) و خط مبنا (EnB)", role_fa: "چاپ دوم ۲۰۲۳؛ هسته محاسباتی نمو برای سنجش عملکرد انرژی.", kind: "guidance", certifiable: false, verified: true, verified_on: "2026-12-22", source: "https://www.iso.org/standard/79367.html", path_available: true, path: null },
  { slug: "iso-50007", code: "ISO 50007", edition: "سال باید تأیید شود", title_fa: "خدمات انرژی — ارزیابی و بهبود خدمت به کاربران", role_fa: "مرتبط با ارائه‌دهندگان خدمات انرژی.", kind: "guidance", certifiable: false, verified: false, verified_on: null, source: "https://www.iso.org/committee/6077221.html", path_available: false, path: null },
  { slug: "iso-50009", code: "ISO 50009", edition: "ISO 50009:2021", title_fa: "سیستم مشترک مدیریت انرژی در چند سازمان", role_fa: "مناسب گروه‌های صنعتی و چندسایتی.", kind: "guidance", certifiable: false, verified: true, verified_on: "2026-12-22", source: "https://www.iso.org/committee/6077221.html", path_available: false, path: null },
  { slug: "iso-pas-50010", code: "ISO/PAS 50010", edition: "ISO/PAS 50010:2023", title_fa: "راهنمای انرژی خالص‌صفر در بهره‌برداری", role_fa: "مشخصه عمومی (PAS)، نه استاندارد کامل.", kind: "guidance", certifiable: false, verified: true, verified_on: "2026-12-22", source: "https://www.iso.org/committee/6077221.html", path_available: false, path: null },
  { slug: "iso-ts-50011", code: "ISO/TS 50011", edition: "ISO/TS 50011:2023", title_fa: "سنجش بلوغ مدیریت انرژی بر پایه ۵۰۰۰۱", role_fa: "مناسب خودارزیابی پیش از ممیزی.", kind: "assessment", certifiable: false, verified: true, verified_on: "2026-12-22", source: "https://www.iso.org/committee/6077221.html", path_available: false, path: null },
  { slug: "iso-50012", code: "ISO/DIS 50012", edition: "پیش‌نویس در دست تدوین", title_fa: "برنامه گردآوری داده‌های انرژی", role_fa: "پروژه در دست تدوین؛ هنوز استاندارد منتشرشده نیست.", kind: "guidance", certifiable: false, verified: true, verified_on: "2026-12-22", source: "https://www.iso.org/committee/6077221.html", path_available: false, path: null },
  { slug: "iso-50014", code: "ISO 50014", edition: "شماره و سال باید تأیید شود", title_fa: "ارزیابی اقتصادی و مالی پروژه‌های صرفه‌جویی انرژی", role_fa: "اطلاعات نسخه نیازمند بازبینی رسمی است.", kind: "guidance", certifiable: false, verified: false, verified_on: null, source: "https://www.iso.org/committee/6077221.html", path_available: false, path: null },
  { slug: "iso-50015", code: "ISO 50015", edition: "ISO 50015:2014", title_fa: "اندازه‌گیری و راستی‌آزمایی عملکرد انرژی سازمان", role_fa: "مرجع مکمل M&V؛ وضعیت بازنگری باید کنترل شود.", kind: "mv", certifiable: false, verified: true, verified_on: "2026-12-22", source: "https://www.iso.org/committee/6077221.html", path_available: false, path: null },
  { slug: "iso-50046", code: "ISO 50046", edition: "شماره و سال باید تأیید شود", title_fa: "روش‌های عمومی پیش‌بینی صرفه‌جویی انرژی", role_fa: "روش‌های پیش‌بینی پیش از اجرای اقدام.", kind: "guidance", certifiable: false, verified: false, verified_on: null, source: "https://www.iso.org/committee/6077221.html", path_available: false, path: null },
  { slug: "iso-50047", code: "ISO 50047", edition: "ISO 50047:2016", title_fa: "تعیین صرفه‌جویی انرژی در سازمان‌ها", role_fa: "روش مکمل برای تعیین صرفه‌جویی تحقق‌یافته.", kind: "mv", certifiable: false, verified: true, verified_on: "2026-12-22", source: "https://www.iso.org/committee/6077221.html", path_available: false, path: null },
  { slug: "iso-50049", code: "ISO 50049", edition: "ISO 50049:2020", title_fa: "روش‌های محاسبه بهره‌وری انرژی", role_fa: "کاربرد کلان در سطح کشور و منطقه.", kind: "guidance", certifiable: false, verified: true, verified_on: "2026-12-22", source: "https://www.iso.org/committee/6077221.html", path_available: false, path: null }
];
const FALLBACK_PATHS: Record<string, Step[]> = {
  "iso-50006": [
    ["S01","A","اطلاعات و دامنه","گردآوری اطلاعات اولیه عملکرد انرژی","قبض‌ها، تولید، سوابق مصرف، فهرست تجهیزات و داده‌های تاریخی را جمع‌آوری کنید.","5.1","/org/bills"],
    ["S02","A","اطلاعات و دامنه","تعیین کاربران شاخص‌ها و نیازهای تصمیم‌گیری","مشخص کنید هر شاخص را چه کسی، با چه تناوبی و برای کدام تصمیم استفاده می‌کند.","5.2",null],
    ["S03","A","اطلاعات و دامنه","تعریف مرز و محدوده شاخص","مرز سایت، کارخانه، واحد، خط تولید یا تجهیز را روشن کنید.","5.3","/org/baseline"],
    ["S04","A","اطلاعات و دامنه","تعیین جریان‌های انرژی و نقاط اندازه‌گیری","برق، گاز، سوخت، بخار و سایر حامل‌ها را در مرزهای تعریف‌شده ثبت کنید.","5.4","/org/registers"],
    ["S05","A","اطلاعات و دامنه","شناسایی متغیرهای مؤثر و عوامل ایستا","تناژ، گرید، ساعات کار، دمای شارژ، توقف و ظرفیت ثابت تجهیزات را تفکیک کنید.","5.5","/org/registers"],
    ["S06","A","اطلاعات و دامنه","برنامه گردآوری و کنترل کیفیت داده","منبع، تناوب، مسئول، کامل‌بودن، داده پرت و خطای اندازه‌گیری را کنترل کنید.","5.6","/org/import"],
    ["S07","B","شاخص‌ها","انتخاب و تعریف EnPI","شاخص ساده، نسبت انرژی ویژه یا مدل نرمال‌شده را متناسب با تصمیم انتخاب کنید.","6","/org/baseline"],
    ["S08","C","خط مبنا","انتخاب دوره مبنا","دوره‌ای نماینده از عملکرد عادی و دارای داده کافی انتخاب کنید.","7",null],
    ["S09","C","خط مبنا","نرمال‌سازی و ارزیابی مدل","اثر متغیرهای مؤثر و کیفیت مدل را ارزیابی کنید.","8","/org/baseline"],
    ["S10","C","خط مبنا","اعتبارسنجی و تصویب EnB","بازبینی فنی، تأیید مسئول و کنترل نسخه خط مبنا را انجام دهید.","7","/org/baselines"],
    ["S11","D","نگهداری","تعیین قواعد بازنگری EnPI و EnB","تغییر ظرفیت، تجهیزات، مرز یا شرایط بهره‌برداری را به قواعد بازنگری پیوند دهید.","9","/org/registers"],
    ["S12","E","پایش و اثبات بهبود","پایش و گزارش دوره‌ای","عملکرد واقعی را با مقدار مورد انتظار و عوامل تعدیل‌کننده مقایسه کنید.","10.2","/org/monitoring"],
    ["S13","E","پایش و اثبات بهبود","اثبات بهبود عملکرد انرژی","بهبود را با خط مبنای تعدیل‌شده، دوره گزارش و عدم‌قطعیت مستند کنید.","10.3","/org/indicators"]
  ].map(([code,phase,phase_title,title,summary,clause,route])=>({code,phase,phase_title,title,summary,clause,route,depends_on:[]} as Step)),
  "iso-50001": [
    ["S01","A","زمینه و دامنه","شناخت زمینه سازمان و ذی‌نفعان","عوامل داخلی و خارجی، نیازهای ذی‌نفعان و موضوعات مرتبط با تغییر اقلیم را بررسی کنید.","4.1–4.2",null],
    ["S02","A","زمینه و دامنه","تعیین دامنه و مرز سیستم مدیریت انرژی","سایت‌ها، واحدها، حامل‌ها و موارد خارج از دامنه را مستند کنید.","4.3–4.4",null],
    ["S03","B","رهبری","تعهد مدیریت ارشد","مسئولیت، منابع و پاسخ‌گویی مدیریت ارشد را مستند کنید.","5.1",null],
    ["S04","B","رهبری","تدوین و ابلاغ سیاست انرژی","سیاست انرژی را تصویب و به کارکنان ابلاغ کنید.","5.2",null],
    ["S05","B","رهبری","تعیین نقش‌ها و تیم انرژی","مسئولیت‌ها، اختیارات و شایستگی‌های تیم انرژی را مشخص کنید.","5.3","/org/users"],
    ["S06","C","برنامه‌ریزی","شناسایی ریسک‌ها و فرصت‌ها","ریسک‌ها و فرصت‌های مؤثر بر نتایج سیستم را اولویت‌بندی کنید.","6.1",null],
    ["S07","C","برنامه‌ریزی","انجام بازنگری انرژی","مصرف‌کنندگان عمده، حامل‌ها، متغیرهای مؤثر و فرصت‌های بهبود را تعیین کنید.","6.3","/org/bills"],
    ["S08","C","برنامه‌ریزی","تعریف شاخص‌های عملکرد انرژی","EnPIها را برای مصرف‌کنندگان عمده تعریف کنید؛ جزئیات در مسیر 50006.","6.4","/club/standards/iso-50006"],
    ["S09","C","برنامه‌ریزی","تعیین خط مبنای انرژی","خط مبنای نرمال‌شده را با روش 50006 تعیین و تصویب کنید.","6.5","/club/standards/iso-50006"],
    ["S10","C","برنامه‌ریزی","برنامه گردآوری داده انرژی","ویژگی‌های کلیدی، تناوب، مسئول و روش نگهداری داده را تعیین کنید.","6.6","/org/import"],
    ["S11","C","برنامه‌ریزی","تعیین اهداف و برنامه‌های اقدام","اهداف قابل سنجش، مسئول، منابع و زمان‌بندی را تصویب کنید.","6.2",null],
    ["S12","D","پشتیبانی","تأمین منابع","منابع انسانی، زیرساخت، تجهیزات اندازه‌گیری و بودجه را تأمین کنید.","7.1",null],
    ["S13","D","پشتیبانی","تعیین شایستگی","شایستگی نقش‌های مؤثر و سوابق آموزش را ثبت کنید.","7.2",null],
    ["S14","D","پشتیبانی","افزایش آگاهی","آگاهی کارکنان از سیاست و نقش خود را اثبات کنید.","7.3",null],
    ["S15","D","پشتیبانی","برنامه‌ریزی ارتباطات","چه چیزی، چه وقت، به چه کسی و چگونه اطلاع‌رسانی می‌شود؟","7.4",null],
    ["S16","D","پشتیبانی","کنترل اطلاعات مستند","اسناد، سوابق، نسخه‌ها، تأیید و نگهداری را کنترل کنید.","7.5",null],
    ["S17","E","عملیات","کنترل عملیاتی مصرف‌کنندگان عمده","معیارهای بهره‌برداری و نگهداری را برای SEUها تعریف و پایش کنید.","8.1",null],
    ["S18","E","عملیات","توجه به عملکرد انرژی در طراحی","در طراحی یا تغییر تجهیزات و تأسیسات، عملکرد انرژی را لحاظ کنید.","8.2",null],
    ["S19","E","عملیات","تدارکات با معیار عملکرد انرژی","معیارهای انرژی را در خرید انرژی، تجهیزات و خدمات لحاظ کنید.","8.3",null],
    ["S20","F","ارزیابی عملکرد","پایش، اندازه‌گیری و تحلیل عملکرد","عملکرد انرژی و بهبود را با روش‌های 50006 پایش و ارزیابی کنید.","9.1.1","/club/standards/iso-50006"],
    ["S21","F","ارزیابی عملکرد","ارزیابی انطباق قانونی","انطباق با الزامات قانونی و سایر تعهدات را ارزیابی کنید.","9.1.2",null],
    ["S22","F","ارزیابی عملکرد","ممیزی داخلی سیستم","ممیزی داخلی بی‌طرفانه و برنامه‌ریزی‌شده را انجام دهید.","9.2",null],
    ["S23","F","ارزیابی عملکرد","بازنگری مدیریت","ورودی‌ها، عملکرد، ممیزی‌ها و تصمیم‌های مدیریت را ثبت کنید.","9.3",null],
    ["S24","G","بهبود","مدیریت عدم‌انطباق و اقدام اصلاحی","علت ریشه‌ای، اقدام اصلاحی و اثربخشی آن را ثبت کنید.","10.1",null],
    ["S25","G","بهبود","بهبود مستمر","بهبود عملکرد انرژی و اثربخشی سیستم را به‌طور دوره‌ای اثبات کنید.","10.2",null]
  ].map(([code,phase,phase_title,title,summary,clause,route])=>({code,phase,phase_title,title,summary,clause,route,depends_on:[]} as Step))
};

const KIND: Record<string, string> = { requirements: "الزام‌دار", audit: "ممیزی انرژی", certification_body: "نهاد گواهی‌دهنده", guidance: "راهنما", assessment: "سنجش بلوغ", mv: "اندازه‌گیری و راستی‌آزمایی" };

export function ClubStandardsPage() {
  const { slug } = useParams();
  const [standards, setStandards] = useState<Standard[]>([]);
  const [detail, setDetail] = useState<Standard | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    let active = true;
    if (!API_CONFIGURED) {
      setStandards(FALLBACK_STANDARDS);
      setLoading(false);
      return () => { active = false; };
    }
    api("/v1/standards").then(async r => {
      if (!r.ok) throw new Error(String(r.status));
      return await r.json() as Standard[];
    }).then(data => { if (active) setStandards(data); })
      .catch(() => { if (active) setStandards(FALLBACK_STANDARDS); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!slug) { setDetail(null); return; }
    let active = true;
    const local = FALLBACK_STANDARDS.find(s => s.slug === slug);
    const fallbackDetail = local ? { ...local, path: FALLBACK_PATHS[slug] ? { version: 1, steps: FALLBACK_PATHS[slug] } : null } : null;
    setDetailLoading(true);
    if (!API_CONFIGURED) {
      setDetail(fallbackDetail);
      setDetailLoading(false);
      return () => { active = false; };
    }
    api(`/v1/standards/${encodeURIComponent(slug)}`).then(async r => {
      if (!r.ok) throw new Error(String(r.status));
      return await r.json() as Standard;
    }).then(data => { if (active) setDetail(data); })
      .catch(() => { if (active) setDetail(fallbackDetail); })
      .finally(() => { if (active) setDetailLoading(false); });
    return () => { active = false; };
  }, [slug]);

  if (slug) return <PageContainer title={detail ? `${detail.code} | مسیر پیاده‌سازی` : "مسیر پیاده‌سازی استاندارد"}
    subTitle={detail?.edition} extra={[<Button key="back" icon={<ArrowLeftOutlined />}><Link to="/club/standards">بازگشت به استانداردها</Link></Button>]}>
    {detailLoading ? <Spin /> : !detail ? <Empty description="استاندارد یا مسیر اجرایی پیدا نشد" /> : <>
      <Alert showIcon type="info" message={detail.title_fa} description={detail.role_fa} />
      {!detail.path ? <Alert style={{ marginTop: 16 }} type="warning" message="مسیر اجرایی گام‌به‌گام این استاندارد هنوز در نمو تعریف نشده است." /> : <>
        <ProCard bordered style={{ marginTop: 16 }} title="مشخصات مسیر اجرایی" extra={<Tag color="blue">نسخه مسیر {detail.path.version.toLocaleString("fa-IR")}</Tag>}>
          <Typography.Paragraph>این مسیر راهنمای اجرایی نمو است و جایگزین متن رسمی استاندارد نیست. شماره بندها فقط برای ارجاع به نسخه دارای مجوز درج شده‌اند.</Typography.Paragraph>
          <Steps direction="vertical" current={-1} items={detail.path.steps.map((step, i) => ({
            title: <span>{step.title} {step.clause && <Tag><span dir="ltr">بند {step.clause}</span></Tag>}</span>,
            description: <div style={{ paddingBottom: 12 }}>
              <Tag color="processing">{step.phase_title}</Tag>
              <Typography.Paragraph style={{ marginTop: 8 }}>{step.summary}</Typography.Paragraph>
              {step.depends_on.length > 0 && <Typography.Text type="secondary">پیش‌نیاز: {step.depends_on.join("، ")}</Typography.Text>}
              {step.route && <div style={{ marginTop: 8 }}><Button size="small" type="link" icon={<CompassOutlined />}><Link to={step.route}>رفتن به ابزار مرتبط در نمو</Link></Button></div>}
            </div>,
            status: "wait" as const,
            icon: <span>{(i + 1).toLocaleString("fa-IR")}</span>
          }))} />
        </ProCard>
        <Alert style={{ marginTop: 16 }} type="warning" showIcon message="وضعیت فعلی: مشاهده مسیر آزاد است؛ ثبت پروژه، شواهد و تأیید گام‌ها به اتصال مجاز Backend نیاز دارد." />
      </>}
      <div style={{ marginTop: 16 }}><a href={detail.source} target="_blank" rel="noreferrer">صفحه مرجع رسمی استاندارد در ISO</a></div>
    </>}
  </PageContainer>;

  const sorted = [...standards].sort((a, b) => {
    const ai = PRIORITY.indexOf(a.slug), bi = PRIORITY.indexOf(b.slug);
    return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
  });
  return <PageContainer title="استانداردهای انرژی" subTitle="کاتالوگ خانواده ISO 50000 و مسیرهای اجرایی پیاده‌سازی در سازمان">
    <Alert showIcon type="info" message="اولویت پیاده‌سازی باشگاه انرژی"
      description="ابتدا زیرساخت سنجش و ارزیابی عملکرد انرژی بر پایه ISO 50006 و سپس استقرار یکپارچه سیستم مدیریت انرژی بر پایه ISO 50001 توسعه می‌یابد." />
    {loading ? <Spin style={{ display: "block", margin: 32 }} /> : <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
      {sorted.map(s => {
        const priority = PRIORITY.includes(s.slug);
        return <Col xs={24} sm={12} xl={8} key={s.slug}>
          <Card hoverable bordered style={{ height: "100%" }} title={<span><BookOutlined /> <span dir="ltr">{s.code}</span></span>}
            extra={priority ? <Tag color="blue">اولویت توسعه</Tag> : <Tag>{KIND[s.kind] ?? s.kind}</Tag>}>
            <Typography.Title level={5}>{s.title_fa}</Typography.Title>
            <Typography.Paragraph type="secondary">{s.role_fa}</Typography.Paragraph>
            {priority && <Typography.Paragraph>{PRIORITY_NOTE[s.slug]}</Typography.Paragraph>}
            <Row justify="space-between" align="middle">
              <Tag color={s.path_available ? "success" : "default"}>{s.path_available ? "دارای مسیر اجرایی" : "در نقشه راه"}</Tag>
              <Typography.Text type="secondary" dir="ltr">{s.edition}</Typography.Text>
            </Row>
            <Button block type="primary" ghost style={{ marginTop: 16 }} >
              <Link to={`/club/standards/${s.slug}`}>مشاهده گام‌های پیاده‌سازی</Link>
            </Button>
          </Card>
        </Col>;
      })}
    </Row>}
  </PageContainer>;
}
