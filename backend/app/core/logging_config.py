"""Configurazione centralizzata dei log applicativi per lo stack PLG (Promtail + Loki + Grafana)."""

import logging
import sys

LOG_FORMAT = "%(asctime)s - [%(levelname)s] - %(name)s - %(message)s"


def setup_logging() -> logging.Logger:
    """Configura e restituisce il logger condiviso dell'applicazione su stdout.

    I log vengono emessi su standard output in formato strutturato per essere
    raccolti via Docker da Promtail, inviati a Loki e visualizzati su Grafana.
    La configurazione è idempotente rispetto al reload di Uvicorn.
    """
    app_logger = logging.getLogger("garagesync")
    app_logger.setLevel(logging.INFO)
    app_logger.propagate = False

    # Evita handler duplicati durante il reload di Uvicorn
    if not app_logger.handlers:
        stream_handler = logging.StreamHandler(sys.stdout)
        stream_handler.setFormatter(logging.Formatter(LOG_FORMAT))
        app_logger.addHandler(stream_handler)

    # Configura il logger SQLAlchemy per evitare verbosità non necessaria
    sqlalchemy_logger = logging.getLogger("sqlalchemy.engine")
    sqlalchemy_logger.setLevel(logging.WARNING)
    sqlalchemy_logger.handlers.clear()
    sqlalchemy_logger.propagate = True

    return app_logger
