from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from time import perf_counter

from fastapi import FastAPI, Request, Response, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, RedirectResponse

from app.api.endpoints.auth import router as auth_router
from app.api.endpoints.bookings import router as bookings_router
from app.api.endpoints.groups import router as groups_router
from app.api.endpoints.telemetry import router as telemetry_router
from app.api.endpoints.users import router as users_router
from app.api.endpoints.vehicles import router as vehicles_router
from app.core.logging_config import setup_logging
from app.db.init_db import init_db

logger = setup_logging()


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    """Inizializza lo schema SQLAlchemy all'avvio del servizio."""
    init_db()
    yield


# iniziallizzazione dell'app FastAPI con titolo, versione e descrizione
app = FastAPI(
    title="GarageSync API",
    version="1.0.0",
    description="API per la gestione di veicoli, gruppi e prenotazioni.",
    lifespan=lifespan,
)
# Configurazione del middleware CORS per consentire richieste da origini specifiche
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000"],
    allow_credentials=True, # necessario per inviare cookie e header di autenticazione
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """Cattura tutte le eccezioni non gestite prevenendo risposte 500 non strutturate."""
    logger.exception("Eccezione non gestita durante %s %s: %s", request.method, request.url.path, exc)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "Si è verificato un errore interno del server."},
    )


@app.middleware("http")
async def log_http_request(request: Request, call_next) -> Response:
    """Registra un solo riepilogo per API e il traceback per errori imprevisti."""
    """call_next è la funzione che esegue la richiesta e restituisce la risposta."""
    started_at = perf_counter() #calcolo tempo esecuzione della richiesta in millisecondi
    client_ip = request.client.host if request.client else "unknown"

    try:
        response = await call_next(request)
    except Exception:
        elapsed_ms = (perf_counter() - started_at) * 1_000
        # logger.exception include automaticamente il traceback completo nello stream.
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
        "%s %s -> %s | %.2f ms | client=%s",
        request.method,
        request.url.path,
        response.status_code,
        elapsed_ms,
        client_ip,
    )
    return response

# Tutte le rotte v1 dell'autenticazione diventano /api/v1/auth/....
app.include_router(auth_router, prefix="/api/v1")
# Il router prenotazioni espone il calendario dei veicoli accessibili all'utente.
app.include_router(bookings_router, prefix="/api/v1")
# Le rotte dei gruppi usano la stessa versione e le dependency JWT dell'API.
app.include_router(groups_router, prefix="/api/v1")
# Il router utenti espone le preferenze di notifica e impostazioni del profilo.
app.include_router(users_router, prefix="/api/v1")
# Il router veicoli applica le regole personali e di gruppo tramite dependency JWT.
app.include_router(vehicles_router, prefix="/api/v1")
# Il router telemetria riceve le coordinate GPS e gestisce gli stream SSE.
app.include_router(telemetry_router, prefix="/api/v1")


@app.get("/", include_in_schema=False) #reindirizza automaticamente alla documentazione Swagger interattiva (/docs)
def root_redirect() -> RedirectResponse:
    return RedirectResponse(url="/docs")

#modo per sapere se il servizio è attivo, utile per i container docker e i load balancer
@app.get("/health", tags=["health"])
def health_check() -> dict[str, str]:
    return {"status": "ok"}