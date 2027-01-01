from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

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
_cors_origins = [origin.strip() for origin in get_settings().cors_origins.split(",") if origin.strip()]
if _cors_origins:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=_cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "X-CSRF-Token"],
    )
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
