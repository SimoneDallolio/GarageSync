"""Inizializzazione dello schema del database e verifica delle tabelle SQLAlchemy."""

import logging
from app.db.session import Base, engine, ensure_vehicle_location_columns
from app.models import domain  # noqa: F401 - Assicura che tutti i modelli siano registrati nel metadata

logger = logging.getLogger("garagesync.db")


def init_db() -> None:
    """Crea tutte le tabelle mancanti e applica le migrazioni idempotenti di colonna."""
    logger.info("Inizializzazione delle tabelle del database in corso...")
    Base.metadata.create_all(bind=engine)
    ensure_vehicle_location_columns()
    logger.info("Tabelle del database inizializzate con successo.")


if __name__ == "__main__":
    import sys
    logging.basicConfig(level=logging.INFO, stream=sys.stdout)
    init_db()
