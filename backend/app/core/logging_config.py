"""Configurazione centralizzata dei log applicativi su file rotativo."""

import logging
from logging.handlers import RotatingFileHandler
from pathlib import Path


LOG_DIRECTORY = Path(__file__).resolve().parent.parent / "logs"
LOG_FILE = LOG_DIRECTORY / "app.log"
LOG_FORMAT = "%(asctime)s - [%(levelname)s] - %(name)s - %(message)s"


def setup_logging() -> logging.Logger:
    """Configura e restituisce il logger condiviso dell'applicazione.

    La configurazione è idempotente: con il reload di Uvicorn non aggiunge handler
    duplicati allo stesso file.
    """
    LOG_DIRECTORY.mkdir(parents=True, exist_ok=True)

    app_logger = logging.getLogger("garagesync")
    app_logger.setLevel(logging.INFO)
    app_logger.propagate = False

    # Evita righe duplicate quando il modulo viene ricaricato in sviluppo.
    file_handler = next(
        (
            handler
            for handler in app_logger.handlers
            if isinstance(handler, RotatingFileHandler)
            and Path(handler.baseFilename).resolve() == LOG_FILE.resolve()
        ),
        None,
    )
    if file_handler is None:
        file_handler = RotatingFileHandler(
            LOG_FILE,
            maxBytes=5_000_000,
            backupCount=3,
            encoding="utf-8",
        )
        file_handler.setFormatter(logging.Formatter(LOG_FORMAT))
        app_logger.addHandler(file_handler)

    # Le query SQLAlchemy vengono inviate allo stesso file per facilitare il debug DB.
    sqlalchemy_logger = logging.getLogger("sqlalchemy.engine")
    sqlalchemy_logger.setLevel(logging.INFO)
    sqlalchemy_logger.propagate = False
    has_sql_file_handler = any(
        isinstance(handler, RotatingFileHandler)
        and Path(handler.baseFilename).resolve() == LOG_FILE.resolve()
        for handler in sqlalchemy_logger.handlers
    )
    if not has_sql_file_handler:
        sqlalchemy_logger.addHandler(file_handler)

    return app_logger
