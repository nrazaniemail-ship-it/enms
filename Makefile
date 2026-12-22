.PHONY: install test migrate run template
install:
	cd backend && pip install -e ".[dev]"
test:
	cd backend && python -m pytest -q
migrate:
	cd backend && alembic upgrade head
run:
	cd backend && uvicorn app.main:app --reload
template:
	cd backend && python -c "from app.enpi.template_builder import create_template; open('../docs/templates/nemo-daily-data-template.xlsx','wb').write(create_template())"
