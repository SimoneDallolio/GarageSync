from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from time import perf_counter

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse

from app.api.v1.endpoints.auth import router as auth_router
from app.api.v1.endpoints.bookings import router as bookings_router
from app.api.v1.endpoints.groups import router as groups_router
from app.api.v1.endpoints.vehicles import router as vehicles_router
from app.core.logging_config import setup_logging
from app.db.session import Base, engine
from app.models import domain  # noqa: F401 - importa i modelli prima di create_all


logger = setup_logging()


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    """Inizializza lo schema SQLAlchemy quando il servizio viene avviato."""
    # L'import di ``domain`` sopra registra i modelli in Base.metadata.
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title="GarageSync API",
    version="1.0.0",
    description="API per la gestione di veicoli, gruppi e prenotazioni.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def log_http_request(request: Request, call_next) -> Response:
    """Registra richiesta, esito e durata; conserva il traceback per errori inattesi."""
    started_at = perf_counter()
    client_ip = request.client.host if request.client else "unknown"
    logger.info(
        "Richiesta ricevuta | method=%s url=%s client_ip=%s",
        request.method,
        request.url.path,
        client_ip,
    )

    try:
        response = await call_next(request)
    except Exception:
        elapsed_ms = (perf_counter() - started_at) * 1_000
        # logger.exception include automaticamente il traceback completo nel file.
        logger.exception(
            "Eccezione non gestita | method=%s url=%s client_ip=%s duration_ms=%.2f",
            request.method,
            request.url.path,
            client_ip,
            elapsed_ms,
        )
        raise

    elapsed_ms = (perf_counter() - started_at) * 1_000
    log_method = logger.error if response.status_code >= 500 else logger.info
    log_method(
        "Risposta inviata | status=%s duration_ms=%.2f method=%s url=%s client_ip=%s",
        response.status_code,
        elapsed_ms,
        request.method,
        request.url.path,
        client_ip,
    )
    return response

# Tutte le rotte v1 dell'autenticazione diventano /api/v1/auth/....
app.include_router(auth_router, prefix="/api/v1")
# Il router prenotazioni espone il calendario dei veicoli accessibili all'utente.
app.include_router(bookings_router, prefix="/api/v1")
# Le rotte dei gruppi usano la stessa versione e le dependency JWT dell'API.
app.include_router(groups_router, prefix="/api/v1")
# Il router veicoli applica le regole personali e di gruppo tramite dependency JWT.
app.include_router(vehicles_router, prefix="/api/v1")

# Redirect automatico dalla radice (/) alla documentazione interattiva.
@app.get("/", include_in_schema=False)
def root_redirect() -> RedirectResponse:
    return RedirectResponse(url="/docs")


@app.get("/health", tags=["health"])
def health_check() -> dict[str, str]:
    return {"status": "ok"}
