from fastapi import FastAPI
from fastapi.responses import RedirectResponse
from fastapi.middleware.cors import CORSMiddleware

from app.db.session import Base, engine
from app.models import domain  # noqa: F401 - importa i modelli prima di create_all

Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="GarageSync API",
    version="1.0.0",
    description="API per la gestione di veicoli, gruppi e prenotazioni.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Redirect automatico dalla radice (/) a /docs
@app.get("/", include_in_schema=False)
def root_redirect():
    return RedirectResponse(url="/docs")


@app.on_event("startup")
def create_database_tables() -> None:
    """Crea le tabelle in locale se non esistono ancora."""
    Base.metadata.create_all(bind=engine)


@app.get("/health", tags=["health"])
def health_check() -> dict[str, str]:
    return {"status": "ok"}
