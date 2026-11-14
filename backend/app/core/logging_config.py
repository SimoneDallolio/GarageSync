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
    formatter = logging.Formatter(LOG_FORMAT)

    # 1. Configurazione del Logger Root
    root_logger = logging.getLogger()
    root_logger.setLevel(logging.INFO)

    # Sostituisce o imposta l'handler standard su stdout per il root logger
    if not root_logger.handlers:
        stream_handler = logging.StreamHandler(sys.stdout)
        stream_handler.setFormatter(formatter)
        root_logger.addHandler(stream_handler)
    else:
        for handler in root_logger.handlers:
            handler.setFormatter(formatter)

    # 2. Logger gerarchico dell'applicazione (garagesync.*)
    app_logger = logging.getLogger("garagesync")
    app_logger.setLevel(logging.INFO)
    app_logger.propagate = True  # Propaga al root handler formattato con LOG_FORMAT

    # Rimuove handler duplicati se precedentemente associati direttamente ad app_logger
    app_logger.handlers.clear()

    # 3. Silenziazione / Allineamento librerie terze parti per evitare log privi di formato su Loki
    for lib in ("httpx", "httpcore", "urllib3", "sqlalchemy.engine", "googleapiclient"):
        lib_logger = logging.getLogger(lib)
        lib_logger.setLevel(logging.WARNING)
        lib_logger.handlers.clear()
        lib_logger.propagate = True

    # 4. Configurazione formattazione log di Uvicorn (uvicorn, uvicorn.access, uvicorn.error)
    for uvicorn_name in ("uvicorn", "uvicorn.error", "uvicorn.access"):
        u_logger = logging.getLogger(uvicorn_name)
        u_logger.handlers.clear()
        u_logger.propagate = True

    return app_logger
