"""Configurazione centralizzata dell'applicazione basata su Pydantic Settings."""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Parametri di configurazione caricati da ambiente e file .env."""

    model_config = SettingsConfigDict( #specifica della lettura da .env e ignorare eventuali variabili extra non definite
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Senza default: se manca nel .env, l'app si blocca all'avvio segnalando l'errore
    DATABASE_URL: str 
    SECRET_KEY: str
    
    # Con default: per valori di sistema che hanno un fallback ragionevole
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 10080 #7giorni di durata cookie

    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""
    GOOGLE_REDIRECT_URI: str = "http://localhost:5173/calendar" # URL di callback per il flusso OAuth2
    OAUTHLIB_RELAX_TOKEN_SCOPE: str = "1"

    # Servizio Notifiche Email via Resend API REST diretta (garagesync.it)
    RESEND_API_KEY: str = ""


# Design Pattern Singleton: un'unica istanza di Settings per l'intera applicazione
settings = Settings() #evita la rilettura di .env ogni volta che serve un parametro di configurazione
