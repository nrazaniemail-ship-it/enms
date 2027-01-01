import os

from alembic import context
from sqlalchemy import engine_from_config, pool

from app import models  # noqa: F401  (register tables)
from app.enpi import models as enpi_models  # noqa: F401
from app.enpi import daily_models as daily_models  # noqa: F401
from app.auth import models as auth_models  # noqa: F401
from app.projects import models as project_models  # noqa: F401
from app.value import models as value_models  # noqa: F401
from app.auth import policy as policy_models  # noqa: F401
from app.db import Base

config = context.config
url = config.get_main_option("sqlalchemy.url") or os.environ.get("EMP_DATABASE_URL", "sqlite:///./dev.db")
config.set_main_option("sqlalchemy.url", url.replace("%", "%%"))
target_metadata = Base.metadata

if context.is_offline_mode():
    context.configure(url=url, target_metadata=target_metadata, literal_binds=True)
    with context.begin_transaction():
        context.run_migrations()
else:
    connectable = engine_from_config(config.get_section(config.config_ini_section), prefix="sqlalchemy.",
                                     poolclass=pool.NullPool)
    with connectable.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata)
        with context.begin_transaction():
            context.run_migrations()
