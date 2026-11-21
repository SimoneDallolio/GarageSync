import sys
from pathlib import Path
from logging.config import fileConfig
from sqlalchemy import engine_from_config, pool
from alembic import context

# Radice del backend nel path
BASE_DIR = Path(__file__).resolve().parent.parent # backend/
sys.path.insert(0, str(BASE_DIR)) # Aggiunge la radice del backend al path per consentire l'importazione dei moduli dell'applicazione

from app.core.config import settings
from app.models.domain import Base

config = context.config

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

# Sovrascrive l'URL da Pydantic Settings (.env o Docker environment)
config.set_main_option("sqlalchemy.url", settings.DATABASE_URL)

target_metadata = Base.metadata # importa modelli ORM per generare automaticamente le migrazioni con Alembic


def run_migrations_offline() -> None:
    url = config.get_main_option("sqlalchemy.url")
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        compare_type=True,
    )
    with context.begin_transaction(): # Inizia una transazione
        context.run_migrations() # Esegue le migrazioni


def run_migrations_online() -> None:
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )
    with connectable.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            compare_type=True,
        )
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()