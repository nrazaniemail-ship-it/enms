# ارزیابی معماری و الگوی تطبیق نجات (Taalisoftware) با نمو (ENMS)

## 1. دامنه و روش بررسی
مخزن مرجع: `nrazaniemail-ship-it/taalisoftware`، شاخه `main`؛ در زمان بررسی شامل 503 مسیر فایل و پوشه بود. بررسی بر پایه درخت کامل مخزن، README، قرارداد معماری، کاتالوگ محصول و گردش‌کار، App/Router، پوسته، Context و ماتریس دسترسی، صفحات پروژه و گام، سرویس‌های ماژولار، اجزای طراحی، API و ماژول‌های احراز هویت/مجوز/چندمستاجری انجام شد.

این سند استخراج الگوها و طرح انتقال به ENMS است؛ به معنی انتقال مکانیکی کد یا تأیید تمام رفتارهای مخزن مرجع نیست. مخزن Taalisoftware در وضعیت فعلی Frontend، احراز هویت را صریحاً bypass کرده و Portal chooser را جایگزین ورود کرده است؛ در حالی که Backend آن مسیرهای native authentication و authorization را دارد. بنابراین رفتار bypass فرانت‌اند الگوی قابل اقتباس نیست.

## 2. یافته‌های معماری مخزن مرجع

### 2.1 معماری کلان و لایه‌ها
- **Application composition:** bootstrap، Router، Refine، providerها، layoutها و route guards در سطح برنامه.
- **Presentation:** صفحات حوزه‌ای، کامپوننت‌های مرکب، shell، منوها، breadcrumb و responsive layout.
- **Feature modules:** سازمان‌ها، پروژه‌ها، دایرکتوری، اظهارنامه/اسناد، ارزیابی، هویت و مجوز؛ هر ماژول سرویس و API عمومی دارد.
- **Client services:** لایه transport واحد؛ صفحات مستقیماً fetch نمی‌کنند. APIها از سرویس حوزه‌ای عبور می‌کنند.
- **Backend modules:** ماژولار و در قالب Modular Monolith؛ کنترلر، سرویس، منطق دامنه، اعتبارسنجی، persistence و تست.
- **Cross-cutting:** Identity، Permissions، Tenant Context، Audit، Mail، Health و Configuration.
- **Quality boundaries:** تست معماری برای جلوگیری از وابستگی UI به storage/transport یا عبور از مرز ماژول‌ها.

### 2.2 پوسته و ناوبری
- Shell سازمانی با Sider/Header/Content/Footer، نشان برند، منوی نقش‌محور، breadcrumb، صفحه‌عنوان و عملیات، انتخاب فضای کاری و منوی کاربر.
- منوها بر اساس نقش و فضای کاری فیلتر می‌شوند؛ این فقط کنترل تجربه کاربری است و مجوز واقعی در Backend بررسی می‌شود.
- مسیرهای مجزا برای محیط مرکز و پرتال سازمان؛ هر کدام layout و context خود را دارند.
- حالت responsive برای منوی افقی/کناری/پایین و موبایل، جمع‌شدن Sider و skip-link برای دسترسی‌پذیری.

### 2.3 الگوهای صفحه و تعامل
- صفحات فهرست از جدول‌های سازمانی با فیلتر/مرتب‌سازی/صفحه‌بندی/عملیات و وضعیت بارگذاری/خالی/خطا.
- صفحه جزئیات پرونده، نمای تجمیعی مشخصات، تیم، اسناد، وضعیت، پیشرفت، گزارش‌ها و اقدامات را ارائه می‌کند.
- صفحه گام، یک فعالیت مشخص را با شرح، پیش‌نیاز، وضعیت، شواهد، تاریخچه، مسئول و عملیات همان گام نمایش می‌دهد.
- تغییرات حساس دارای تأیید، کنترل dirty-state و پیام نتیجه‌اند؛ شواهد اشتباه حذف فیزیکی نمی‌شوند و باطل‌سازی مستدل می‌شوند.
- گزارش‌ها و خروجی‌ها به‌صورت ماژول مستقل تولید می‌شوند.
- اجزای مشترک قابل اقتباس: PageHeading، DataState، ErrorBoundary، CardKit، status tags، راهنمای کار، چارت، جدول ماتریس دسترسی و فرم ورود تم‌دار.
- الگوی بصری Ant Design با design tokens متمرکز، RTL فارسی، فونت فارسی، تاریخ نمایشی شمسی، ارقام فارسی در UI و داده canonical مستقل از locale.

### 2.4 الگوی فرایند
چرخه مرجع در سطح کلان:
1. ایجاد و نگهداری سازمان و کاربران/نقش‌ها.
2. تعریف دوره/چرخه.
3. ایجاد پروژه و تعیین مدل/نسخه و اعضای تیم.
4. تدوین و ارسال اظهارنامه/مستندات از پرتال سازمان.
5. بررسی و پذیرش/عودت اسناد همراه با دلیل.
6. تشکیل پرونده و اجرای گام‌های ارزیابی.
7. ثبت یافته‌های مستقل، تجمیع تیمی و اجماع.
8. بررسی/تأیید نهایی و ثبت نتیجه.
9. گزارش، خروجی، بایگانی و نگهداری سابقه.

جزئیات و وضعیت‌ها در ENMS باید بر مبنای الزامات استاندارد هدف و روش ارزیابی انرژی تعریف شوند؛ مراحل داوری و امتیازدهی EFQM عیناً منتقل نمی‌شوند.

## 3. تطبیق فرایند برای نمو

### 3.1 مدل مفهومی مقصد
- **Organization / Tenant:** شرکت یا بهره‌بردار زنجیره فولاد.
- **Site:** کارخانه/سایت، با مرز سازمانی و عملیاتی مشخص.
- **Asset / Process:** واحد، خط، تجهیز و فرایند (گندله‌سازی، احیا مستقیم، کوره قوس، LF، ریخته‌گری، نورد، اکسیژن، بخار، هوای فشرده و ...).
- **Energy Management Project:** پروژه با استاندارد هدف، ویرایش، هدف (پیاده‌سازی/آمادگی گواهی)، دامنه، دوره و نسخه مسیر اجرایی.
- **Assessment Case / Review:** پرونده ارزیابی مستقل از پروژه پیاده‌سازی؛ شامل دامنه، معیارها، تیم و برنامه.
- **Assessment Run:** اجرای نسخه‌دار ارزیابی، شواهد، یافته‌ها، عدم انطباق/فرصت بهبود، بازبینی و تأیید.
- **Evidence:** سند/رکورد/لینک/اندازه‌گیری/داده سامانه با منشأ، زمان، مالک، نسخه و زنجیره ممیزی.

### 3.2 گردش‌کار پیشنهادی انتها به انتها
1. **ثبت سازمان و سایت:** ساختار حقوقی، سایت‌ها، واحدها، خطوط و نقش‌های سازمانی.
2. **تعیین دامنه پروژه:** انتخاب استاندارد و edition، هدف، سایت‌ها/واحدها، مرزها، بازه زمانی و مسئول انرژی.
3. **ارزیابی اولیه و تحلیل شکاف:** سنجش وضعیت موجود در برابر بندها/الزامات استاندارد و ثبت شواهد و شکاف‌ها.
4. **برنامه‌ریزی و استقرار سیستم مدیریت انرژی:** زمینه سازمان، رهبری، سیاست، مسئولیت‌ها، اهداف، منابع، شایستگی، ارتباطات و کنترل اطلاعات مدون.
5. **بازنگری انرژی:** حامل‌ها، مصارف، الگوهای مصرف، مصارف عمده انرژی (SEU)، عوامل مؤثر و فرصت‌های بهبود؛ تفکیک سایت/فرایند/مرز.
6. **EnPI و EnB:** تعریف شاخص‌ها، متغیرهای مؤثر، مدل/خط مبنا، دوره مرجع، تعدیل و قواعد اعتبارسنجی طبق بسته ISO 50006.
7. **برنامه اقدام و اجرا:** مالک اقدام، مبنا، صرفه‌جویی مورد انتظار، هزینه، ریسک، موعد، وضعیت و شواهد اجرا.
8. **کنترل عملیاتی و طراحی/خرید:** معیارهای بهره‌برداری، نگهداری، طراحی و خرید خدمات/تجهیزات انرژی‌بر.
9. **پایش و اندازه‌گیری:** برنامه اندازه‌گیری، کیفیت داده، کالیبراسیون، کنترل ناهنجاری، محاسبه EnPI و مقایسه با EnB.
10. **ممیزی داخلی و ارزیابی انطباق:** برنامه، دامنه، معیار، استقلال ممیز، شواهد، یافته‌ها و عدم انطباق‌ها.
11. **بازنگری مدیریت:** ورودی‌ها، تصمیم‌ها، منابع، تغییرات و خروجی‌های قابل پیگیری.
12. **اقدام اصلاحی و بهبود مستمر:** علت‌یابی، اقدام، اثربخشی و بستن یافته با تأیید مجاز.
13. **جمع‌بندی/بایگانی:** گزارش وضعیت انطباق، عملکرد انرژی، پیشرفت، بسته شواهد و snapshot قابل ممیزی.

### 3.3 مسیر اختصاصی ISO 50001 و ISO 50006
- ISO 50001 پروژه/سیستم مدیریت و چرخه PDCA را هدایت می‌کند.
- ISO 50006 ابزار تخصصی تعیین/استفاده EnPI و EnB و ارزیابی عملکرد انرژی است؛ بسته 50006 باید به فعالیت‌های بازنگری انرژی، پایش و اثبات بهبود در پروژه 50001 پیوند بخورد.
- هر استاندارد راهنما یا روش‌شناختی باید نقش پشتیبان خود را مشخص کند و به‌اشتباه «قابل گواهی» معرفی نشود.
- بندهای استاندارد در UI فقط به‌عنوان ارجاع نسخه‌دار نمایش داده می‌شوند؛ متن دارای حق نشر بازتولید نمی‌شود.
- نسخه مسیر اجرایی هنگام ایجاد پروژه snapshot می‌شود؛ تغییر قالب روی پرونده جاری اثر ندارد.

### 3.4 تفاوت‌های غیرقابل حذف با EFQM
- امتیازدهی EFQM و سطح جایزه به ENMS منتقل نمی‌شود.
- خروجی انرژی بر شواهد انطباق، وضعیت الزامات، کیفیت داده، عملکرد EnPI در برابر EnB، یافته‌ها و بهبود اثبات‌شده استوار است.
- ممیزی/ارزیابی باید استقلال، معیار، دامنه و شواهد قابل ردیابی داشته باشد.
- وضعیت «سامانه داده‌ای را دیده» پیشنهاد تکمیل است؛ بستن الزام یا پذیرش شاهد نیازمند تأیید شخص مجاز است.
- هر اقدام، تغییر وضعیت، پذیرش/ابطال شاهد و تأیید باید actor/time/reason داشته باشد.

## 4. نگاشت نقش‌ها و مجوزها

| نقش مرجع Taalisoftware | نقش/مفهوم متناظر نمو | محدوده پیشنهادی |
|---|---|---|
| Primary Owner / nejat_admin | مالک پلتفرم / مدیر سامانه انرژی | سراسری؛ پیکربندی و مدیریت هویت |
| center_head | مدیر راهبری انرژی | سازمان/مجموعه یا مرکز ارزیابی |
| nejat_expert | مدیر انرژی سازمان / کارشناس سیستم | سایت/سازمان |
| lead_assessor | سرممیز / سرارزیاب انرژی | پرونده ارزیابی مشخص |
| assessor | ممیز انرژی | پرونده و حوزه تخصیص‌یافته |
| excellence_officer | نماینده مدیریت انرژی | سازمان/سایت |
| staff | کارشناس عملیاتی | دامنه و مجوزهای محدود |
| operator | اپراتور/متصدی داده انرژی | واحد/تجهیز و ثبت داده |
| auditor | ممیز مستقل | فقط خواندن شواهد و ثبت یافته در پرونده تخصیص‌یافته |
| executive | مدیر ارشد | مشاهده داشبورد و گزارش‌های مجاز |

نقش‌ها به‌تنهایی کافی نیستند؛ مجوز مؤثر از ترکیب Role + Tenant + Site/Boundary + Project/Assessment Assignment + Permission محاسبه می‌شود. نقش UI یا ادعای نقش در JWT/فرانت‌اند مرجع نهایی نیست.

## 5. احراز هویت و امنیت: آنچه اقتباس می‌شود

### 5.1 یافته مرجع
Backend مخزن Taalisoftware دارای Native Authentication با Argon2id، نشست opaque تصادفی، MFA/TOTP، محدودسازی تلاش ورود، بازیابی رمز، تغییر اجباری رمز اولیه، ابطال نشست و کنترل مجوز سمت سرور است. AccessTokenGuard هم نشست native و هم JWT/OIDC را می‌شناسد. PermissionsGuard مجوز را از عضویت و تخصیص نقش سراسری از DB می‌خواند. TenantGuard عضویت فعال در سازمان را قبل از ایجاد TenantContext کنترل می‌کند.

اما Frontend شاخه main فعلی Taalisoftware، AuthProvider محلی و بدون احراز هویت واقعی دارد و انتخاب پرتال را در sessionStorage ذخیره می‌کند. این قسمت برای سامانه عملیاتی الگو نیست؛ تنها layout/portal separation آن قابل استفاده است.

### 5.2 وضعیت ENMS
ENMS از قبل دارای Backend native auth در FastAPI است:
- رمز Argon2id.
- نشست تصادفی opaque؛ فقط hash نشست در DB.
- Cookie HttpOnly و CSRF double-submit/hashed CSRF.
- کنترل نشست و عضویت و نقش در هر درخواست.
- قفل/محدودسازی تلاش ورود و ثبت SecurityEvent.
- ابطال نشست در logout و تغییر رمز.
- مدل Membership و tenant binding و PostgreSQL RLS.
- نقش‌های فعلی: admin، energy_manager، plant_engineer، operator، auditor، executive.

با توجه به وجود این زیرساخت، انتقال کد NestJS یا ایجاد سامانه هویت موازی ممنوع است. مسیر درست: بازگرداندن اتصال واقعی Frontend به `/v1/auth`، پیاده‌سازی Login/Logout/Me/CSRF با Refine AuthProvider، محافظت routeها، بارگذاری مجوزها از API و حذف Demo Identity فقط پس از آزمون end-to-end. سپس در فاز مستقل MFA، دعوت امن، بازیابی رمز، مدیریت نشست و scopeهای سایت/پروژه ارزیابی می‌شوند.

### 5.3 الزامات امنیتی انتقال
- API مرجع نهایی authentication/authorization و tenant scope باقی می‌ماند.
- عدم نگهداری رمز یا bearer/session خام در LocalStorage/sessionStorage.
- Cookie HttpOnly + Secure در Production، SameSite مناسب، CSRF روی درخواست‌های تغییردهنده.
- پاسخ یکسان برای credential نامعتبر و حساب ناموجود.
- Argon2id، انقضای نشست، revoke، rate limit پایدار و audit.
- نقش‌ها و scope از DB؛ تغییر نقش/غیرفعال‌سازی باید نشست‌ها را invalidate کند.
- جداسازی Tenant و Site/Project scope با RLS/guardهای سمت سرور.
- حالت Demo فقط با داده ساختگی و برچسب واضح؛ هرگز با مجوز admin روی داده واقعی.

## 6. معماری مقصد ENMS بر اساس الگوی مرجع
- **App:** providers، Refine، router، auth provider، route guards و layouts.
- **Design System:** AntD tokens، RTL، فارسی، status semantics، responsive shell، page heading، data states، cards و grids.
- **Modules:** identity، organizations، sites، assets/processes، standards، projects، energy-review، enpi، baselines، action-plans، evidence، assessments، audits، findings، reports، notifications و settings.
- **Services:** تمام transport از سرویس ماژول عبور کند؛ صفحه‌ها fetch مستقیم نداشته باشند.
- **Backend:** FastAPI Modular Monolith؛ router → application/service → domain rules → repository/SQLAlchemy → PostgreSQL.
- **Cross-cutting:** auth, permission, tenant/site scope, audit, file storage, notifications, import/export, observability.
- **Shared contracts:** قراردادهای API و schemaهای versioned؛ DTO با domain model یکی فرض نشود.

## 7. نگاشت صفحه‌ها و تجربه کاربری

| الگوی صفحه مرجع | صفحه/ماژول نمو |
|---|---|
| Dashboard | داشبورد انرژی: مصرف، هزینه، EnPI، روند، SEU، هشدار و اقدامات |
| Organizations / Organization Detail | سازمان‌ها، سایت‌ها و مشخصات کارخانه |
| Directory / Person Profile | کاربران، عضویت، نقش و دامنه دسترسی |
| Projects / Cycles | پروژه‌های مدیریت انرژی و دوره‌های ارزیابی |
| Project Detail | پرونده پروژه: استاندارد/نسخه، دامنه، پیشرفت، تیم، شواهد، یافته‌ها |
| Project Step | گام اجرایی استاندارد با پیش‌نیاز، شاهد، مالک، تاریخچه و عملیات |
| Submissions | مخزن شواهد و اسناد، دریافت/بازبینی/پذیرش/عودت |
| Assessment / Evaluation | ارزیابی شکاف، ممیزی داخلی، ممیزی مستقل و گزارش یافته‌ها |
| Rules | کاتالوگ الزامات، معیارها و قواعد ارزیابی نسخه‌دار |
| Reports / Completed | گزارش انطباق، عملکرد، ممیزی و بایگانی بسته شواهد |
| Settings / Access Matrix | سیاست سازمان، نقش‌ها، scope، عضویت، تنظیمات انرژی و امنیت |

## 8. اجزای UI که باید الگو شوند
1. Shell و layoutهای portal-aware با منوی مبتنی بر مجوز.
2. PageHeading و breadcrumb استاندارد.
3. DataState با loading/empty/error/forbidden/offline.
4. ErrorBoundary در مرز ماژول/صفحه.
5. CardKit برای کارت‌های محتوا و عملیات.
6. جداول ProTable با pagination/filter/sort/export و responsive strategy.
7. فرم‌های ModalForm با dirty-state، validation، save/cancel و جلوگیری از submit تکراری.
8. StepCards و صفحه گام برای مسیرهای اجرایی استاندارد.
9. Evidence components با append-only/void-with-reason.
10. status tags و نمودارها با tokenهای semantic.
11. task guide و اعلان/کارهای منتظر اقدام.
12. login page با هویت بصری نمو، اما به اتصال auth واقعی.
13. RTL، keyboard navigation، skip link، focus state و WCAG 2.2 AA.

اجزای مرجع باید از نظر مجوز، license، dependency، نسخه و سازگاری با React/Vite/TypeScript ENMS بازبینی شوند. ابتدا الگو و رفتار بازسازی می‌شود؛ کپی‌کردن فایل‌های حجیم و وابسته به EFQM ممنوع است.

## 9. برنامه اجرای مرحله‌ای

### مرحله A — پایه تجربه کاربری و امنیت
- تکمیل PR بسته‌های ISO/لوگو.
- طراحی shell، layout، breadcrumb، page heading، data states و navigation بر اساس role/scope.
- اتصال واقعی AuthProvider و Login/Logout/Me/CSRF به backend فعلی.
- آزمون auth و route guards؛ حذف demo identity از مسیر عملیاتی.

### مرحله B — هویت سازمانی و ساختار صنعتی
- سازمان، سایت، واحد، فرایند، تجهیز و سلسله‌مراتب.
- عضویت و Role/Permission/Scope matrix.
- پروفایل کاربران، دعوت و مدیریت نشست‌ها.

### مرحله C — موتور پروژه و مسیر استاندارد
- چرخه/دوره، پروژه، standard edition، goal، scope و snapshot مسیر.
- workflow engine سبک و نسخه‌دار با state transitionهای مجاز.
- step cards، شواهد، مسئول، موعد، پیش‌نیاز و تاریخچه.

### مرحله D — چرخه انرژی و ارزیابی
- بازنگری انرژی، SEU، EnPI، EnB و متغیرهای مؤثر.
- برنامه اقدام و کنترل عملیاتی.
- پایش/اندازه‌گیری، ممیزی، یافته و اقدام اصلاحی.
- گزارش و audit pack قابل راستی‌آزمایی.

### مرحله E — بلوغ سازمانی و یکپارچگی
- task inbox/notifications، approval delegation، گزارش‌های مدیریتی.
- اتصال به داده‌های کنتور، ERP/MES/SCADA و import pipeline.
- آزمون‌های E2E، security، accessibility، performance و backup/restore.

## 10. معیار پذیرش برای هر مرحله
- TypeScript و Build سبز.
- تست واحد و یکپارچه Backend و Frontend سبز.
- تست معماری مرز ماژول و عدم fetch مستقیم از UI.
- آزمون role/permission/tenant/site isolation با سناریوی منفی.
- آزمون گردش‌کار از ایجاد تا بستن/بازگشایی و audit trail.
- بررسی RTL و responsive روی مسیرهای بحرانی.
- عدم regression در قابلیت‌های انرژی موجود: قبض، داده، EnPI، baseline، monitoring و value.
- عدم تغییر ناخواسته داده/فرمول/نسخه مسیر پروژه‌های جاری.

## 11. مواردی که عمداً کپی نمی‌شوند
- امتیازدهی و سطح‌بندی EFQM.
- مفاهیم اظهارنامه تعالی، باشگاه تعالی و کمیته جایزه.
- وضعیت‌های اختصاصی ارزیابی تعالی که معادل فرایندی در مدیریت انرژی ندارند.
- Frontend AuthProvider bypass فعلی Taalisoftware.
- NestJS/Drizzle/Firebase/OIDC به‌عنوان پیاده‌سازی؛ ENMS معماری FastAPI/SQLAlchemy و نشست Cookie/CSRF خود را حفظ می‌کند.
- هرگونه متن کامل استاندارد ISO دارای حق نشر.

## 12. منابع بررسی
- مخزن مرجع: https://github.com/nrazaniemail-ship-it/taalisoftware/tree/main
- قرارداد مهندسی: `SKILL.md`
- معماری: `docs/architecture/SYSTEM_ARCHITECTURE.md`, `FRONTEND_ARCHITECTURE.md`, `IDENTITY_AND_DIRECTORY_DESIGN.md`
- محصول: `docs/product/PRODUCT_CHARTER.md`, `WORKFLOW_CATALOG.md`, `BUSINESS_RULES.md`
- نمونه‌های پیاده‌سازی: `apps/frontend/src/App.tsx`, `components/layout/AppLayout.tsx`, `pages/Projects.tsx`, `ProjectDetail.tsx`, `ProjectStep.tsx`, `components/layout/CenterContext.tsx`, `lib/accessMatrix.ts`
- امنیت: `apps/api/src/modules/identity/*`, `organizations/tenant.guard.ts`, `identity/permissions.guard.ts`
