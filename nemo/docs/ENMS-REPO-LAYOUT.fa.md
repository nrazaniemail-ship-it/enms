# چیدمان مخزن `enms` (دو پروژه در یک مخزن)

مخزن `enms` دو پروژهٔ مستقل دارد. این سند برای جلوگیری از اشتباه‌های تکراری است.

| مسیر | پروژه | CI |
|---|---|---|
| ریشه (`backend/`, `frontend/`, `render.yaml`, `docker-compose.yml`, `README.md`) | **Pishran** | گردش‌کارهای frontend/deploy/android |
| `nemo/` | **نمو** (این پروژه) | `.github/workflows/nemo-ci.yml` (فقط وقتی `nemo/**` تغییر کند) |

## قواعد
1. **نمو را هرگز در ریشهٔ مخزن نریزید** (نه با `rsync`، نه با `unzip`). `backend/` ریشه مال Pishran است؛ ریختن نمو روی آن برنامه‌ها را ترکیب می‌کند و تست‌های نمو با برنامهٔ Pishran اجرا می‌شوند (۴۰۴ در همهٔ مسیرهای API). این دقیقاً علت خطای CI بود.
2. به‌روزرسانی نمو = فقط کپی روی `nemo/` (بدون `--delete`) و commit.
3. گردش‌کار `import-update-zip.yml` (Pishran) با `rsync -a --delete` کل درخت `main` را جایگزین می‌کند و **`nemo/` را پاک می‌کند** مگر خط `--exclude='/nemo/'` به آن اضافه شود.
4. گردش‌کار `.github/workflows/ci.yml` قدیمی (`cd backend && pytest`) روی `backend/` Pishran اجرا می‌شد و باید حذف شود؛ جایگزینش `nemo-ci.yml` است که در `nemo/backend` اجرا می‌شود.
5. دستور اجرای محلی: `cd nemo/backend && python -m pytest -ra` (SQLite) یا با `NEMO_TEST_DATABASE_URL` روی PostgreSQL.

## تشخیص سریع اگر دوباره ۴۰۴ دیدید
خط `nemo:` ابتدای لاگ تست مسیر `main.py` بارگذاری‌شده را نشان می‌دهد. باید `.../nemo/backend/app/main.py` باشد، نه `.../backend/app/main.py`.
