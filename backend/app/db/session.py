"""Configurazione SQLAlchemy e dipendenza per le sessioni del database."""

from collections.abc import Generator

from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session, declarative_base, sessionmaker

from app.core.config import settings

DATABASE_URL = settings.DATABASE_URL

# Classe base dalla quale ereditano tutti i modelli ORM del progetto.
Base = declarative_base()

engine = create_engine(DATABASE_URL, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)


def ensure_vehicle_location_columns() -> None:
    """Aggiunge i campi di geolocalizzazione alle installazioni PostgreSQL esistenti.

    Il progetto non usa ancora un gestore di migrazioni; ``create_all`` crea
    solo le tabelle mancanti. Queste istruzioni idempotenti preservano quindi
    i dati già presenti nei database Docker locali.
    """
    statements = (
        "ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION",
        "ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION",
        "ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS location_name VARCHAR(255)",
        "ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS location_updated_at TIMESTAMP",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS google_tokens TEXT",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS google_access_token TEXT",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS google_refresh_token TEXT",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS email_notifications_enabled BOOLEAN DEFAULT TRUE",
        "ALTER TABLE bookings ADD COLUMN IF NOT EXISTS google_event_id VARCHAR(255)",
        "ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS vehicle_type VARCHAR(20) DEFAULT 'auto'",
        "UPDATE vehicles SET vehicle_type = 'auto' WHERE vehicle_type IS NULL",
    )
    with engine.begin() as connection:
        for statement in statements:
            connection.execute(text(statement))


def get_db() -> Generator[Session, None, None]:
    """Fornisce una sessione DB per richiesta e la chiude in sicurezza."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
