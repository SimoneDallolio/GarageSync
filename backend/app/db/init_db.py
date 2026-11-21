"""Inizializzazione dello schema del database e verifica delle tabelle SQLAlchemy."""

import logging
from app.db.session import Base, engine
from app.models import domain #carica in memoria tutti i modelli orm definiti registrandole in Base.metadata

logger = logging.getLogger("garagesync.db")


def init_db() -> None:
    """Crea le tabelle di base se assenti. Le modifiche allo schema e le migrazioni sono gestite da Alembic."""
    logger.info("Inizializzazione delle tabelle del database in corso...")
    Base.metadata.create_all(bind=engine)
    logger.info("Tabelle del database verificate/inizializzate con successo.")


# Inizializzare o verificare il DB da CLI senza avviare il server FastAPI
if __name__ == "__main__":
    import sys
    logging.basicConfig(level=logging.INFO, stream=sys.stdout)
    init_db()
