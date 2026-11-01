"""Configurazione SQLAlchemy e dipendenza per le sessioni del database."""

import os
from collections.abc import Generator

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, declarative_base, sessionmaker


DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql://postgres:postgrespassword@localhost:5432/garagesync_db",
)

# Classe base dalla quale ereditano tutti i modelli ORM del progetto.
Base = declarative_base()

engine = create_engine(DATABASE_URL, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)


def get_db() -> Generator[Session, None, None]:
    """Fornisce una sessione DB per richiesta e la chiude in sicurezza."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
