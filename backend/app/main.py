from fastapi import FastAPI

from app import __version__
from app.api import bills, enpi, daily_energy
from app.auth.api import router as auth_router
from app.value.api import router as value_router
from app.projects.audit import router as audit_router
from app.projects.api import router as projects_router
from app.api.registers import router as registers_router
from app.auth.policy import router as policy_router
from app.auth.users import router as users_router
from app.config import get_settings
from app.logging_setup import setup_logging

setup_logging(get_settings().log_level)
app = FastAPI(title="Nemo — Energy Management Platform", version=__version__)
app.include_router(auth_router)
app.include_router(users_router)
app.include_router(policy_router)
app.include_router(registers_router)
app.include_router(projects_router)
app.include_router(audit_router)
app.include_router(value_router)
app.include_router(bills.router)
app.include_router(enpi.router)
app.include_router(daily_energy.router)


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}
