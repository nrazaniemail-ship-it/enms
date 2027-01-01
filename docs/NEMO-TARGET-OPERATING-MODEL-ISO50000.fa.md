# مدل عملیاتی و معماری هدف نمو بر مبنای خانواده ISO 50000
## نسخه طراحی تفصیلی برای تطبیق کامل الگوی Taalisoftware

> وضعیت: سند مبنای طراحی و اجرای مرحله‌ای؛ این سند به‌تنهایی به معنی تکمیل همه صفحات و قابلیت‌های نرم‌افزار نیست.

## 1. اصل محصول و مرزبندی دامنه

نمو یک پلتفرم چندسازمانی و چندسایتی برای مدیریت چرخه عمر استانداردهای مدیریت انرژی، ممیزی انرژی، ارزیابی انطباق، عملکرد انرژی و بهبود مستمر است. واحد مرکزی تجربه کاربری «پرونده/برنامه استاندارد» است؛ نه صرفاً فرم ثبت اطلاعات و نه صرفاً داشبورد مصرف.

هر پرونده می‌تواند شامل این اجزا باشد:
- یک استاندارد محوری با نسخه/ویرایش مشخص؛
- استانداردهای پشتیبان و رابطه دقیق آن‌ها با استاندارد محوری؛
- سازمان، سایت، مرزها، فرایندها، تجهیزات و حامل‌های انرژی مشمول؛
- مسیر اجرایی نسخه‌دار، فعالیت‌ها، مسئولان، مهلت‌ها و وابستگی‌ها؛
- شواهد و داده‌های عملیاتی؛
- بازبینی، یافته‌ها، عدم انطباق‌ها، اقدام اصلاحی و تأییدها؛
- گزارش نهایی و snapshot ممیزی‌پذیر.

سه نوع کار به‌صورت صریح از هم جدا می‌شوند:
1. **پیاده‌سازی استاندارد (Implementation):** استقرار الزامات در سازمان/سایت.
2. **ممیزی یا ارزیابی (Audit/Assessment):** ارزیابی مستقل یا داخلی با معیار، دامنه و شواهد مشخص.
3. **خدمات ارزیابی/گواهی (Certification service):** مدیریت فرایند و الزامات نهاد ارائه‌دهنده ممیزی/گواهی؛ نرم‌افزار گواهی صادر نمی‌کند و نمو/ISO را مرجع صدور گواهی معرفی نمی‌کند.

## 2. معماری تجربه محصول: اقتباس از Taalisoftware

### 2.1 لایه‌ها
| لایه | مسئولیت نمو | الگوی اقتباس |
|---|---|---|
| App composition | bootstrap، router، Refine، auth، query، theme | App composition و route boundary |
| Experience shell | portal، منو، breadcrumb، عنوان صفحه، context selector | AppLayout، CenterContext، CenterGate |
| Design system | tokens، RTL، status، form، table، card، empty/error/loading | اجزای مشترک و تم متمرکز |
| Feature modules | سازمان، سایت، پروژه، استاندارد، ممیزی، شواهد، EnPI | ماژول‌های feature مستقل |
| Client application services | transport، DTO، error mapping، cache invalidation | client service؛ بدون fetch در صفحه |
| API/application | endpoint، use case، workflow transition، validation | controller/service تفکیک‌شده |
| Domain | مدل استاندارد، قواعد، دامنه، وضعیت، محاسبه و تصمیم | business rules مستقل از UI |
| Persistence | repository، SQLAlchemy، PostgreSQL، migration، RLS | Modular Monolith |
| Cross-cutting | identity، permissions، tenant، audit، file، notification، integration | guard/context/audit |
| Quality engineering | unit، integration، E2E، architecture، security، accessibility | آزمون مرزهای ماژول |

### 2.2 اصول معماری اجباری
- Frontend از سرویس‌های حوزه‌ای استفاده می‌کند؛ هیچ صفحه‌ای مستقیماً transport یا storage را فراخوانی نمی‌کند.
- Refine برای data/auth/resource orchestration؛ React Router برای route؛ TanStack Query یک cache واحد.
- Backend فعلی FastAPI/SQLAlchemy حفظ می‌شود؛ مهاجرت به NestJS یا ایجاد هویت موازی انجام نمی‌شود.
- Domain model، API schema و UI view model یک نوع فرض نمی‌شوند.
- هر workflow و کاتالوگ استاندارد نسخه‌دار است؛ تغییر template روی پرونده موجود اثر خودکار ندارد.
- Tenant و scope در Backend enforce می‌شود؛ منوی UI صرفاً affordance است.
- رخدادهای حساس append-only audit دارند؛ حذف شاهد با void + reason جایگزین می‌شود.
- GitHub Pages فقط Demo بدون داده واقعی؛ backend عملیاتی با cookie امن و API مستقر اجرا می‌شود.

## 3. مدل دامنه و ارتباط موجودیت‌ها

### 3.1 سلسله‌مراتب سازمانی و صنعتی
`Tenant → Organization → Site → Area/Department → Process/ProductionLine → Asset/Equipment → Meter/MeasurementPoint`

نمونه زنجیره فولاد:
- مواد اولیه و آماده‌سازی؛ گندله‌سازی؛ احیا مستقیم؛ انتقال و آماده‌سازی آهن اسفنجی؛ فولادسازی و کوره قوس؛ LF؛ ریخته‌گری؛ نورد؛ اکسیژن؛ آب و خنک‌کاری؛ بخار؛ هوای فشرده؛ غبارگیر و تأسیسات عمومی.
- حامل‌ها: برق، گاز طبیعی، اکسیژن/گازهای صنعتی در صورت شمول مرز انرژی، سوخت مایع، بخار، هوای فشرده و انرژی بازیافتی؛ واحدها و تبدیل‌ها باید canonical و قابل ردیابی باشند.
- محصول/محرک تولید: تن محصول، تن فولاد مذاب، تن شمش، تن محصول نوردی، ساعات کار، بار/ترکیب تولید، کیفیت/گرید و شرایط فرایندی.

### 3.2 هسته پرونده
`StandardDefinition → StandardEdition → Requirement/GuidanceItem → WorkflowTemplateVersion`
`Program/Project → ScopeSnapshot → WorkflowInstance → WorkItem → Evidence → Review → Finding → CorrectiveAction → Approval → ReportSnapshot`

روابط:
- پروژه دارای یک استاندارد محوری و صفر تا چند استاندارد مرتبط است.
- رابطه استانداردها typed است: supports، measures، audits، certifies، references، complementary_to.
- هر Requirement به یک یا چند Activity و EvidenceType متصل می‌شود.
- Activity می‌تواند خودکارپذیر/پیشنهادی باشد اما پذیرش نهایی توسط شخص مجاز صورت می‌گیرد.
- هر پرونده دامنه، نسخه استاندارد، نسخه template، اعضا، نقش‌ها و معیار پذیرش را snapshot می‌کند.

## 4. مدل خانواده استانداردهای ISO 50000

کاتالوگ باید استاندارد را با این metadata نگه دارد: کد، عنوان، نسخه، تاریخ انتشار، وضعیت ISO (published/confirmed/withdrawn/under development)، نوع سند (requirements/guidance/audit/certification/M&V)، مخاطب، گواهی‌پذیری، نوع پرونده مناسب، روابط، منبع رسمی، تاریخ آخرین راستی‌آزمایی و هشدار تغییر نسخه.

### 4.1 طبقه‌بندی کاربردی در محصول

| استاندارد | نقش در نمو | نوع تجربه/پرونده | مخاطب اصلی | نکته محصول |
|---|---|---|---|---|
| ISO 50001 | الزامات سیستم مدیریت انرژی | پیاده‌سازی EnMS و آمادگی گواهی | سازمان/سایت | استاندارد محوری قابل گواهی |
| ISO 50002-1 | اصول و الزامات عمومی ممیزی انرژی | پروژه ممیزی انرژی | سازمان، ممیز انرژی | ممیزی مبتنی بر دامنه و برنامه |
| ISO 50002-2 | راهنمای ممیزی انرژی ساختمان | ممیزی ساختمان | تیم تأسیسات/ممیز | پروفایل ساختمان |
| ISO 50002-3 | راهنمای ممیزی انرژی فرایند | ممیزی فرایند صنعتی | ممیز صنعتی/مهندس فرایند | پروفایل فرایند و تراز انرژی |
| ISO 50003 | الزامات نهادهای ممیزی و گواهی EnMS | ارزیابی/آمادگی نهاد گواهی | نهاد گواهی و ممیز | نباید به‌عنوان چک‌لیست پیاده‌سازی کارخانه عرضه شود |
| ISO 50004 | راهنمای پیاده‌سازی، نگهداری و بهبود 50001 | راهنمای وابسته به پروژه 50001 | مدیر انرژی/مشاور | مرجع راهنما، نه استاندارد گواهی مستقل |
| ISO 50005 | پیاده‌سازی مرحله‌ای EnMS | برنامه بلوغ/استقرار مرحله‌ای | سازمان‌های در حال شروع | سطح‌بندی مرحله‌ای؛ مستقل از امتیاز EFQM |
| ISO 50006 | EnPI و EnB و ارزیابی عملکرد انرژی | کارگاه/پرونده مدل‌سازی عملکرد | تحلیلگر انرژی/مدیر انرژی | متصل به داده، baseline و پایش |
| ISO 50007 | ارزیابی و بهبود خدمات انرژی به کاربران | ارزیابی خدمت انرژی | ارائه‌دهنده/مصرف‌کننده خدمت | گردش‌کار خدمت‌محور |
| ISO 50008 | مدیریت داده انرژی ساختمان/تبادل داده | یکپارچگی داده و ساختمان | مدیر ساختمان/فناوری | وضعیت سند و اعتبار جاری باید پیش از فعال‌سازی تأیید شود |
| ISO 50009 | سیستم مدیریت انرژی مشترک چند سازمان | برنامه چندسازمانی | گروه شرکت‌ها/سایت‌ها | tenant/site relationship و قواعد مشترک |
| ISO/TS 50011 | ارزیابی مدیریت انرژی بر مبنای 50001 | ارزیابی سطح مدیریت انرژی | ارزیاب/سازمان | ماهیت Technical Specification در کاتالوگ مشخص باشد |
| ISO 50015 | اندازه‌گیری و راستی‌آزمایی عملکرد انرژی | M&V plan و verification | سازمان/ممیز/کارشناس M&V | مرزبندی، روش، عدم‌قطعیت و گزارش |
| ISO 50047 | تعیین صرفه‌جویی انرژی در سازمان‌ها | پرونده محاسبه صرفه‌جویی | مدیر انرژی/مالی/ممیز | baseline، تعدیل، دوره و روش محاسبه |

این جدول نقشه محصول است، نه ادعای فهرست جامع و قطعی تمام اسناد جاری خانواده. کاتالوگ رسمی باید به‌صورت دوره‌ای از ISO/TC 301 و ISO Store راستی‌آزمایی شود؛ اسناد withdrawn یا under development در پروژه عملیاتی قابل انتخاب به‌عنوان نسخه جاری نیستند مگر با هشدار و تصمیم ثبت‌شده.

### 4.2 قواعد انتخاب و ترکیب استاندارد
- پروژه 50001 می‌تواند 50004 و 50005 را به‌عنوان راهنمای پیاده‌سازی، 50006 و 50015 را برای عملکرد/M&V، و 50002 را برای ممیزی انرژی مرتبط کند.
- پروژه 50002 یک پروژه ممیزی مستقل است و خروجی آن می‌تواند به پروژه 50001 یا Action Plan لینک شود.
- 50003 مسیر سازمان/نهاد ارائه‌دهنده ممیزی و گواهی است؛ نقش‌ها، شایستگی ممیز، زمان ممیزی، بازبینی مستقل و تصمیم گواهی را مدیریت می‌کند، اما صدور گواهی توسط مرجع مجاز خارج از نمو انجام می‌شود.
- 50009 به ساختار چندسازمانی نیاز دارد؛ اشتراک روش و معیار نباید موجب نشت داده tenantها شود.
- 50006/50015/50047 به موتور داده و محاسبات متصل‌اند و نباید صرفاً مجموعه فرم متنی باشند.
- استانداردهای راهنما به الزام گواهی تبدیل نمی‌شوند؛ status و certifiable بودن از metadata رسمی و نسخه‌ای می‌آید.

## 5. گردش‌کارهای مستقل به‌جای یک گردش‌کار واحد

### 5.1 موتور گردش‌کار مشترک
هر workflow شامل definition/version، states، transitions، guards، required evidence، assignee rules، SLA/due date، approval policy، notification policy و audit events است. انتقال وضعیت فقط از commandهای مجاز Backend ممکن است.

### 5.2 Workflow پیاده‌سازی ISO 50001
1. ایجاد برنامه و تعیین هدف (پیاده‌سازی/آمادگی ممیزی/نگهداری).
2. تعیین سازمان، سایت، مرز، دامنه، حامل‌ها و استثناهای مستدل.
3. تحلیل زمینه، ذی‌نفعان، تعهدات و ریسک/فرصت.
4. رهبری، سیاست، مسئولیت، منابع و شایستگی.
5. برنامه‌ریزی انرژی، بازنگری انرژی، SEU، عوامل مؤثر و فرصت‌ها.
6. EnPI/EnB، اهداف، مقاصد و برنامه اقدام.
7. پشتیبانی، آگاهی، ارتباطات و کنترل اطلاعات مدون.
8. کنترل عملیاتی، طراحی و خرید.
9. پایش، اندازه‌گیری، تحلیل و ارزیابی عملکرد.
10. ممیزی داخلی، عدم انطباق، اقدام اصلاحی.
11. بازنگری مدیریت.
12. آمادگی ممیزی بیرونی و نگهداری/بهبود مستمر.

### 5.3 Workflow ممیزی انرژی ISO 50002
1. توافق هدف، نوع ممیزی، معیار، دامنه و سطح جزئیات.
2. جمع‌آوری اطلاعات اولیه و برنامه ممیزی.
3. جلسه آغازین، بازدید سایت و برداشت داده.
4. تحلیل مصرف و تراز انرژی، شناسایی فرصت‌ها.
5. تحلیل فنی/اقتصادی، هزینه، صرفه‌جویی، عدم‌قطعیت و ریسک.
6. اعتبارسنجی با سازمان، گزارش و ارائه.
7. ثبت اقدامات پیشنهادی و پیگیری اجرا.
برای 50002-3 پروفایل فرایند صنعتی؛ برای 50002-2 پروفایل ساختمان فعال می‌شود.

### 5.4 Workflow ISO 50006
1. تعریف هدف ارزیابی و مرز عملکرد.
2. تعیین شاخص‌های EnPI خام/نرمال‌شده و واحدها.
3. تعیین متغیرهای مرتبط و داده‌های استاتیک/دینامیک.
4. انتخاب دوره مرجع و تدوین EnB.
5. تحلیل داده، کیفیت، مدل رگرسیون/روش مناسب و اعتبارسنجی.
6. قواعد تعدیل روتین و غیرروتین و ثبت تغییرات.
7. پایش دوره‌ای، محاسبه تغییر عملکرد و گزارش بهبود.
8. بازبینی مدل و نسخه‌گذاری؛ هیچ بازنویسی baseline بدون audit و reason مجاز نیست.

### 5.5 Workflow ISO 50003 برای نهاد گواهی
1. ثبت نهاد، دامنه اعتباربخشی و خدمات.
2. تعیین صلاحیت/شایستگی و حوزه فنی ممیزان.
3. درخواست مشتری و بازنگری قرارداد/دامنه.
4. تعیین زمان ممیزی بر اساس قواعد قابل اعمال.
5. تخصیص تیم و کنترل تعارض منافع.
6. برنامه و اجرای ممیزی مرحله 1/2، ثبت شواهد و یافته‌ها.
7. بازبینی مستقل پرونده و تصمیم توسط فرد/مرجع مجاز.
8. ثبت تصمیم، صدور/تعلیق/تمدید/ابطال توسط نهاد؛ نمو فقط workflow و شواهد را پشتیبانی می‌کند.
9. نظارت، شکایت، اعتراض و حفظ سوابق.

### 5.6 Workflow 50005 / 50004 / 50009
- 50005: ارزیابی وضعیت اولیه، انتخاب سطح/گام‌های متناسب، برنامه عبور مرحله‌ای، کنترل پیشرفت و حرکت به سطح بعد؛ سطح بلوغ با گواهی 50001 اشتباه نشود.
- 50004: راهنمای contextual داخل فعالیت‌های 50001؛ راهنما، مثال و توصیه بدون ایجاد الزام مستقل.
- 50009: تعیین سازمان‌های مشارکت‌کننده، سیاست/اهداف مشترک، مسئولیت مرکزی و محلی، تجمیع داده مجاز، قواعد سایت و ارزیابی مشترک.

### 5.7 Workflow 50015 و 50047
- M&V plan: هدف، مرز اندازه‌گیری، روش، داده، دوره، تعدیلات، عدم‌قطعیت، مسئول و طرح گزارش.
- Determination of savings: سناریوی baseline، شرایط گزارش‌دهی، تعدیلات، صرفه‌جویی انرژی، تبدیل واحد، عوامل عدم‌قطعیت و تأیید مستقل.
- نتیجه مالی صرفه‌جویی از نتیجه فیزیکی انرژی جدا نگه داشته می‌شود.

## 6. صفحات و تجربه کاربری هدف

### 6.1 فضاهای کاری
- **پرتال سازمان:** کارهای سازمان، پروژه‌ها، داده‌ها، شواهد، برنامه‌ها و داشبورد.
- **پرتال ارزیاب/ممیز:** پرونده‌های تخصیص‌یافته، برنامه ممیزی، شواهد، یافته‌ها و بازبینی.
- **مرکز راهبری نمو:** tenantها، کاتالوگ استاندارد، templateها، دسترسی، کیفیت و تنظیمات پلتفرم.
- **پرتال نهاد گواهی (در صورت فعال بودن ماژول 50003):** مشتریان، درخواست‌ها، تیم‌ها، زمان ممیزی و تصمیم‌های مستقل.

### 6.2 فهرست صفحات
| بخش | صفحات الزامی |
|---|---|
| ورود و حساب | Login، MFA، بازیابی رمز، تغییر رمز، نشست‌ها، پروفایل |
| خانه | Dashboard، task inbox، notifications، recent activity |
| سازمان | Organizations، Organization detail، memberships، sites |
| کارخانه | Site detail، area، process/line، asset، meter، energy boundary |
| استاندارد | Catalog، Standard detail/version، relationships، implementation templates |
| برنامه‌ها | Programs list، create wizard، program detail، team/assignment |
| مسیر اجرا | Phase overview، work item detail، requirement matrix، dependency view |
| شواهد | Evidence library، upload/review، provenance، versions، void history |
| ممیزی | Audit plan، audit execution، checklist، sampling، findings، audit report |
| انرژی | Energy review، energy balance، SEU register، opportunities |
| عملکرد | EnPI catalog، EnB models/versions، normalization، monitoring, M&V |
| اقدامات | Action plan، action detail، savings forecast/actual، verification |
| داده | Bills، meters، import jobs، data quality، validation exceptions، integration logs |
| گزارش | Compliance report، energy performance report، audit pack، savings report، exports |
| هویت و امنیت | Users، roles، permission matrix، scopes، sessions، audit log |
| راهبری | Template studio، workflow versions، standard updates، tenant management |

### 6.3 الگوی صفحه جزئیات برنامه
Header شامل نام، کد، وضعیت، استاندارد محوری و نسخه، سازمان/سایت، مدیر برنامه و عملیات مجاز.
تب‌ها: Overview، Scope، Workflow، Requirements، Team، Evidence، Audits/Reviews، Findings & Actions، Performance، Reports، Activity.
صفحه Overview: KPIهای پیشرفت واقعی، الزامات باز/پذیرفته/ردشده، فعالیت‌های معوق، شواهد نیازمند بازبینی، یافته‌های باز و شاخص‌های انرژی مرتبط.
هیچ درصد پیشرفتی از تعداد تیک ساده محاسبه نشود؛ وزن/معیار پیشرفت باید شفاف و قابل پیکربندی باشد.

### 6.4 الگوی صفحه گام
- هدف و خروجی مورد انتظار؛ مرجع استاندارد و نسخه؛ راهنمای اجرایی داخلی نمو.
- مسئول، بازبین، موعد، SLA و وضعیت.
- پیش‌نیازها، معیار پذیرش، شواهد اجباری/اختیاری و منشأ داده.
- داده خودکار پیشنهادی با برچسب «نیازمند تأیید».
- ثبت نتیجه، توضیح، شاهد، ارجاع و تاریخچه.
- عملیات Save draft / Submit for review / Return with reason / Accept / Reopen با permission و audit.
- نمایش مستقل «انجام کار» از «تأیید کار».

### 6.5 زبان طراحی و دسترس‌پذیری
- ProLayout/ProTable/ProForm/ProCard فقط پس از سازگاری با Vite/React/TS و تست؛ حفظ React 19 و AntD فعلی.
- design tokens واحد؛ brand نمو؛ RTL کامل؛ فونت فارسی؛ تقویم نمایشی شمسی و ذخیره canonical؛ ارقام و واحدها با قواعد locale.
- desktop-first برای کار صنعتی پیچیده، responsive برای tablet/mobile جهت مشاهده و ثبت سریع.
- status semantics ثابت؛ رنگ تنها حامل وضعیت نباشد.
- keyboard navigation، focus، contrast، aria labels، skip link و WCAG 2.2 AA.
- صفحه‌ها باید loading/empty/error/forbidden/offline و retry را پوشش دهند.

## 7. هویت، نقش، مجوز و جداسازی داده

### 7.1 نقش‌های پایه
- Platform Owner / Platform Admin
- Tenant Owner / Organization Admin
- Energy Management Representative
- Energy Manager
- Site Energy Manager
- Process/Area Engineer
- Meter/Data Operator
- Internal Auditor
- External Lead Auditor
- External Auditor
- Technical Reviewer
- Certification Decision Maker (فقط حوزه 50003)
- Executive/Read-only
- Consultant (با دسترسی واگذار شده و زمان‌دار)

### 7.2 مدل مجوز
Permission = role grants ∩ tenant membership ∩ site/process scope ∩ program assignment ∩ separation-of-duties policy.
نمونه permissionها: program.create, program.manage, scope.approve, requirement.update, evidence.submit, evidence.review, finding.issue, corrective_action.verify, audit.assign, audit.execute, report.approve, user.invite, role.assign.
ممیز مستقل نباید اقدام اجرایی‌ای را که خودش انجام داده تأیید نهایی کند. تصمیم گواهی باید از اجرای ممیزی جدا باشد.

### 7.3 احراز هویت
- Frontend AuthProvider واقعی متصل به backend فعلی ENMS.
- نشست opaque در Cookie HttpOnly/Secure/SameSite مناسب، CSRF برای عملیات تغییردهنده.
- Argon2id، rate limit، lockout، revoke، expiry، audit و مدیریت نشست.
- MFA/TOTP، دعوت کاربر، بازیابی امن رمز، اجبار تغییر رمز اولیه و مدیریت دستگاه در فازهای بعدی.
- هر درخواست Backend tenant membership و scope را validate می‌کند؛ RLS لایه دفاع تکمیلی است.
- Demo identity هرگز با داده واقعی یا محیط عملیاتی استفاده نشود.
- کاربر سازمانی، ممیز و مدیر سامانه از نظر portal context جدا می‌شوند؛ portal انتخابی مجوز اضافه ایجاد نمی‌کند.

## 8. الگوی داده و یکپارچگی صنعتی
- Data ingestion مستقل از UI: فایل، API، کنتور، historian، MES، ERP، SCADA/BMS.
- هر datum دارای source, timestamp, timezone, unit, quality, meter/asset, aggregation, transformation version و provenance.
- تبدیل واحد با واحد پایه و dimension checking؛ داده خام تغییرناپذیر و اصلاحات به‌صورت correction event.
- داده تولید و انرژی در تقویم/بازه هم‌تراز؛ توقف، تغییر محصول، کیفیت، آب‌وهوا و عوامل تولید به‌عنوان متغیرهای مستقل.
- قواعد تراز انرژی، کنترل کیفیت، عدم‌قطعیت و هشدار missing/outlier.
- محاسبات EnPI، EnB و savings نسخه‌دار و reproducible؛ نتیجه باید به داده ورودی و نسخه الگوریتم پیوند داشته باشد.

## 9. گزارش‌ها و خروجی‌ها
- گزارش وضعیت پیاده‌سازی به تفکیک استاندارد/بند/سایت.
- ماتریس انطباق و شواهد.
- گزارش ممیزی و یافته‌ها.
- Energy Review و SEU.
- EnPI/EnB و عملکرد دوره‌ای.
- M&V و صرفه‌جویی تأییدشده.
- گزارش مدیریت و داشبورد گروه شرکت‌ها.
- Audit pack با manifest، فایل‌ها، hash، timestamp، actor و نسخه template.
- خروجی PDF/XLSX/CSV با مجوز، watermark و ثبت audit.

## 10. نقشه اجرای انتقال کامل

### فاز 0 — تثبیت پایه
- تکمیل PR معماری/احراز هویت فعلی، بررسی Build و تست.
- مرور endpointهای Backend و تطبیق دقیق DTOها.
- ایجاد معماری ماژول و قرارداد naming؛ تعریف ADR و architecture tests.
- هیچ تغییر destructive به داده موجود.

### فاز 1 — تجربه پوسته و طراحی
- AppLayout، portal contexts، route guards، breadcrumbs، page heading، task inbox، notification.
- Design tokens و shared components؛ انتقال تدریجی صفحات موجود.
- استانداردسازی client services و error handling.

### فاز 2 — سازمان و ساختار کارخانه
- organization/site/area/process/asset/meter/boundary.
- مدیریت کاربران، عضویت، نقش و scope.
- مهاجرت داده با tenant isolation و RLS.

### فاز 3 — کاتالوگ و موتور گردش‌کار
- StandardEdition/Relationship/Requirement/TemplateVersion.
- workflow definitions، transitions، guards، assignments، SLA و audit.
- استانداردهای 50001، 50002 و 50006 به‌عنوان سه workflow واقعی مستقل؛ سپس سایر خانواده.

### فاز 4 — پرونده و شواهد
- Program wizard، detail tabs، work item page، evidence library، review queue.
- approval، return، reopen، void، audit trail و segregation of duties.

### فاز 5 — انرژی و داده
- Energy review، SEU، EnPI/EnB، baseline model, normalization، monitoring و data quality.
- اتصال Bills، Registers، Value، Import و Monitoring به پرونده و سایت.

### فاز 6 — ممیزی و بهبود
- Audit plan، execution، findings، corrective actions، effectiveness review.
- ISO 50002، 50015، 50047.
- گزارش و Audit Pack.

### فاز 7 — چندسازمانی و نهاد گواهی
- ISO 50009، سازمان‌های گروهی و تجمیع امن.
- ISO 50003 portal و صلاحیت ممیز، زمان ممیزی و بازبینی/تصمیم مستقل.

### فاز 8 — بلوغ و عملیات
- MFA، invitations، recovery، notifications، integrations، analytics.
- performance، security، accessibility، disaster recovery، observability و backup/restore.

## 11. معیار Definition of Done
هر ماژول تنها وقتی Done است که:
1. UI مطابق shell/design system و الگوهای صفحه باشد.
2. API و schema مستند و versioned باشند.
3. domain rule در Backend enforce شود.
4. role/tenant/site/program scope با آزمون مثبت و منفی پوشش داده شود.
5. workflow transitions و segregation of duties تست شوند.
6. audit event و evidence provenance کامل باشد.
7. RTL، responsive، keyboard و accessibility بررسی شوند.
8. unit/integration/E2E/architecture tests و build سبز باشند.
9. migration و rollback امن و داده قبلی محفوظ باشد.
10. راهنمای کاربر و مستند معماری به‌روز باشد.

## 12. محدودیت‌های صحت استاندارد
- کاتالوگ metadata است، نه جایگزین نسخه رسمی استاندارد.
- متن کامل استاندارد ISO یا چک‌لیست‌های مشتق‌شده از متن دارای حق نشر در مخزن کپی نمی‌شوند.
- شماره بند، عنوان، سال و status باید با منبع رسمی ISO کنترل شود.
- راهنما، Technical Specification، استاندارد الزامات و استاندارد مخصوص نهاد گواهی در UI از هم متمایز می‌شوند.
- «گواهی‌پذیری» از نوع سند و دامنه رسمی ناشی می‌شود؛ سیستم نباید به کاربر وعده صدور گواهی دهد.

## 13. منابع رسمی اولیه برای کاتالوگ
- ISO 50001:2018 و Amendment 1:2024: https://www.iso.org/standard/69426.html
- ISO 50006:2023: https://www.iso.org/standard/79367.html
- ISO 50004:2020: https://www.iso.org/standard/74863.html
- ISO 50001 family overview: https://www.iso.org/iso-50001-energy-management.html
- ISO ICS 27.015 current catalogue: https://www.iso.org/ics/27.015/x/
- ISO/TC 301: Energy management and energy savings.

## 14. ارتباط با سند ارزیابی Taalisoftware
این سند مکمل `TAALI-ARCHITECTURE-AND-WORKFLOW-ADAPTATION.fa.md` است. سند اول یافته‌های مخزن مرجع و نگاشت اولیه را ثبت می‌کند؛ سند حاضر مدل محصول، استانداردها، صفحات، گردش‌کارها، امنیت و اجرای مرحله‌ای را تعریف می‌کند.
