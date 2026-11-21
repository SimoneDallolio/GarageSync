"""Configurazione SQLAlchemy e dipendenza per le sessioni del database."""

from collections.abc import Generator

from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session, declarative_base, sessionmaker

from app.core.config import settings

DATABASE_URL = settings.DATABASE_URL

Base = declarative_base() # Classe base dalla quale ereditano tutti i modelli ORM del progetto.
engine = create_engine(DATABASE_URL, pool_pre_ping=True) # Crea un motore di database con il pool di connessioni pre-ping
SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False) # Crea una classe di sessione locali per il database

def get_db() -> Generator[Session, None, None]: #generatore Python che produce un'istanza di sqlalchemy.orm.Session
    """Fornisce una sessione DB per richiesta e la chiude in sicurezza."""
    db = SessionLocal() 
    try:
        yield db #ritorna usa sessione del database per la richiesta corrente
    finally:
        db.close()
