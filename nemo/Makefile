.PHONY: install test migrate run template
install:
	cd backend && pip install -e ".[dev]"
test:
	cd backend && python -m pytest -q

# Same tests on a real PostgreSQL. The database is wiped per test: use a throw-away one, e.g.
#   make test-pg PGURL=postgresql+psycopg://nemo:nemo_test@localhost:5432/nemo_test
test-pg-no-rls:   # must FAIL: shows the isolation tests really depend on RLS
	cd backend && NEMO_TEST_DISABLE_RLS=1 NEMO_TEST_DATABASE_URL="$(PGURL)" python -m pytest -q tests/test_rls.py

test-pg:
	cd backend && NEMO_TEST_DATABASE_URL="$(PGURL)" python -m pytest -q
migrate:
	cd backend && alembic upgrade head
run:
	cd backend && uvicorn app.main:app --reload
template:
	cd backend && python -c "from app.enpi.template_builder import create_template; open('../docs/templates/nemo-daily-data-template.xlsx','wb').write(create_template())"
