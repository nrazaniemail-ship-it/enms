---
name: nemo-enms-architecture
version: 1.0.0
description: راهنمای معماری و توسعه تدریجی سامانه مدیریت انرژی NEMO در مخزن enms
---

# Skill معماری سازمانی NEMO / ENMS

## هدف
این Skill مرجع تصمیم‌گیری برای تکامل تدریجی NEMO به سامانه سازمانی مدیریت انرژی، پایش عملکرد، تحلیل، انطباق و ممیزی است. مخزن هدف: `nrazaniemail-ship-it/enms`.

## اصول حاکم
1. حفظ قابلیت‌ها و داده‌های فعلی پیش از هر بهبود.
2. مهاجرت تدریجی، قابل بازگشت و مبتنی بر آزمون؛ نه بازنویسی یک‌باره.
3. هر KPI باید به داده منبع، نسخه فرمول/مدل، ورودی‌ها و تأییدها قابل ردیابی باشد (Evidence by Link).
4. قواعد انرژی در Domain Layer قرار گیرند، نه UI یا endpoint.
5. قابلیت Local-first/Offline موجود تا تصمیم محصولی صریح حفظ شود.
6. مجوزدهی نهایی همیشه سمت سرور اعمال شود.
7. تغییر داده با migration، backup، ثبت سابقه و آزمون انجام شود.
8. نرم‌افزار ابزار پشتیبان انطباق است و نباید بدون ممیزی معتبر ادعای گواهی ISO کند.

## کنترل هویت محصول و اسناد
پیش از تغییر، README، CHANGELOG، roadmap، معماری، workflowها و کد همان شاخه را بررسی کن. شاخه‌های Pishran و NEMO یا اسناد تاریخی را با هم خلط نکن. هر تعارض میان README، roadmap و کد را گزارش کن؛ آن را بی‌صدا اصلاح نکن. تغییرات معماری در شاخه کاری مستقل انجام شوند. شاخه مرجع و commit پایه در گزارش ثبت شوند.

## معماری هدف
**Modular Monolith + Domain-Driven Design + Feature-based Frontend + API-first Backend + Hybrid/Offline-capable Data Architecture**. فعلاً Microservices پیش‌فرض نیست؛ استقرار ساده، on-premise و پشتیبانی محیط صنعتی کم‌اتصال اولویت دارد.

### لایه‌ها
- Experience: React، TypeScript، Vite، PWA/Capacitor در صورت فعال بودن، فارسی و RTL.
- Application: Use Cases، Workflow، مجوزها، اعلان‌ها و orchestration.
- Domain: مدل‌ها و قواعد انرژی، EnPI/EnB، SEU، M&V و invariants مستقل از فریم‌ورک.
- Infrastructure: FastAPI، Pydantic، SQLAlchemy 2، Alembic، PostgreSQL و adapterها.
- Data & Analytics: ingestion، کیفیت داده، تحلیل، lineage، نسخه مدل و audit.

ماژول‌ها از طریق قراردادهای مشخص با هم ارتباط بگیرند؛ دسترسی مستقیم به internals یا جداول ماژول دیگر ممنوع است مگر با قرارداد مستند.

## Frontend
نسخه واقعی وابستگی‌ها را از package.json و lockfile شاخه هدف بخوان؛ از فرض نسخه استفاده نکن. React/TypeScript/Vite حفظ شوند. از router یا cache/query موازی خودداری کن. اگر Refine به کار گرفته شد، از TanStack Query داخلی آن استفاده کن. Ant Design/Design System فعلی حفظ شود؛ مهاجرت به Refine/Ant Design Pro فقط با ADR و اثبات ارزش انجام شود. ECharts برای نمودارها با wrapperهای مشترک قابل استفاده است.

ساختار مقصد:
```
frontend/src/
  app/
  core/{api,auth,storage,sync,workflow,audit,settings}/
  design-system/{components,forms,tables,charts,tokens}/
  modules/{organization,energy-review,measurement,seu,enpi,baseline,planning,monitoring,improvement,mv,compliance,audit,reporting}/
  shared/
```
این ساختار مقصد است؛ انتقال تدریجی و feature-by-feature انجام شود. صفحات مستقیماً به IndexedDB/localStorage وصل نشوند و فقط از repository/service استفاده کنند. منطق دامنه در JSX یا hook نمایشی قرار نگیرد. حالت loading/empty/error/offline و فارسی/RTL در هر feature آزمون شود. مجوز UI صرفاً UX است، نه مرجع امنیت.

## Backend
FastAPI، Pydantic، SQLAlchemy 2، Alembic و PostgreSQL پایه پیشنهادی‌اند. Pandas/Statsmodels برای تحلیل‌هایی که نیاز واقعی دارند استفاده شوند. وابستگی‌ها pin و در CI آزمون شوند؛ استفاده از latest برای production ممنوع.

ساختار مقصد:
```
backend/app/
  api/ core/ identity/ organization/
  energy_review/ measurement/ seu/ enpi/ baseline/
  analytics/ planning/ operations/ workflow/
  documents/ audit/ integrations/ reporting/
```
endpointها نازک و متکی به Use Case باشند؛ schema ورودی/خروجی از ORM جدا باشد؛ تراکنش در مرز Application Service مدیریت شود؛ API نسخه‌دار و OpenAPI پایدار داشته باشد. job queue یا microservice بدون نیاز اندازه‌گیری‌شده اضافه نشود.

## Bounded Contextهای انرژی
1. Organization & Energy Scope
2. Energy Review
3. Measurement & Data Acquisition
4. Significant Energy Uses (SEU)
5. Energy Performance Indicators (EnPI)
6. Energy Baselines (EnB)
7. Energy Planning
8. Operational Control
9. Measurement & Verification (M&V)
10. Compliance & Audit
11. CAPA & Improvement
12. Management Review
13. Reporting

این مرزبندی منطقی است، نه الزام به ۱۳ سرویس مستقل.

## داده و Evidence
سه لایه داده تعریف شود:
- Raw: داده دریافتی، بدون overwrite خاموش.
- Validated: داده دارای ارزیابی کیفیت، واحد و زمان.
- Analytical: خروجی تبدیل، تجمیع و مدل‌سازی.

اصلاح داده با correction/version ثبت شود: مقدار قبلی و جدید، دلیل، actor و زمان. برای نتایج محاسباتی در صورت نیاز ذخیره شود: نسخه مدل/الگوریتم، snapshot یا hash ورودی، واحدها، بازه، پارامترها، policy پذیرش، زمان اجرا و تأییدکننده.

زنجیره شواهد:
```
Source -> Ingestion -> Quality -> Validated Measurement
 -> EnPI/EnB -> Performance Result -> Approval -> Report/Audit
```

Multi-tenancy: tenant/site scope باید در داده و query اعمال شود. tenant ارسالی کلاینت به‌تنهایی معتبر نیست؛ از هویت و عضویت مجاز استخراج شود. PostgreSQL RLS لایه دفاعی تکمیلی است. تست منفی cross-tenant الزامی است.

## تحلیل EnPI/EnB
قابلیت‌ها: روند و شدت مصرف، رگرسیون OLS در شرایط مناسب، بررسی هم‌خطی و باقیمانده، R²/adjusted R²، CV(RMSE)، NMBE، نرمال‌سازی، رویداد غیرروتین، CUSUM و عدم قطعیت در صورت نیاز.

R² به‌تنهایی معیار پذیرش نیست. آستانه‌ها policy نسخه‌دار پروژه/روش باشند؛ بدون منبع صریح آن‌ها را الزام ISO معرفی نکن. داده ناکافی باید «غیرقابل ارزیابی» شود. داده پرت/مفقود بی‌صدا حذف نشود. واحد، تقویم، مرز اندازه‌گیری و تغییر فرمول کنترل و نسخه‌بندی شوند.

## استانداردها
Registry نسخه‌دار برای استاندارد، بند، الزام، شواهد، مالک و وضعیت پیاده شود. دامنه احتمالی: ISO 50001:2018/Amd 1:2024، ISO 50004، 50005، 50006، 50015، 50047 و در صورت نیاز 50002/50009. نسخه جاری و دامنه هر استاندارد قبل از پیاده‌سازی از منبع معتبر بررسی شود. متن کامل استاندارد را بازنشر نکن. وضعیت‌هایی مانند «شواهد ثبت‌شده»، «در بررسی»، «دارای شکاف» و «تأیید داخلی» به‌کار برود؛ ادعای گواهی یا انطباق قطعی بدون ممیزی ممنوع است.

## Workflow، اسناد و Audit
چرخه نمونه: Draft -> Submitted -> In Review -> Approved -> Effective -> Superseded/Obsolete. انتقال وضعیت مبتنی بر نقش و قواعد دامنه باشد. تأییدکننده مستقل از ایجادکننده باشد، هرجا سیاست اقتضا می‌کند. بازگشت برای اصلاح دلیل داشته باشد. سند دارای نسخه، مالک، طبقه‌بندی و تاریخ اعتبار باشد. سوابق ممیزی حذف نشوند؛ اصلاح با رکورد جبرانی انجام شود.

## امنیت
RBAC + ABAC، حداقل دسترسی، کنترل سمت سرور برای هر use case/resource، جداسازی tenant، password hashing امن، session lifecycle، rate limiting، secrets خارج از مخزن و log بدون token/password. رویدادهای ورود، تغییر مجوز، export، approval و عملیات حساس audit شوند. backup رمزگذاری و restore آزمون شود.

## Offline / Hybrid / Sync
در صورت نیاز عملیاتی: Web Portal، PWA/Android، Backend مرکزی و Edge Gateway. اتصال Excel/CSV/OPC UA/Modbus پشت connector interface باشد. Sync دارای idempotency key، retry/backoff، version، conflict handling و وضعیت pending/synced/conflict باشد. last-write-wins عمومی ممنوع؛ تعارض بر اساس نوع داده و مالکیت حل شود. قبل از اتصال صنعتی، tag mapping، واحد، timezone، کیفیت، امنیت شبکه و مالک داده مشخص شود.

## API و Integration
REST نسخه‌دار و OpenAPI؛ pagination/filtering/sorting استاندارد؛ idempotency برای import؛ validation سطح سطر؛ ثبت منشأ و زمان دریافت؛ timeout/retry برای اتصال ناپایدار. UI به دیتابیس یا سامانه صنعتی مستقیم وصل نشود.

## تست و CI
Frontend: unit/component، repository/storage integration، Playwright، RTL، فارسی، تاریخ، واحد و offline.
Backend: Pytest، API integration، migration، authorization و tenant isolation.
محاسبات: داده مصنوعی با ضرایب معلوم، داده مرجع متخصص، مرز و گردکردن، نسخه فرمول، بازتولید از snapshot و داده ناکافی.
دروازه CI: lint/type-check، unit، integration، build، migration validation، security و E2E smoke. تست اجرا نشده را موفق اعلام نکن و assertion را برای سبزشدن CI تضعیف نکن.

## استقرار و عملیات
Docker، PostgreSQL، on-premise/air-gapped، health/readiness، structured logging، correlation ID، metrics، backup/retention/restore test و migration کنترل‌شده. TimescaleDB، broker یا microservices فقط با ADR و نیاز اندازه‌گیری‌شده.

## نقشه مهاجرت
- **P0 Baseline:** تعیین شاخه و هویت محصول، inventory قابلیت/route/API/storage/workflow، اجرای تست و build، ثبت تعارض اسناد، ADR و نقشه ریسک.
- **P1 Foundation:** قرارداد خطا/API/log/config، مرز ماژول‌ها، repository/service و domain/application contracts.
- **P2 Identity & Organization:** سازمان، سایت، عضویت، RBAC/ABAC، tenant isolation و audit.
- **P3 Energy Data:** ingestion، measurement، quality، calibration و لایه‌های داده.
- **P4 EnPI/EnB:** فرمول، واحد، baseline، policy، نسخه‌بندی و approval.
- **P5 Operations:** SEU، هدف، اقدام، کنترل عملیاتی، CAPA و workflow.
- **P6 Compliance:** standards registry، document control، audit، management review و evidence pack.
- **P7 Industrial/AI:** edge، OPC UA/Modbus، sync و هوشمندسازی در صورت توجیه.

## قواعد تغییر مخزن
1. شاخه و commit پایه را ثبت کن.
2. فایل‌ها و تست‌های مرتبط را بخوان.
3. دامنه و رفتار مورد انتظار را مشخص کن.
4. تغییر کوچک و مستقل ایجاد کن.
5. تست مرتبط، build و migration را اجرا کن.
6. backward compatibility و مسیر بازگشت را بررسی کن.
7. docs/changelog را به‌روز کن.
8. diff را برای حذف ناخواسته، secrets و تغییر خارج از دامنه بررسی کن.
9. نتیجه تست را دقیق گزارش کن.
10. commit/PR و rollback plan ارائه کن.

ممنوع: بازنویسی کامل بدون baseline و مجوز؛ تغییر schema بدون migration؛ حذف داده/قابلیت بدون تأیید؛ dependency سنگین بدون ADR؛ منطق دامنه در UI؛ localStorage به‌عنوان دیتابیس سازمانی؛ ادعای امنیت/انطباق/صحت بدون آزمون؛ commit مستقیم به release بدون درخواست.

## معیار پذیرش
- قابلیت و داده قبلی حفظ شده باشد.
- build وب و Android (اگر فعال است) موفق باشد.
- تست مرجع انرژی/مالی موفق باشد.
- migration و recovery مستند باشد.
- UI مستقیم به storage داخلی وصل نباشد.
- API کنترل دسترسی سمت سرور داشته باشد و tenant isolation آزمون شود.
- داده خام و correctionها قابل ردیابی باشند.
- EnPI/EnB نسخه مدل و ورودی مشخص داشته باشند.
- offline و backup/restore آزمون شده باشند.
- گزارش‌ها به شواهد متصل باشند و docs با کد واقعی هم‌خوان باشند.

## قالب ADR
```
# ADR-NNN: عنوان
Status: Proposed | Accepted | Superseded
Date:
Context:
Decision:
Alternatives:
Consequences:
Security / Data impact:
Migration:
Validation:
```

## دستور آغاز
ابتدا شاخه و commit را مشخص کن؛ تعارض اسناد را گزارش بده؛ baseline تست/build را ثبت کن؛ فقط P0 را تکمیل کن. درباره هویت محصول، فعال‌سازی Backend، tenancy و Sync به‌جای مالک محصول تصمیم نگیر.
