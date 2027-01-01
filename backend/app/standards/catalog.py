"""ISO 50000 family catalogue (reference data, versioned with the code).

Only public catalogue metadata (numbers, titles, edition, status) is recorded here. No standard text is stored.
`verified` means the entry was checked against an official ISO page on `verified_on`; otherwise the number or
year must be confirmed before it is shown to customers as fact.
"""
ISO = "https://www.iso.org/standard/{}.html"
TC = "https://www.iso.org/committee/6077221.html"
VERIFIED_ON = "2026-12-22"

CATALOG = [
    dict(slug="iso-50001", code="ISO 50001", edition="ISO 50001:2018 + Amd 1:2024", year=2018, status="published",
         kind="requirements", certifiable=True, verified=True, source=ISO.format(69426), path_available=True,
         title="Energy management systems — Requirements with guidance for use",
         title_fa="سیستم‌های مدیریت انرژی — الزامات همراه با راهنمای استفاده",
         role_fa="استاندارد الزام‌دار و تنها استاندارد گواهی‌پذیر خانواده. اصلاحیهٔ ۲۰۲۴ دربارهٔ اقدام اقلیمی است."),
    dict(slug="iso-50002-1", code="ISO 50002-1", edition="ISO 50002-1:2025", year=2025, status="published",
         kind="audit", certifiable=False, verified=True, source=TC, path_available=True,
         title="Energy audits — Part 1: General requirements with guidance for use",
         title_fa="ممیزی انرژی — بخش ۱: الزامات عمومی", role_fa="روش انجام ممیزی انرژی؛ ورودی شناسایی فرصت‌های بهبود."),
    dict(slug="iso-50002-2", code="ISO 50002-2", edition="ISO 50002-2:2025", year=2025, status="published",
         kind="audit", certifiable=False, verified=True, source=TC,
         title="Energy audits — Part 2: Guidance for buildings", title_fa="ممیزی انرژی — بخش ۲: ساختمان‌ها",
         role_fa="راهنمای ممیزی در ساختمان."),
    dict(slug="iso-50002-3", code="ISO 50002-3", edition="ISO 50002-3:2025", year=2025, status="published",
         kind="audit", certifiable=False, verified=True, source=TC, path_available=True,
         title="Energy audits — Part 3: Guidance for processes", title_fa="ممیزی انرژی — بخش ۳: فرایندها",
         role_fa="راهنمای ممیزی در فرایندهای صنعتی؛ مرتبط با فولاد."),
    dict(slug="iso-50003", code="ISO 50003", edition="ISO 50003:2021", year=2021, status="published",
         kind="certification_body", certifiable=False, verified=True, source=TC,
         title="Energy management systems — Requirements for bodies providing audit and certification of EnMS",
         title_fa="الزامات نهادهای ممیزی و صدور گواهی", role_fa="برای نهاد گواهی‌دهنده؛ مرجع درگاه ارزیاب، نه سازمان ارزیابی‌شونده."),
    dict(slug="iso-50004", code="ISO 50004", edition="ISO 50004:2020", year=2020, status="published",
         kind="guidance", certifiable=False, verified=True, source=TC,
         title="Energy management systems — Guidance for the implementation, maintenance and improvement of an ISO 50001 EnMS",
         title_fa="راهنمای پیاده‌سازی، نگهداری و بهبود سیستم ISO 50001", role_fa="راهنمای گام‌به‌گام پیاده‌سازی ۵۰۰۰۱."),
    dict(slug="iso-50005", code="ISO 50005", edition="ISO 50005:2021", year=2021, status="published",
         kind="guidance", certifiable=False, verified=True, source=ISO.format(76428),
         title="Energy management systems — Guidelines for a phased implementation",
         title_fa="راهنمای پیاده‌سازی مرحله‌ای", role_fa="مسیر مرحله‌ای (۱۲ عنصر، ۴ سطح بلوغ) برای سازمان‌های کوچک؛ پلی به ۵۰۰۰۱."),
    dict(slug="iso-50006", code="ISO 50006", edition="ISO 50006:2023", year=2023, status="published",
         kind="guidance", certifiable=False, verified=True, source=ISO.format(79367), path_available=True,
         title="Energy management systems — Evaluating energy performance using EnPIs and EnBs",
         title_fa="ارزیابی عملکرد انرژی با شاخص‌ها (EnPI) و خط مبنا (EnB)",
         role_fa="چاپ دوم (۲۰۲۳) جایگزین نسخهٔ ۲۰۱۴ شد. هستهٔ محاسباتی نمو."),
    dict(slug="iso-50007", code="ISO 50007", edition="ISO 50007 (سال باید تأیید شود)", year=None, status="published",
         kind="guidance", certifiable=False, verified=False, source=TC,
         title="Energy services — Guidelines for the assessment and improvement of the energy service to users",
         title_fa="خدمات انرژی — ارزیابی و بهبود خدمت به کاربران", role_fa="مرتبط با شرکت‌های ارائه‌دهندهٔ خدمات انرژی."),
    dict(slug="iso-50009", code="ISO 50009", edition="ISO 50009:2021", year=2021, status="published",
         kind="guidance", certifiable=False, verified=True, source=ISO.format(51872),
         title="Energy management systems — Guidance for a common EnMS in multiple organizations",
         title_fa="سیستم مشترک مدیریت انرژی در چند سازمان", role_fa="برای گروه‌های صنعتی و شهرک‌ها."),
    dict(slug="iso-pas-50010", code="ISO/PAS 50010", edition="ISO/PAS 50010:2023", year=2023, status="published",
         kind="guidance", certifiable=False, verified=True, source=ISO.format(51873),
         title="Guidance for net zero energy in operations using an ISO 50001 EnMS",
         title_fa="راهنمای انرژی خالص‌صفر در بهره‌برداری", role_fa="مشخصهٔ عمومی (PAS)، نه استاندارد کامل."),
    dict(slug="iso-ts-50011", code="ISO/TS 50011", edition="ISO/TS 50011:2023", year=2023, status="published",
         kind="assessment", certifiable=False, verified=True, source=TC,
         title="Energy management systems — Assessing energy management using ISO 50001:2018",
         title_fa="سنجش بلوغ مدیریت انرژی بر پایهٔ ۵۰۰۰۱", role_fa="مشخصهٔ فنی (TS)؛ مناسب خودارزیابی پیش از ممیزی."),
    dict(slug="iso-50012", code="ISO/DIS 50012", edition="پیش‌نویس در دست تدوین", year=None, status="under_development",
         kind="guidance", certifiable=False, verified=True, source=TC,
         title="Energy management systems — Energy data collection plan", title_fa="برنامهٔ گردآوری داده‌های انرژی",
         role_fa="هنوز منتشر نشده؛ مرتبط با ماژول داده."),
    dict(slug="iso-50014", code="ISO 50014", edition="ISO 50014 (شماره و سال باید تأیید شود)", year=None, status="published",
         kind="guidance", certifiable=False, verified=False, source=TC,
         title="Energy saving projects (EnSPs) — Guidelines for economic and financial evaluation",
         title_fa="ارزیابی اقتصادی و مالی پروژه‌های صرفه‌جویی انرژی", role_fa="مبنای محاسبهٔ بازگشت سرمایه."),
    dict(slug="iso-50015", code="ISO 50015", edition="ISO 50015:2014", year=2014, status="published",
         kind="mv", certifiable=False, verified=True, source=TC,
         title="Energy management systems — Measurement and verification of energy performance of organizations",
         title_fa="اندازه‌گیری و راستی‌آزمایی (M&V) عملکرد انرژی", role_fa="در دست بازنگری است؛ نسخه را پیش از استفاده بازبینی کنید."),
    dict(slug="iso-50046", code="ISO 50046", edition="ISO 50046 (شماره و سال باید تأیید شود)", year=None, status="published",
         kind="guidance", certifiable=False, verified=False, source=TC,
         title="General methods for predicting energy savings", title_fa="روش‌های پیش‌بینی صرفه‌جویی انرژی",
         role_fa="پیش‌بینی پیش از اجرای اقدام."),
    dict(slug="iso-50047", code="ISO 50047", edition="ISO 50047:2016", year=2016, status="published",
         kind="mv", certifiable=False, verified=True, source=TC,
         title="Energy savings — Determination of energy savings in organizations",
         title_fa="تعیین صرفه‌جویی انرژی در سازمان‌ها", role_fa="محاسبهٔ صرفه‌جویی واقعی پس از اجرا."),
    dict(slug="iso-50049", code="ISO 50049", edition="ISO 50049:2020", year=2020, status="published",
         kind="guidance", certifiable=False, verified=True, source=TC,
         title="Calculation methods for energy efficiency (title to verify)", title_fa="روش‌های محاسبهٔ بهره‌وری انرژی",
         role_fa="مقیاس کلان (کشور و منطقه)؛ کم‌ربط به نمو."),
]
DETAILED_PATH_SLUGS = {"iso-50001", "iso-50006", "iso-50002-1", "iso-50002-3"}
STARTER_PATH_SLUGS = {
    "iso-50002-2", "iso-50004", "iso-50005", "iso-50007", "iso-50009",
    "iso-pas-50010", "iso-ts-50011", "iso-50014", "iso-50015", "iso-50046", "iso-50047",
}

for _c in CATALOG:
    _c.setdefault("path_available", False)
    if _c["slug"] in STARTER_PATH_SLUGS:
        _c["path_available"] = True
    _c["path_level"] = ("detailed" if _c["slug"] in DETAILED_PATH_SLUGS
                        else "starter" if _c["slug"] in STARTER_PATH_SLUGS else "unavailable")
    _c["verified_on"] = VERIFIED_ON if _c["verified"] else None


def get(slug: str) -> dict | None:
    return next((c for c in CATALOG if c["slug"] == slug), None)
